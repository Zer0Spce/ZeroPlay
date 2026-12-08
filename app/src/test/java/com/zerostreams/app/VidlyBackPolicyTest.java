package com.zerostreams.app;
import org.junit.Test;
import static org.junit.Assert.*;
public class VidlyBackPolicyTest {
    @Test public void vidlyRemoteAlwaysUsesNativeExit() {
        assertTrue(VidlyBackPolicy.useNativeExit(true,true));
        assertTrue(VidlyBackPolicy.isVidlyHost("vidly.pro"));
        assertTrue(VidlyBackPolicy.isVidlyHost("WWW.VIDLY.PRO"));
    }
    @Test public void otherSourcesAndPhoneKeepExistingBack() {
        assertFalse(VidlyBackPolicy.useNativeExit(true,false));
        assertFalse(VidlyBackPolicy.useNativeExit(false,true));
        assertFalse(VidlyBackPolicy.isVidlyHost("vidly.pro.example.org"));
        assertFalse(VidlyBackPolicy.isVidlyHost(null));
    }
}
