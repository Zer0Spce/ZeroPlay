package com.zerostreams.app;

/** Vidly's embedded controls cannot reliably acknowledge Back; use the native exit dialog. */
final class VidlyBackPolicy {
    private VidlyBackPolicy() {}
    static boolean isVidlyHost(String host) {
        return "vidly.pro".equalsIgnoreCase(host) || "www.vidly.pro".equalsIgnoreCase(host);
    }
    static boolean useNativeExit(boolean tv, boolean vidly) { return tv && vidly; }
}
