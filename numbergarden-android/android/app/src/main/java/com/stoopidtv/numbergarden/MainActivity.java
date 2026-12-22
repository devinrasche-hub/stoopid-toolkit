package com.stoopidtv.numbergarden;

import android.os.Bundle;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;
import com.stoopidtv.numbergarden.update.ContentUpdater;
import com.stoopidtv.numbergarden.update.NgContentUpdatePlugin;
import com.stoopidtv.numbergarden.update.UpdateScheduler;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NgContentUpdatePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Capacitor applies any previously downloaded content via persisted serverBasePath
        // before/while the WebView loads. Re-affirm schedules when the app is opened.
        ContentUpdater.clearPendingRestart(getApplicationContext());
        UpdateScheduler.ensureScheduled(getApplicationContext());
    }

    @Override
    public void onStop() {
        super.onStop();
        // If overnight work was delayed, a catch-up download can run while kids aren't in the app.
        UpdateScheduler.maybeEnqueueCatchUp(getApplicationContext());
    }
}
