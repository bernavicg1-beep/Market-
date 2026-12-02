package com.camiguin.market;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Initialise OneSignal natively before the web layer loads so the push
        // subscription observer cannot miss an ID that is assigned early.
        OneSignalManager.initialize(this);

        // No EdgeToEdge.enable(this) here on purpose: it drew the WebView under
        // the system status bar, so the clock, signal and battery icons landed
        // on top of the app header text. Without it Android insets the WebView
        // below the status bar, exactly like the earlier working builds.
    }
}
