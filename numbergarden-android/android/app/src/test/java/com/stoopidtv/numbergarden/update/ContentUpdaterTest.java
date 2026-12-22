package com.stoopidtv.numbergarden.update;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;

public class ContentUpdaterTest {
    @Rule
    public TemporaryFolder tmp = new TemporaryFolder();

    private File root;
    private MemoryPrefs updatePrefs;
    private MemoryPrefs capPrefs;
    private Map<String, byte[]> http;
    private Map<String, byte[]> assets;
    /** Simulated WebView localStorage / app save blob — must survive updates. */
    private MemoryPrefs gameSave;

    @Before
    public void setUp() throws Exception {
        root = tmp.newFolder("ng-web");
        updatePrefs = new MemoryPrefs();
        capPrefs = new MemoryPrefs();
        gameSave = new MemoryPrefs();
        gameSave.putString("number-garden-v1", "{\"name\":\"Kid\",\"flowers\":3,\"coloring\":{\"pages\":{\"shapes\":\"ink\"}}}");
        gameSave.apply();
        http = new HashMap<>();
        assets = new HashMap<>();
        updatePrefs.putString(UpdateConfig.KEY_CONTENT_VERSION, "number-garden-v5");
        updatePrefs.apply();
    }

    @Test
    public void downloadsNewerVersionAndPointsCapacitorPathForNextLaunch() throws Exception {
        String index = "<html><body>v6 coloring garden</body></html>";
        String coloring = "/* coloring v6 */";
        putRemote("number-garden-v6", mapOf(
            "index.html", index.getBytes(StandardCharsets.UTF_8),
            "coloring.js", coloring.getBytes(StandardCharsets.UTF_8)
        ));

        ContentUpdater updater = newUpdater();
        assertEquals(ContentUpdater.Result.UPDATED, updater.checkAndApplyForNextLaunch());

        String path = capPrefs.getString(UpdateConfig.CAP_SERVER_PATH, null);
        assertNotNull(path);
        File active = new File(path);
        assertTrue(active.isDirectory());
        assertEquals(index, Files.readString(new File(active, "index.html").toPath()));
        assertEquals(coloring, Files.readString(new File(active, "coloring.js").toPath()));
        assertEquals("number-garden-v6", updatePrefs.getString(UpdateConfig.KEY_CONTENT_VERSION, null));
        assertEquals("1", updatePrefs.getString(UpdateConfig.KEY_PENDING_RESTART, null));

        // Saved progress / coloring drawings live outside the content tree and survive.
        assertTrue(gameSave.getString("number-garden-v1", "").contains("\"flowers\":3"));
        assertTrue(gameSave.getString("number-garden-v1", "").contains("shapes"));
    }

    @Test
    public void failedDownloadLeavesPreviousVersionWorking() throws Exception {
        // Seed an already-active v5 content dir and Capacitor path.
        File v5 = new File(root, "number-garden-v5");
        assertTrue(v5.mkdirs());
        Files.writeString(new File(v5, "index.html").toPath(), "old-v5");
        capPrefs.putString(UpdateConfig.CAP_SERVER_PATH, v5.getAbsolutePath());
        capPrefs.apply();
        updatePrefs.putString(UpdateConfig.KEY_ACTIVE_PATH, v5.getAbsolutePath());
        updatePrefs.putString(UpdateConfig.KEY_CONTENT_VERSION, "number-garden-v5");
        updatePrefs.apply();

        // Manifest promises v6 but the file hash will not match → failure.
        JSONObject manifest = new JSONObject();
        manifest.put("version", "number-garden-v6");
        manifest.put("baseUrl", UpdateConfig.BASE_URL);
        JSONArray files = new JSONArray();
        JSONObject f = new JSONObject();
        f.put("path", "index.html");
        f.put("sha256", "0000000000000000000000000000000000000000000000000000000000000000");
        f.put("bytes", 4);
        files.put(f);
        manifest.put("files", files);
        http.put(UpdateConfig.BASE_URL + "update.json", manifest.toString().getBytes(StandardCharsets.UTF_8));
        http.put(UpdateConfig.BASE_URL + "index.html", "bad".getBytes(StandardCharsets.UTF_8));

        ContentUpdater updater = newUpdater();
        assertEquals(ContentUpdater.Result.FAILED, updater.checkAndApplyForNextLaunch());

        assertEquals(v5.getAbsolutePath(), capPrefs.getString(UpdateConfig.CAP_SERVER_PATH, null));
        assertEquals("number-garden-v5", updatePrefs.getString(UpdateConfig.KEY_CONTENT_VERSION, null));
        assertEquals("old-v5", Files.readString(new File(v5, "index.html").toPath()));
        assertFalse(new File(root, "staging").exists());
        assertNotNull(updatePrefs.getString(UpdateConfig.KEY_LAST_ERROR, null));
        assertTrue(gameSave.getString("number-garden-v1", "").contains("Kid"));
    }

    @Test
    public void upToDateSkipsDownload() throws Exception {
        JSONObject manifest = new JSONObject();
        manifest.put("version", "number-garden-v5");
        manifest.put("baseUrl", UpdateConfig.BASE_URL);
        manifest.put("files", new JSONArray().put(new JSONObject()
            .put("path", "index.html")
            .put("sha256", ContentUpdater.sha256Bytes("x".getBytes(StandardCharsets.UTF_8)))
            .put("bytes", 1)));
        http.put(UpdateConfig.BASE_URL + "update.json", manifest.toString().getBytes(StandardCharsets.UTF_8));

        assertEquals(ContentUpdater.Result.UP_TO_DATE, newUpdater().checkAndApplyForNextLaunch());
        assertEquals(null, capPrefs.getString(UpdateConfig.CAP_SERVER_PATH, null));
        assertFalse(newUpdater().isPendingRestart());
    }

    @Test
    public void manualCheckReportsProgressAndMarksPendingRestart() throws Exception {
        String index = "<html>v7</html>";
        String fruit = "<!-- fruitdrop -->";
        putRemote("number-garden-v7", mapOf(
            "index.html", index.getBytes(StandardCharsets.UTF_8),
            "fruitdrop.html", fruit.getBytes(StandardCharsets.UTF_8)
        ));

        java.util.List<String> phases = new java.util.ArrayList<>();
        java.util.List<Integer> progressDone = new java.util.ArrayList<>();
        ContentUpdater.ProgressListener listener = new ContentUpdater.ProgressListener() {
            @Override
            public void onChecking() {
                phases.add("checking");
            }

            @Override
            public void onDownloading(int completed, int total, String path) {
                phases.add("downloading");
                progressDone.add(completed);
                assertTrue(total >= 2);
            }
        };

        ContentUpdater updater = newUpdater();
        assertEquals(ContentUpdater.Result.UPDATED, updater.checkAndApplyForNextLaunch(listener));
        assertTrue(phases.contains("checking"));
        assertTrue(phases.contains("downloading"));
        assertFalse(progressDone.isEmpty());
        assertTrue(updater.isPendingRestart());
        assertEquals("number-garden-v7", updater.currentContentVersion());
        assertNotNull(capPrefs.getString(UpdateConfig.CAP_SERVER_PATH, null));
        // Game + Fruit Drop saves live outside the content tree.
        assertTrue(gameSave.getString("number-garden-v1", "").contains("Kid"));
        gameSave.putString("fruitdrop-best", "42");
        gameSave.apply();
        assertEquals("42", gameSave.getString("fruitdrop-best", null));
    }

    @Test
    public void manualCheckUpToDateKeepsWorkingVersion() throws Exception {
        JSONObject manifest = new JSONObject();
        manifest.put("version", "number-garden-v5");
        manifest.put("baseUrl", UpdateConfig.BASE_URL);
        manifest.put("files", new JSONArray().put(new JSONObject()
            .put("path", "index.html")
            .put("sha256", ContentUpdater.sha256Bytes("x".getBytes(StandardCharsets.UTF_8)))
            .put("bytes", 1)));
        http.put(UpdateConfig.BASE_URL + "update.json", manifest.toString().getBytes(StandardCharsets.UTF_8));

        java.util.concurrent.atomic.AtomicBoolean checked = new java.util.concurrent.atomic.AtomicBoolean(false);
        ContentUpdater.Result result = newUpdater().checkAndApplyForNextLaunch(new ContentUpdater.ProgressListener() {
            @Override
            public void onChecking() {
                checked.set(true);
            }

            @Override
            public void onDownloading(int completed, int total, String path) {
                throw new AssertionError("should not download when up to date");
            }
        });
        assertTrue(checked.get());
        assertEquals(ContentUpdater.Result.UP_TO_DATE, result);
        assertEquals("number-garden-v5", newUpdater().currentContentVersion());
    }

    @Test
    public void overnightWindowTargetIsTwoAmChicago() {
        java.util.Calendar noon = java.util.Calendar.getInstance(UpdateConfig.ZONE);
        noon.set(2026, java.util.Calendar.DECEMBER, 22, 12, 0, 0);
        noon.set(java.util.Calendar.MILLISECOND, 0);
        long delay = OvernightWindow.millisUntilNextTarget(noon);
        java.util.Calendar expect = (java.util.Calendar) noon.clone();
        expect.add(java.util.Calendar.DAY_OF_YEAR, 1);
        expect.set(java.util.Calendar.HOUR_OF_DAY, 2);
        expect.set(java.util.Calendar.MINUTE, 0);
        expect.set(java.util.Calendar.SECOND, 0);
        expect.set(java.util.Calendar.MILLISECOND, 0);
        assertEquals(expect.getTimeInMillis() - noon.getTimeInMillis(), delay);

        java.util.Calendar inWindow = java.util.Calendar.getInstance(UpdateConfig.ZONE);
        inWindow.set(2026, java.util.Calendar.DECEMBER, 23, 3, 15, 0);
        inWindow.set(java.util.Calendar.MILLISECOND, 0);
        assertEquals(5_000L, OvernightWindow.millisUntilNextTarget(inWindow));
    }

    private ContentUpdater newUpdater() {
        return new ContentUpdater(
            url -> {
                byte[] body = http.get(url);
                if (body == null) throw new IllegalStateException("404 " + url);
                return body;
            },
            path -> assets.get(path),
            updatePrefs,
            capPrefs,
            root,
            "number-garden-v5"
        );
    }

    private void putRemote(String version, Map<String, byte[]> files) throws Exception {
        JSONObject manifest = new JSONObject();
        manifest.put("version", version);
        manifest.put("baseUrl", UpdateConfig.BASE_URL);
        JSONArray arr = new JSONArray();
        for (Map.Entry<String, byte[]> e : files.entrySet()) {
            JSONObject f = new JSONObject();
            f.put("path", e.getKey());
            f.put("sha256", ContentUpdater.sha256Bytes(e.getValue()));
            f.put("bytes", e.getValue().length);
            arr.put(f);
            http.put(UpdateConfig.BASE_URL + e.getKey(), e.getValue());
        }
        manifest.put("files", arr);
        http.put(UpdateConfig.BASE_URL + "update.json", manifest.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static Map<String, byte[]> mapOf(Object... kv) {
        Map<String, byte[]> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            m.put((String) kv[i], (byte[]) kv[i + 1]);
        }
        return m;
    }

    private static final class MemoryPrefs implements ContentUpdater.Prefs {
        private final Map<String, Object> data = new HashMap<>();
        private final Map<String, Object> pending = new HashMap<>();

        @Override
        public String getString(String key, String def) {
            Object v = data.get(key);
            return v instanceof String ? (String) v : def;
        }

        @Override
        public long getLong(String key, long def) {
            Object v = data.get(key);
            return v instanceof Long ? (Long) v : def;
        }

        @Override
        public void putString(String key, String value) {
            pending.put(key, value);
        }

        @Override
        public void putLong(String key, long value) {
            pending.put(key, value);
        }

        @Override
        public void remove(String key) {
            pending.put(key, null);
        }

        @Override
        public void apply() {
            for (Map.Entry<String, Object> e : pending.entrySet()) {
                if (e.getValue() == null) data.remove(e.getKey());
                else data.put(e.getKey(), e.getValue());
            }
            pending.clear();
        }
    }
}
