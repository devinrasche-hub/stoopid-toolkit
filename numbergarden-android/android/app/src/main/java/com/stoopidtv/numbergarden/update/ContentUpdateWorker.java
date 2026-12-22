package com.stoopidtv.numbergarden.update;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

public final class ContentUpdateWorker extends Worker {
    public ContentUpdateWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        ContentUpdater.Result outcome = new ContentUpdater(getApplicationContext()).checkAndApplyForNextLaunch();
        // Always reschedule the next overnight window after a run.
        UpdateScheduler.scheduleNextNightly(getApplicationContext());
        if (outcome == ContentUpdater.Result.FAILED) {
            // Soft failure: keep previous content; retry next night / catch-up.
            return Result.success();
        }
        return Result.success();
    }
}
