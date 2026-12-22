package com.stoopidtv.numbergarden.update;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Parsed update.json from the Number Garden site. */
public final class UpdateManifest {
    public final String version;
    public final String baseUrl;
    public final List<FileEntry> files;

    public UpdateManifest(String version, String baseUrl, List<FileEntry> files) {
        this.version = version;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
        this.files = Collections.unmodifiableList(files);
    }

    public static UpdateManifest parse(String json) throws Exception {
        JSONObject root = new JSONObject(json);
        String version = root.getString("version");
        String baseUrl = root.optString("baseUrl", UpdateConfig.BASE_URL);
        JSONArray arr = root.getJSONArray("files");
        List<FileEntry> files = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            JSONObject f = arr.getJSONObject(i);
            files.add(
                new FileEntry(
                    f.getString("path"),
                    f.getString("sha256").toLowerCase(),
                    f.getLong("bytes")
                )
            );
        }
        if (version == null || version.isEmpty()) {
            throw new IllegalArgumentException("update.json missing version");
        }
        if (files.isEmpty()) {
            throw new IllegalArgumentException("update.json has no files");
        }
        return new UpdateManifest(version, baseUrl, files);
    }

    public static final class FileEntry {
        public final String path;
        public final String sha256;
        public final long bytes;

        public FileEntry(String path, String sha256, long bytes) {
            this.path = path;
            this.sha256 = sha256;
            this.bytes = bytes;
        }
    }
}
