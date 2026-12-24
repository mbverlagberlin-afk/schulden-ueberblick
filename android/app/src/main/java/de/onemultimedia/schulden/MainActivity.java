package de.onemultimedia.schulden;

import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    // Offenen Dialog schließen, sonst sagen, ob die Startseite zu sehen ist
    private static final String BACK_JS =
        "(function(){var d=document.getElementById('dlg');if(d&&d.open){d.close();return 'dialog'}" +
        "return /^#?\\/?$/.test(location.hash)?'home':'page'})()";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        Flavor.registerPlugins(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Keine Vorschau mit Beträgen in der Liste der zuletzt benutzten Apps
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) setRecentsScreenshotEnabled(false);
        if (savedInstanceState == null) deleteTemporaryCopies();

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    WebView web = getBridge() == null ? null : getBridge().getWebView();
                    if (web == null) {
                        finish();
                        return;
                    }
                    web.evaluateJavascript(BACK_JS, (where) -> {
                        if ("\"dialog\"".equals(where)) return;
                        if ("\"page\"".equals(where) && web.canGoBack()) web.goBack();
                        else moveTaskToBack(true);
                    });
                }
            }
        );
    }

    /** Kamerafotos und geteilte Dateien liegen zwischendurch als Kopie vor. Gespeichert ist alles in der App selbst. */
    private void deleteTemporaryCopies() {
        delete(getExternalFilesDir(Environment.DIRECTORY_PICTURES), "JPEG_");
        delete(getCacheDir(), "Schulden-");
        delete(getCacheDir(), "update.apk");
    }

    private static void delete(File dir, String prefix) {
        File[] files = dir == null ? null : dir.listFiles((d, name) -> name.startsWith(prefix));
        if (files != null) for (File f : files) f.delete();
    }
}
