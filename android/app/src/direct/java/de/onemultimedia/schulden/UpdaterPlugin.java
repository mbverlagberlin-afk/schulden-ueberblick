package de.onemultimedia.schulden;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Selbst-Update der Store-Version. Quelle ist der Ordner update/ auf der Projektseite.
 * Installiert wird nur, was zur Prüfsumme passt. Android selbst verlangt zusätzlich dieselbe Signatur und eine höhere Version.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final long MAX_BYTES = 200L * 1024 * 1024;
    private static volatile String state = "bereit";
    private static volatile int percent = 0;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    static void finish(String result) {
        state = result;
    }

    /** Liefert die Angaben zur neuesten Version. "newer" sagt, ob sie neuer als die installierte ist. */
    @PluginMethod
    public void check(PluginCall call) {
        worker.execute(() -> {
            try {
                JSONObject info = latest();
                call.resolve(
                    new JSObject()
                        .put("newer", info.getInt("versionCode") > BuildConfig.VERSION_CODE)
                        .put("version", info.getString("version"))
                        .put("notes", info.optString("notes"))
                        .put("size", info.optLong("size"))
                );
            } catch (Exception e) {
                call.reject("Keine Verbindung zum Update-Server", e);
            }
        });
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("state", state).put("percent", percent));
    }

    /** Startet das Update. Der Verlauf wird über status() abgefragt. */
    @PluginMethod
    public void install(PluginCall call) {
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            getActivity().startActivity(
                new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()))
            );
            call.resolve(new JSObject().put("started", false));
            return;
        }
        state = "laden";
        percent = 0;
        worker.execute(() -> {
            try {
                JSONObject info = latest();
                if (info.getInt("versionCode") <= BuildConfig.VERSION_CODE) throw new IOException("Schon aktuell");
                File apk = download(info.getString("apk"), info.getString("sha256"));
                state = "installieren";
                commit(apk);
            } catch (Exception e) {
                android.util.Log.w("Updater", "Update fehlgeschlagen", e);
                state = "fehler";
            }
        });
        call.resolve(new JSObject().put("started", true));
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
        return c;
    }

    private static JSONObject latest() throws Exception {
        HttpURLConnection c = open(BuildConfig.UPDATE_URL + "version.json");
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0 && out.size() < 65536;) out.write(buf, 0, n);
            return new JSONObject(out.toString("UTF-8"));
        } finally {
            c.disconnect();
        }
    }

    private File download(String name, String sha256) throws Exception {
        if (!name.matches("[A-Za-z0-9._-]+\\.apk")) throw new IOException("Ungültiger Dateiname");
        File file = new File(getContext().getCacheDir(), "update.apk");
        HttpURLConnection c = open(BuildConfig.UPDATE_URL + name);
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long total = c.getContentLength();
        long done = 0;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(file)) {
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0;) {
                done += n;
                if (done > MAX_BYTES) throw new IOException("Datei zu groß");
                out.write(buf, 0, n);
                digest.update(buf, 0, n);
                if (total > 0) percent = (int) ((done * 100) / total);
            }
        } finally {
            c.disconnect();
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        if (!hex.toString().equalsIgnoreCase(sha256)) {
            file.delete();
            throw new IOException("Prüfsumme stimmt nicht");
        }
        return file;
    }

    private void commit(File apk) throws IOException {
        Context context = getContext();
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("app", 0, apk.length())) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0;) out.write(buf, 0, n);
                session.fsync(out);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            Intent result = new Intent(context, InstallResultReceiver.class);
            session.commit(PendingIntent.getBroadcast(context, id, result, flags).getIntentSender());
        }
    }
}
