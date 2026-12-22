package com.stoopidtv.numbergarden;

import android.app.Application;

import com.stoopidtv.numbergarden.update.UpdateScheduler;

public class NumberGardenApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        UpdateScheduler.ensureScheduled(this);
    }
}
