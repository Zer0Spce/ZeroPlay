package com.zerostreams.app;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Independent last-good channel cache for the optional PPV source. */
final class PpvSource2 {
    static final String URL = "https://raw.githubusercontent.com/Zer0Spce/ZeroStreams/refs/heads/main/PPV.m3u";
    private static File file(Context context){return new File(context.getFilesDir(),"livetv-source2.m3u");}
    static PlaylistStore.Snapshot cached(Context context) throws IOException {
        File f=file(context);
        try(InputStream in=new AtomicFile(f).openRead()){
            return new PlaylistStore.Snapshot(M3uPlaylist.parse(read(in)),f.lastModified());
        }
    }
    static PlaylistStore.Snapshot fetch(Context context) throws IOException {
        HttpURLConnection connection=(HttpURLConnection)new URL(URL).openConnection();
        connection.setConnectTimeout(12000);connection.setReadTimeout(20000);
        connection.setUseCaches(false);connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Cache-Control","no-cache");
        connection.setRequestProperty("Accept","application/vnd.apple.mpegurl, audio/x-mpegurl, text/plain");
        try {
            if(connection.getResponseCode()!=200)throw new IOException("Playlist HTTP "+connection.getResponseCode());
            String body;try(InputStream in=connection.getInputStream()){body=read(in);}
            List<M3uPlaylist.Channel> channels=M3uPlaylist.parse(body);
            AtomicFile cache=new AtomicFile(file(context));FileOutputStream out=null;
            try{out=cache.startWrite();out.write(body.getBytes(StandardCharsets.UTF_8));cache.finishWrite(out);}
            catch(IOException e){if(out!=null)cache.failWrite(out);throw e;}
            return new PlaylistStore.Snapshot(channels,System.currentTimeMillis());
        } finally {connection.disconnect();}
    }
    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;
        while((n=in.read(b))!=-1){if(out.size()+n>5_000_000)throw new IOException("Playlist too large");out.write(b,0,n);}
        return new String(out.toByteArray(),StandardCharsets.UTF_8);
    }
}
