package app.crate.vinyl;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // App-specific native code: in-app updates and the one-time 1.0 data move.
        registerPlugin(CrateUpdaterPlugin.class);
        registerPlugin(LegacyDataPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
