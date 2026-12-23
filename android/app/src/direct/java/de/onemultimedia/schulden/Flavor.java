package de.onemultimedia.schulden;

import com.getcapacitor.BridgeActivity;

/** OneAppStore: Die App aktualisiert sich selbst. */
final class Flavor {

    static void registerPlugins(BridgeActivity activity) {
        activity.registerPlugin(UpdaterPlugin.class);
    }
}
