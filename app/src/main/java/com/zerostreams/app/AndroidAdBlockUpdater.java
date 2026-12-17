package com.zerostreams.app;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Refreshes the supported network-rule subset from EasyList.
 * Source and attribution: https://easylist.to/ and
 * https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_general_block.txt
 */
final class AndroidAdBlockUpdater {
    private static final String URL_TEXT="https://raw.githubusercontent.com/easylist/easylist/master/easylist/easylist_general_block.txt";
    private static final long REFRESH_MS=7L*24L*60L*60L*1000L;
    private static final long RETRY_MS=60L*60L*1000L;
    private static final int MAX_BYTES=1_500_000;
    private static final ExecutorService IO=Executors.newSingleThreadExecutor(r->{
        Thread thread=new Thread(r,"ZeroPlay-AdRules");thread.setDaemon(true);return thread;
    });
    private static long lastStarted;
    private static boolean cacheLoaded;

    private AndroidAdBlockUpdater(){}

    static void refresh(Context context){
        if(context==null)return;
        Context app=context.getApplicationContext();
        synchronized(AndroidAdBlockUpdater.class){
            long now=System.currentTimeMillis();
            if(now-lastStarted<RETRY_MS)return;
            lastStarted=now;
        }
        IO.execute(()->refreshOnWorker(app));
    }

    private static void refreshOnWorker(Context context){
        File file=new File(context.getFilesDir(),"adblock-easylist-network.txt");
        AtomicFile cache=new AtomicFile(file);
        if(!cacheLoaded){
            String saved=readCache(cache);
            if(saved!=null)AdBlockRules.installExternalRules(saved);
            cacheLoaded=true;
        }
        if(file.isFile()&&System.currentTimeMillis()-file.lastModified()<REFRESH_MS)return;
        HttpURLConnection connection=null;
        try{
            URL address=new URL(URL_TEXT);
            if(!"https".equals(address.getProtocol())||!"raw.githubusercontent.com".equals(address.getHost()))return;
            connection=(HttpURLConnection)address.openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(12000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept","text/plain");
            connection.setRequestProperty("User-Agent","ZeroPlay/"+BuildConfig.VERSION_NAME+" Android ad rules");
            if(connection.getResponseCode()!=HttpURLConnection.HTTP_OK)return;
            int length=connection.getContentLength();
            if(length>MAX_BYTES)return;
            String text;
            try(InputStream in=new BufferedInputStream(connection.getInputStream())){text=readBounded(in);}
            if(!AdBlockRules.installExternalRules(text))return;
            FileOutputStream out=null;
            try{
                out=cache.startWrite();
                out.write(text.getBytes(StandardCharsets.UTF_8));
                cache.finishWrite(out);
            }catch(IOException error){
                if(out!=null)cache.failWrite(out);
            }
        }catch(Exception ignored){
            // Keep bundled rules and the last usable cached list when offline.
        }finally{if(connection!=null)connection.disconnect();}
    }

    private static String readCache(AtomicFile cache){
        try(InputStream in=cache.openRead()){return readBounded(in);}catch(Exception ignored){return null;}
    }

    private static String readBounded(InputStream in)throws IOException{
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] buffer=new byte[8192];int count;
        while((count=in.read(buffer))!=-1){
            if(out.size()+count>MAX_BYTES)throw new IOException("Ad filter list too large");
            out.write(buffer,0,count);
        }
        return new String(out.toByteArray(),StandardCharsets.UTF_8);
    }
}
