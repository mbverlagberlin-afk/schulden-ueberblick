package de.onemultimedia.schulden;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

/** Updates aus dem Play Store. Googles Fenster lädt, installiert und startet die App neu. */
@CapacitorPlugin(name = "PlayUpdater")
public class PlayUpdaterPlugin extends Plugin {

    private static boolean newer(AppUpdateInfo i) {
        int a = i.updateAvailability();
        return a == UpdateAvailability.UPDATE_AVAILABLE || a == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
    }

    @PluginMethod
    public void check(PluginCall call) {
        AppUpdateManagerFactory.create(getContext())
            .getAppUpdateInfo()
            .addOnSuccessListener((i) -> {
                int c = i.availableVersionCode();
                String version = c / 10000 + "." + (c / 100) % 100 + "." + c % 100;
                call.resolve(new JSObject().put("newer", newer(i)).put("version", version).put("notes", "").put("size", 0));
            })
            .addOnFailureListener((e) -> call.reject("Google Play ist nicht erreichbar", e));
    }

    @PluginMethod
    public void install(PluginCall call) {
        AppUpdateManager manager = AppUpdateManagerFactory.create(getContext());
        manager
            .getAppUpdateInfo()
            .addOnSuccessListener((i) -> {
                if (!newer(i)) {
                    call.resolve(new JSObject().put("started", false));
                    return;
                }
                manager
                    .startUpdateFlow(i, getActivity(), AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE))
                    .addOnFailureListener((e) -> call.reject("Google Play konnte das Update nicht starten", e))
                    .addOnSuccessListener((r) -> call.resolve(new JSObject().put("started", true)));
            })
            .addOnFailureListener((e) -> call.reject("Google Play ist nicht erreichbar", e));
    }
}
