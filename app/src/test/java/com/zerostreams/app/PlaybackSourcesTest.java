package com.zerostreams.app;
import org.junit.Test;
import static org.junit.Assert.*;
public class PlaybackSourcesTest {
    @Test public void allSourcesUseTmdbMovieAndEpisodeIds(){
        for(String provider:PlaybackSources.IDS){if(provider.equals("rawcast"))continue;String movie=PlaybackSources.url("299534","movie",1,1,provider),tv=PlaybackSources.url("1399","tv",0,2,provider);assertTrue(PlaybackSources.trusted(movie));assertTrue(movie.contains("299534"));assertTrue(tv.contains("1399"));assertTrue(tv.contains(provider.equals("mappletv")?"/watch/tv/1399-0-2":"/tv/1399/0/2"));}
        assertTrue(PlaybackSources.url("299534","movie",1,1,"vidstuck").contains("vidstuck.st/embed/movie/299534"));
        assertTrue(PlaybackSources.url("299534","movie",1,1,"embedwave").contains("embedwave.cc/embed/movie/299534"));
        String zxc=PlaybackSources.url("299534","movie",1,1,"zxcstream");
        assertTrue(zxc.contains("zxcstream.cc/player/movie/299534"));
        assertTrue(zxc.contains("autoplay=true"));
        assertEquals("https://vidrock.to/movie/299534",PlaybackSources.url("299534","movie",1,1,"vidrock"));
        assertEquals("https://vidrock.to/tv/1399/1/2",PlaybackSources.url("1399","tv",1,2,"vidrock"));
        assertEquals("https://vidnest.fun/movie/299534",PlaybackSources.url("299534","movie",1,1,"vidnest"));
        assertEquals("https://vidnest.fun/tv/1399/1/2",PlaybackSources.url("1399","tv",1,2,"vidnest"));
        assertEquals("https://embed.vidrift.net/embed/movie/299534",PlaybackSources.url("299534","movie",1,1,"vidrift"));
        assertEquals("https://embed.vidrift.net/embed/tv/1399/1/2",PlaybackSources.url("1399","tv",1,2,"vidrift"));
        assertEquals("https://vidfast.vc/movie/299534",PlaybackSources.url("299534","movie",1,1,"vidfast"));
        assertEquals("https://vidfast.vc/tv/1399/1/2",PlaybackSources.url("1399","tv",1,2,"vidfast"));
        assertEquals("https://vaplayer.ru/embed/movie/299534",PlaybackSources.url("299534","movie",1,1,"vidapi"));
        assertEquals("https://vaplayer.ru/embed/tv/1399/1/2",PlaybackSources.url("1399","tv",1,2,"vidapi"));
        assertEquals("https://mapple.fun/watch/movie/299534",PlaybackSources.url("299534","movie",1,1,"mappletv"));
        assertEquals("https://mapple.fun/watch/tv/1399-0-2",PlaybackSources.url("1399","tv",0,2,"mappletv"));
        assertEquals("https://vidly.pro/movie/299534",PlaybackSources.url("299534","movie",1,1,"vidly"));
        assertEquals("https://vidcore.org/embed/tv/1399/0/2",PlaybackSources.url("1399","tv",0,2,"vidcore"));
        assertTrue(PlaybackSources.url("299534","movie",1,1,"chillflix").contains("prefer4k=1"));
        assertEquals("VidSrc [Offline]",PlaybackSources.NAMES[3]);
        assertEquals("Vidrock.to [Offline]",PlaybackSources.NAMES[4]);
    }
    @Test public void androidOwnsAutomaticNextEpisodeSwitching(){
        String vidstuck=PlaybackSources.url("1399","tv",1,2,"vidstuck");
        assertTrue(vidstuck.contains("nextEpisode=true"));
        assertTrue(vidstuck.contains("episodeSelector=true"));
        assertFalse(vidstuck.contains("autoplayNextEpisode=true"));
        String vidsrc=PlaybackSources.url("1399","tv",1,2,"vidsrc-sh");
        assertFalse(vidsrc.contains("autonext=1"));
    }
    @Test public void originsAreExactAndUnknownSourcesFallBack(){assertFalse(PlaybackSources.trusted("https://vidsrc.sh.attacker.example/embed/movie/1"));assertFalse(PlaybackSources.trusted("http://vidsrc.sh/embed/movie/1"));assertFalse(PlaybackSources.trusted("https://vidsrc.sh:8443/embed/movie/1"));assertTrue(PlaybackSources.trusted("https://embedwave.cc/embed/movie/1"));assertTrue(PlaybackSources.trusted("https://zxcstream.cc/player/movie/1"));
        assertTrue(PlaybackSources.trusted("https://vidrock.to/movie/1"));
        assertTrue(PlaybackSources.trusted("https://vidnest.fun/tv/1399/1/2"));
        assertTrue(PlaybackSources.trusted("https://embed.vidrift.net/embed/movie/1"));assertTrue(PlaybackSources.trusted("https://vidfast.vc/movie/1"));assertTrue(PlaybackSources.trusted("https://vaplayer.ru/embed/movie/1"));
        for(String origin:new String[]{"https://mapple.fun/watch/movie/1","https://vidly.pro/movie/1","https://vidcore.org/embed/movie/1","https://www.chillflix.pw/embed/movie/1"})assertTrue(PlaybackSources.trusted(origin));
        assertFalse(PlaybackSources.trusted("https://mapple.fun.attacker.example/watch/movie/1"));
        assertFalse(PlaybackSources.trusted("https://embed.vidrift.net.attacker.example/embed/movie/1"));assertEquals(15,PlaybackSources.IDS.length);assertEquals(0,PlaybackSources.index("unknown"));}
    @Test(expected=IllegalArgumentException.class) public void nexstreamDisabledWithoutSecureApi(){PlaybackSources.url("550","movie",1,1,"nexstream");}
    @Test(expected=IllegalArgumentException.class) public void rawcastRequiresSecureApi(){PlaybackSources.url("550","movie",1,1,"rawcast");}
    @Test(expected=IllegalArgumentException.class) public void rejectsMalformedIds(){PlaybackSources.url("../private","movie",1,1,"vidstuck");}
}
