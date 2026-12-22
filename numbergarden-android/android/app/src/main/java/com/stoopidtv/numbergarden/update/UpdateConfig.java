package com.stoopidtv.numbergarden.update;

import java.util.TimeZone;

/** Overnight content-update settings for Number Garden. */
public final class UpdateConfig {
    private UpdateConfig() {}

    /** Live web root that publishes update.json + assets. */
    public static final String BASE_URL = "https://www.stoopidtv.com/numbergarden/";

    public static final String MANIFEST_NAME = "update.json";

    /** Family local timezone (Dev asked for late night while kids sleep). */
    public static final TimeZone ZONE = TimeZone.getTimeZone("America/Chicago");

    /** Preferred overnight window start hour (inclusive), local time. */
    public static final int WINDOW_START_HOUR = 1;

    /** Preferred overnight window end hour (exclusive), local time. */
    public static final int WINDOW_END_HOUR = 5;

    /** Target hour inside the window for the nightly one-shot. */
    public static final int TARGET_HOUR = 2;

    public static final String PREFS = "NumberGardenUpdates";
    public static final String KEY_CONTENT_VERSION = "contentVersion";
    public static final String KEY_LAST_CHECK_AT = "lastCheckAt";
    public static final String KEY_LAST_SUCCESS_AT = "lastSuccessAt";
    public static final String KEY_LAST_ERROR = "lastError";
    public static final String KEY_ACTIVE_PATH = "activeContentPath";
    /**
     * Set when a download finished while the process is alive. Cleared on next
     * cold start once Capacitor has applied {@link #CAP_SERVER_PATH}.
     */
    public static final String KEY_PENDING_RESTART = "pendingRestart";

    public static final String WORK_UNIQUE_NIGHTLY = "numbergarden-nightly-update";
    public static final String WORK_UNIQUE_CATCHUP = "numbergarden-catchup-update";

    /** If no successful check in this many ms, enqueue a catch-up download. */
    public static final long CATCHUP_AFTER_MS = 18L * 60L * 60L * 1000L;

    /**
     * Capacitor persists the alternate web root under these keys
     * ({@code com.getcapacitor.plugin.WebView}). Writing the path here applies
     * the download on the *next* process start — not mid-play.
     */
    public static final String CAP_WEBVIEW_PREFS = "CapWebViewSettings";
    public static final String CAP_SERVER_PATH = "serverBasePath";
}
