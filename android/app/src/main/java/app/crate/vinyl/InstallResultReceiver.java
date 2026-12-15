package app.crate.vinyl;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Receives PackageInstaller session results for in-app updates. Not exported. */
public class InstallResultReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (CrateUpdaterPlugin.ACTION_INSTALL_STATUS.equals(intent.getAction())) {
            CrateUpdaterPlugin.onInstallStatus(context, intent);
        }
    }
}
