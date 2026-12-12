package com.zerostreams.app;

import android.util.Log;
import androidx.media3.common.C;
import androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException;
import androidx.media3.exoplayer.analytics.AnalyticsListener;
import androidx.media3.exoplayer.source.LoadEventInfo;
import androidx.media3.exoplayer.source.MediaLoadData;
import java.io.IOException;
import java.util.WeakHashMap;

/** One listener per PPV player. Never print URLs, headers or response bodies. */
final class LivePpvDiagnostics implements AnalyticsListener {
    private final String initialUri;
    private final WeakHashMap<Throwable,String> stages = new WeakHashMap<>();

    LivePpvDiagnostics(String initialUri) {
        this.initialUri = initialUri;
    }

    static String stage(int type, boolean original) {
        switch (type) {
            case C.DATA_TYPE_MANIFEST:
                return original ? "Entry playlist" : "Variant/rendition playlist";
            case C.DATA_TYPE_MEDIA: return "Media segment";
            case C.DATA_TYPE_MEDIA_INITIALIZATION: return "Initialization segment";
            case C.DATA_TYPE_DRM: return "Key/license";
            default: return "Other request";
        }
    }

    @Override public void onLoadError(EventTime time, LoadEventInfo info,
            MediaLoadData data, IOException error, boolean canceled) {
        String stage = stage(data.dataType, initialUri.equals(info.dataSpec.uri.toString()));
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            stages.put(cause, stage);
            if (cause instanceof InvalidResponseCodeException) {
                Log.w("ZeroPlayLivePpv", stage + " · HTTP " +
                        ((InvalidResponseCodeException) cause).responseCode);
            }
        }
    }

    // Concurrent audio and video loads can fail at different stages.
    String describe(Throwable error, String reason) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            String stage = stages.get(cause);
            if (stage != null) return reason + " · " + stage;
        }
        return reason;
    }
}
