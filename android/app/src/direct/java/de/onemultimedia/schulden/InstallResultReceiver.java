package de.onemultimedia.schulden;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Bekommt von Android das Ergebnis der Installation. */
public class InstallResultReceiver extends BroadcastReceiver {

    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            UpdaterPlugin.finish("abgebrochen");
        } else if (status == PackageInstaller.STATUS_FAILURE_STORAGE) {
            UpdaterPlugin.finish("speicher");
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            UpdaterPlugin.finish("fehler");
        }
    }
}
