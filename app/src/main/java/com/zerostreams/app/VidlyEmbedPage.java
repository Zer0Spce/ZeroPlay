package com.zerostreams.app;

/** A real local embedding document for Vidly's published iframe API. */
final class VidlyEmbedPage {
    static final String ORIGIN="https://appassets.androidplatform.net";
    static final String URL=ORIGIN+"/zeroplay/vidly-player.html";
    private VidlyEmbedPage(){}
    static String html(String address){
        if(!PlaybackSources.trusted(address)||!address.startsWith("https://vidly.pro/"))
            throw new IllegalArgumentException("Invalid Vidly embed URL");
        String safe=address.replace("&","&amp;").replace("\"","&quot;").replace("<","&lt;").replace(">","&gt;");
        return "<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            +"<style>html,body{width:100%;height:100%;margin:0;overflow:hidden;background:#000}iframe{display:block;width:100%;height:100%;border:0}</style>"
            +"</head><body><iframe id=\"vidly\" title=\"Vidly player\" src=\""+safe+"\" width=\"100%\" height=\"100%\" frameborder=\"0\" allowfullscreen allow=\"autoplay; encrypted-media; picture-in-picture\"></iframe>"
            +"<script>window.addEventListener('message',function(e){var f=document.getElementById('vidly');"
            +"if(e.origin!=='https://vidly.pro'||e.source!==f.contentWindow||!e.data||e.data.type!=='VIDLY_PLAYER_EVENT')return;"
            +"var d=e.data.data;if(!d||!['movie','tv'].includes(d.mediaType)||!Number.isFinite(d.currentTime)||!Number.isFinite(d.duration)||d.duration<=0||!window.ZeroProgress)return;"
            +"window.ZeroProgress.postMessage(JSON.stringify({id:d.tmdbId,type:d.mediaType,timestamp:d.currentTime,duration:d.duration,season:d.season,episode:d.episode}));});</script></body></html>";
    }
}
