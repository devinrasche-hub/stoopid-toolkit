package com.stoopidtv.numbergarden.update;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Downloads Number Garden web content into app-private storage and points Capacitor
 * at it for the *next* launch (writes CapWebViewSettings.serverBasePath only).
 *
 * Never swaps the live WebView path while the child is playing.
 */
public final class ContentUpdater {
    public enum Result {
        UP_TO_DATE,
        UPDATED,
        FAILED
    }

    /** Optional callbacks for on-demand / parent-triggered checks. */
    public interface ProgressListener {
        void onChecking();
        void onDownloading(int completed, int total, String path);
    }

    public interface HttpClient {
        byte[] get(String url) throws Exception;
    }

    public interface AssetSource {
        /** @return file bytes, or null if the asset is missing */
        byte[] open(String assetPath) throws Exception;
    }

    public interface Prefs {
        String getString(String key, String def);
        long getLong(String key, long def);
        void putString(String key, String value);
        void putLong(String key, long value);
        void remove(String key);
        void apply();
    }

    private final HttpClient http;
    private final AssetSource assets;
    private final Prefs updatePrefs;
    private final Prefs capPrefs;
    private final File rootDir;
    private final String bundledVersionFallback;

    public ContentUpdater(Context context) {
        this(
            ContentUpdater::defaultGet,
            assetSourceFrom(context),
            prefsFrom(context.getSharedPreferences(UpdateConfig.PREFS, Context.MODE_PRIVATE)),
            prefsFrom(context.getSharedPreferences(UpdateConfig.CAP_WEBVIEW_PREFS, Context.MODE_PRIVATE)),
            new File(context.getFilesDir(), "ng-web"),
            null
        );
    }

    public ContentUpdater(
        HttpClient http,
        AssetSource assets,
        Prefs updatePrefs,
        Prefs capPrefs,
        File rootDir,
        String bundledVersionFallback
    ) {
        this.http = http;
        this.assets = assets;
        this.updatePrefs = updatePrefs;
        this.capPrefs = capPrefs;
        this.rootDir = rootDir;
        this.bundledVersionFallback = bundledVersionFallback;
    }

    public Result checkAndApplyForNextLaunch() {
        return checkAndApplyForNextLaunch(null);
    }

    public Result checkAndApplyForNextLaunch(ProgressListener progress) {
        updatePrefs.putLong(UpdateConfig.KEY_LAST_CHECK_AT, System.currentTimeMillis());
        updatePrefs.apply();
        if (progress != null) progress.onChecking();
        try {
            String manifestJson = new String(
                http.get(UpdateConfig.BASE_URL + UpdateConfig.MANIFEST_NAME),
                StandardCharsets.UTF_8
            );
            UpdateManifest remote = UpdateManifest.parse(manifestJson);
            String localVersion = currentContentVersion();
            if (remote.version.equals(localVersion)) {
                updatePrefs.putLong(UpdateConfig.KEY_LAST_SUCCESS_AT, System.currentTimeMillis());
                updatePrefs.remove(UpdateConfig.KEY_LAST_ERROR);
                updatePrefs.apply();
                return Result.UP_TO_DATE;
            }

            File staging = new File(rootDir, "staging");
            deleteRecursively(staging);
            if (!staging.mkdirs()) {
                throw new IllegalStateException("Cannot create staging dir");
            }

            File previous = resolveActiveDir();
            int total = remote.files.size();
            int completed = 0;

            for (UpdateManifest.FileEntry entry : remote.files) {
                if (progress != null) progress.onDownloading(completed, total, entry.path);
                File dest = new File(staging, entry.path);
                File parent = dest.getParentFile();
                if (parent != null && !parent.exists() && !parent.mkdirs()) {
                    throw new IllegalStateException("Cannot mkdir " + parent);
                }

                if (previous != null) {
                    File prevFile = new File(previous, entry.path);
                    if (prevFile.isFile() && entry.sha256.equals(sha256File(prevFile))) {
                        copyFile(prevFile, dest);
                        completed++;
                        continue;
                    }
                }

                if (copyAssetIfMatches("public/" + entry.path, dest, entry.sha256)) {
                    completed++;
                    continue;
                }

                byte[] bytes = http.get(remote.baseUrl + entry.path);
                String got = sha256Bytes(bytes);
                if (!entry.sha256.equals(got)) {
                    throw new IllegalStateException(
                        "Hash mismatch for " + entry.path + " expected " + entry.sha256 + " got " + got
                    );
                }
                if (entry.bytes > 0 && bytes.length != entry.bytes) {
                    throw new IllegalStateException(
                        "Size mismatch for " + entry.path + " expected " + entry.bytes + " got " + bytes.length
                    );
                }
                writeBytes(dest, bytes);
                completed++;
            }
            if (progress != null && total > 0) {
                progress.onDownloading(completed, total, null);
            }

            writeBytes(new File(staging, UpdateConfig.MANIFEST_NAME), manifestJson.getBytes(StandardCharsets.UTF_8));

            if (!new File(staging, "index.html").isFile()) {
                throw new IllegalStateException("staging missing index.html");
            }

            File promoted = new File(rootDir, sanitizeVersion(remote.version));
            if (promoted.exists()) {
                deleteRecursively(promoted);
            }
            if (!staging.renameTo(promoted)) {
                copyDirectory(staging, promoted);
                deleteRecursively(staging);
            }

            // Persist path for Capacitor's next loadWebView — do NOT call setServerBasePath now.
            capPrefs.putString(UpdateConfig.CAP_SERVER_PATH, promoted.getAbsolutePath());
            capPrefs.apply();

            updatePrefs.putString(UpdateConfig.KEY_CONTENT_VERSION, remote.version);
            updatePrefs.putString(UpdateConfig.KEY_ACTIVE_PATH, promoted.getAbsolutePath());
            updatePrefs.putString(UpdateConfig.KEY_PENDING_RESTART, "1");
            updatePrefs.putLong(UpdateConfig.KEY_LAST_SUCCESS_AT, System.currentTimeMillis());
            updatePrefs.remove(UpdateConfig.KEY_LAST_ERROR);
            updatePrefs.apply();

            cleanupOldVersions(promoted);
            return Result.UPDATED;
        } catch (Exception e) {
            updatePrefs.putString(UpdateConfig.KEY_LAST_ERROR, String.valueOf(e.getMessage()));
            updatePrefs.apply();
            deleteRecursively(new File(rootDir, "staging"));
            return Result.FAILED;
        }
    }

    public String currentContentVersion() {
        return updatePrefs.getString(UpdateConfig.KEY_CONTENT_VERSION, readBundledVersion());
    }

    public boolean isPendingRestart() {
        return "1".equals(updatePrefs.getString(UpdateConfig.KEY_PENDING_RESTART, null));
    }

    public String lastError() {
        return updatePrefs.getString(UpdateConfig.KEY_LAST_ERROR, null);
    }

    public long lastCheckAt() {
        return updatePrefs.getLong(UpdateConfig.KEY_LAST_CHECK_AT, 0L);
    }

    public long lastSuccessAt() {
        return updatePrefs.getLong(UpdateConfig.KEY_LAST_SUCCESS_AT, 0L);
    }

    public String readBundledVersion() {
        if (bundledVersionFallback != null) return bundledVersionFallback;
        try {
            byte[] raw = assets.open("public/" + UpdateConfig.MANIFEST_NAME);
            if (raw == null) return "bundled";
            return new JSONObject(new String(raw, StandardCharsets.UTF_8)).getString("version");
        } catch (Exception e) {
            return "bundled";
        }
    }

    /** Clears the "restart to apply" flag after Capacitor has loaded the new path. */
    public static void clearPendingRestart(Context context) {
        context.getSharedPreferences(UpdateConfig.PREFS, Context.MODE_PRIVATE)
            .edit()
            .remove(UpdateConfig.KEY_PENDING_RESTART)
            .apply();
    }

    private File resolveActiveDir() {
        String path = updatePrefs.getString(UpdateConfig.KEY_ACTIVE_PATH, null);
        if (path != null) {
            File f = new File(path);
            if (f.isDirectory()) return f;
        }
        String capPath = capPrefs.getString(UpdateConfig.CAP_SERVER_PATH, null);
        if (capPath != null && !capPath.isEmpty()) {
            File f = new File(capPath);
            if (f.isDirectory()) return f;
        }
        return null;
    }

    private void cleanupOldVersions(File keep) {
        File[] kids = rootDir.listFiles();
        if (kids == null) return;
        File previous = null;
        for (File kid : kids) {
            if (!kid.isDirectory()) continue;
            if ("staging".equals(kid.getName())) {
                deleteRecursively(kid);
                continue;
            }
            if (kid.getAbsolutePath().equals(keep.getAbsolutePath())) continue;
            if (previous == null || kid.lastModified() > previous.lastModified()) {
                if (previous != null) deleteRecursively(previous);
                previous = kid;
            } else {
                deleteRecursively(kid);
            }
        }
    }

    private boolean copyAssetIfMatches(String assetPath, File dest, String expectedSha) {
        try {
            byte[] bytes = assets.open(assetPath);
            if (bytes == null) return false;
            if (!expectedSha.equals(sha256Bytes(bytes))) return false;
            writeBytes(dest, bytes);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static AssetSource assetSourceFrom(Context context) {
        final AssetManager am = context.getAssets();
        return assetPath -> {
            try (InputStream in = am.open(assetPath)) {
                return readAll(in);
            } catch (Exception e) {
                return null;
            }
        };
    }

    private static Prefs prefsFrom(SharedPreferences sp) {
        return new Prefs() {
            private final SharedPreferences.Editor editor = sp.edit();

            @Override
            public String getString(String key, String def) {
                return sp.getString(key, def);
            }

            @Override
            public long getLong(String key, long def) {
                return sp.getLong(key, def);
            }

            @Override
            public void putString(String key, String value) {
                editor.putString(key, value);
            }

            @Override
            public void putLong(String key, long value) {
                editor.putLong(key, value);
            }

            @Override
            public void remove(String key) {
                editor.remove(key);
            }

            @Override
            public void apply() {
                editor.apply();
            }
        };
    }

    private static byte[] defaultGet(String urlString) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlString).openConnection();
        conn.setConnectTimeout(30_000);
        conn.setReadTimeout(120_000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("Accept", "*/*");
        conn.setRequestProperty("User-Agent", "NumberGardenAndroidUpdater/1.6.1");
        try {
            int code = conn.getResponseCode();
            InputStream in = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (in == null) throw new IllegalStateException("HTTP " + code + " empty for " + urlString);
            byte[] body = readAll(in);
            if (code >= 400) {
                throw new IllegalStateException("HTTP " + code + " for " + urlString);
            }
            return body;
        } finally {
            conn.disconnect();
        }
    }

    static String sanitizeVersion(String version) {
        return version.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    static String sha256Bytes(byte[] bytes) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] dig = md.digest(bytes);
        StringBuilder sb = new StringBuilder(dig.length * 2);
        for (byte b : dig) sb.append(String.format(Locale.US, "%02x", b));
        return sb.toString();
    }

    static String sha256File(File file) throws Exception {
        try (InputStream in = new FileInputStream(file)) {
            return sha256Bytes(readAll(in));
        }
    }

    static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    static void writeBytes(File dest, byte[] bytes) throws Exception {
        try (OutputStream out = new FileOutputStream(dest)) {
            out.write(bytes);
            out.flush();
        }
    }

    static void copyFile(File from, File to) throws Exception {
        try (InputStream in = new FileInputStream(from); OutputStream out = new FileOutputStream(to)) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
            out.flush();
        }
    }

    static void copyDirectory(File from, File to) throws Exception {
        if (!to.exists() && !to.mkdirs()) throw new IllegalStateException("mkdir " + to);
        File[] kids = from.listFiles();
        if (kids == null) return;
        for (File kid : kids) {
            File target = new File(to, kid.getName());
            if (kid.isDirectory()) copyDirectory(kid, target);
            else copyFile(kid, target);
        }
    }

    static void deleteRecursively(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] kids = file.listFiles();
            if (kids != null) {
                for (File kid : kids) deleteRecursively(kid);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }
}
