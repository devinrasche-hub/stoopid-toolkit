package com.stoopidtv.numbergarden.update;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import androidx.work.Constraints;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;

import java.util.concurrent.TimeUnit;

/**
 * Schedules content checks for 1:00–5:00 AM America/Chicago (target 2:00 AM),
 * and a catch-up job if the overnight window was missed.
 *
 * Downloads may run with the app closed (WorkManager). The WebView content path
 * only changes on the next process start via Capacitor's persisted serverBasePath.
 */
public final class UpdateScheduler {
    private static final String TAG = "NgUpdateScheduler";

    private UpdateScheduler() {}

    public static void ensureScheduled(Context context) {
        scheduleNextNightly(context);
        maybeEnqueueCatchUp(context);
    }

    public static void scheduleNextNightly(Context context) {
        long delayMs = OvernightWindow.millisUntilNextTarget();
        Constraints constraints = new Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build();
        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(ContentUpdateWorker.class)
            .setConstraints(constraints)
            .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
            .addTag(UpdateConfig.WORK_UNIQUE_NIGHTLY)
            .build();
        WorkManager.getInstance(context).enqueueUniqueWork(
            UpdateConfig.WORK_UNIQUE_NIGHTLY,
            ExistingWorkPolicy.REPLACE,
            req
        );
        Log.i(TAG, "Nightly update scheduled in " + (delayMs / 60000L) + " minutes (America/Chicago 1–5 AM window, target 2 AM)");
    }

    public static void maybeEnqueueCatchUp(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(UpdateConfig.PREFS, Context.MODE_PRIVATE);
        long last = prefs.getLong(UpdateConfig.KEY_LAST_SUCCESS_AT, 0L);
        if (last == 0L) {
            last = prefs.getLong(UpdateConfig.KEY_LAST_CHECK_AT, 0L);
        }
        long age = System.currentTimeMillis() - last;
        if (last != 0L && age < UpdateConfig.CATCHUP_AFTER_MS) {
            return;
        }
        // Missed overnight (tablet off/offline) — download in background when network is up.
        // Still only applies on next app launch.
        Constraints constraints = new Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build();
        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(ContentUpdateWorker.class)
            .setConstraints(constraints)
            .addTag(UpdateConfig.WORK_UNIQUE_CATCHUP)
            .build();
        WorkManager.getInstance(context).enqueueUniqueWork(
            UpdateConfig.WORK_UNIQUE_CATCHUP,
            ExistingWorkPolicy.KEEP,
            req
        );
        Log.i(TAG, "Catch-up update enqueued (last success/check age ms=" + age + ")");
    }

}
