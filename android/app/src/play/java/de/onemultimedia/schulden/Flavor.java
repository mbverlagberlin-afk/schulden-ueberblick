package de.onemultimedia.schulden;

import com.getcapacitor.BridgeActivity;

/** Google Play: Gesucht wird in der App wie sonst auch, geladen und installiert wird über Googles eigene Update-Funktion. */
final class Flavor {

    static void registerPlugins(BridgeActivity activity) {
        activity.registerPlugin(PlayUpdaterPlugin.class);
    }
}
