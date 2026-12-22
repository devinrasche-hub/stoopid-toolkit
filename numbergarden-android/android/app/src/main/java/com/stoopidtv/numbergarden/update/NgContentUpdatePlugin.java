package com.stoopidtv.numbergarden.update;

import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Parent-facing bridge: check for website content updates on demand (outside the
 * overnight WorkManager window) and restart so Capacitor applies serverBasePath.
 *
 * Progress is pushed on the {@code status} event; {@link #checkNow} resolves with
 * the final outcome. Saves in WebView localStorage are untouched.
 */
@CapacitorPlugin(name = "NgContentUpdate")
public class NgContentUpdatePlugin extends Plugin {
    public static final String EVENT_STATUS = "status";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AtomicBoolean checking = new AtomicBoolean(false);

    @PluginMethod
    public void getStatus(PluginCall call) {
        ContentUpdater updater = new ContentUpdater(getContext());
        JSObject ret = new JSObject();
        ret.put("contentVersion", updater.currentContentVersion());
        ret.put("pendingRestart", updater.isPendingRestart());
        ret.put("lastCheckAt", updater.lastCheckAt());
        ret.put("lastSuccessAt", updater.lastSuccessAt());
        String err = updater.lastError();
        if (err != null) ret.put("lastError", err);
        ret.put("checking", checking.get());
        call.resolve(ret);
    }

    @PluginMethod
    public void checkNow(PluginCall call) {
        if (!checking.compareAndSet(false, true)) {
            call.reject("Update check already in progress");
            return;
        }
        Context appCtx = getContext().getApplicationContext();
        emitPhase("checking", null, null, null, null, null);
        executor.execute(() -> {
            try {
                ContentUpdater updater = new ContentUpdater(appCtx);
                ContentUpdater.Result outcome = updater.checkAndApplyForNextLaunch(
                    new ContentUpdater.ProgressListener() {
                        @Override
                        public void onChecking() {
                            emitPhase("checking", updater.currentContentVersion(), null, null, null, null);
                        }

                        @Override
                        public void onDownloading(int completed, int total, String path) {
                            emitPhase(
                                "downloading",
                                updater.currentContentVersion(),
                                completed,
                                total,
                                path,
                                null
                            );
                        }
                    }
                );
                String version = updater.currentContentVersion();
                JSObject ret = new JSObject();
                ret.put("contentVersion", version);
                ret.put("pendingRestart", updater.isPendingRestart());
                if (outcome == ContentUpdater.Result.UP_TO_DATE) {
                    emitPhase("up_to_date", version, null, null, null, null);
                    ret.put("status", "up_to_date");
                    ret.put("message", "Already up to date");
                    resolveOnMain(call, ret);
                } else if (outcome == ContentUpdater.Result.UPDATED) {
                    emitPhase("updated", version, null, null, null, null);
                    ret.put("status", "updated");
                    ret.put("message", "Update ready — restart to apply");
                    resolveOnMain(call, ret);
                } else {
                    String err = updater.lastError();
                    if (err == null) err = "Update failed";
                    emitPhase("error", version, null, null, null, err);
                    ret.put("status", "error");
                    ret.put("message", err);
                    ret.put("error", err);
                    resolveOnMain(call, ret);
                }
            } catch (Exception e) {
                String msg = e.getMessage() != null ? e.getMessage() : "Update failed";
                emitPhase("error", null, null, null, null, msg);
                rejectOnMain(call, msg);
            } finally {
                checking.set(false);
            }
        });
    }

    /**
     * Relaunches the app so Capacitor reloads with the downloaded serverBasePath.
     * WebView localStorage (number-garden-v1, fruitdrop-*) survives process restart.
     */
    @PluginMethod
    public void restartToApply(PluginCall call) {
        Context ctx = getContext();
        Intent intent = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (intent == null) {
            call.reject("Cannot relaunch Number Garden");
            return;
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
        main.post(() -> {
            ctx.startActivity(intent);
            Runtime.getRuntime().exit(0);
        });
    }

    private void emitPhase(
        String phase,
        String contentVersion,
        Integer completed,
        Integer total,
        String path,
        String error
    ) {
        JSObject data = new JSObject();
        data.put("phase", phase);
        if (contentVersion != null) data.put("contentVersion", contentVersion);
        if (completed != null) data.put("completed", completed.intValue());
        if (total != null) data.put("total", total.intValue());
        if (path != null) data.put("path", path);
        if (error != null) data.put("error", error);
        main.post(() -> notifyListeners(EVENT_STATUS, data));
    }

    private void resolveOnMain(PluginCall call, JSObject ret) {
        main.post(() -> call.resolve(ret));
    }

    private void rejectOnMain(PluginCall call, String message) {
        main.post(() -> call.reject(message));
    }
}
