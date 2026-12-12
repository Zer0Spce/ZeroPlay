package com.zerostreams.app;

import androidx.media3.common.C;
import org.junit.Test;
import static org.junit.Assert.assertEquals;

public class LivePpvDiagnosticsTest {
    @Test public void labelsMedia3Loads() {
        assertEquals("Entry playlist", LivePpvDiagnostics.stage(C.DATA_TYPE_MANIFEST,true));
        assertEquals("Variant/rendition playlist", LivePpvDiagnostics.stage(C.DATA_TYPE_MANIFEST,false));
        assertEquals("Media segment", LivePpvDiagnostics.stage(C.DATA_TYPE_MEDIA,false));
        assertEquals("Initialization segment", LivePpvDiagnostics.stage(C.DATA_TYPE_MEDIA_INITIALIZATION,false));
        assertEquals("Key/license", LivePpvDiagnostics.stage(C.DATA_TYPE_DRM,false));
        assertEquals("Other request", LivePpvDiagnostics.stage(C.DATA_TYPE_UNKNOWN,true));
    }
}
