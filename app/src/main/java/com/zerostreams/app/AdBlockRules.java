package com.zerostreams.app;

import java.util.*;

/** Pure rules engine shared by runtime code and plain-Java regression tests. */
final class AdBlockRules {
    static final String RULESET_VERSION="2.2.7.5-android-easylist";

    interface Observer { void onBlocked(String host,String reason); }

    private static final String[] DOMAINS={
        "doubleclick.net", "googlesyndication.com", "googleadservices.com",
        "adsterra.com", "adsterra.org", "popads.net", "popcash.net",
        "propellerads.com", "onclicka.com", "onclicksuper.com",
        "exoclick.com", "exosrv.com", "trafficjunky.net", "juicyads.com",
        "hilltopads.net", "a-ads.com", "adnxs.com", "adskeeper.com",
        "mgid.com", "taboola.com", "outbrain.com",
        "histats.com", "histats.net",
        "gurlleviter.cyou"
    };

    /** Provider/player/CDN hosts protected from future filtering mistakes. */
    private static final String[] PROVIDER_ALLOWLIST={
        "vidstuck.cc", "vidstuck.st", "zxcstream.cc", "embedwave.cc", "vidsrc.sh",
        "vidrock.to", "vidnest.fun", "embed.vidrift.net", "api.codespecters.com",
        "embedmaster.link", "vidfast.vc", "vaplayer.ru", "mapple.fun",
        "vidly.pro", "vidcore.org", "www.chillflix.pw",
        "cloudflarestream.com", "videodelivery.net",
        "cloudfront.net", "akamaized.net", "akamaihd.net", "fastly.net",
        "b-cdn.net", "cdn77.org", "googlevideo.com", "r2.dev",
        "challenges.cloudflare.com"
    };

    /** EasyList network rules: supported subset loaded from a cached HTTPS update. */
    private static volatile List<ExternalRule> externalBlocks=Collections.emptyList();
    private static volatile List<ExternalRule> externalExceptions=Collections.emptyList();
    private static final class ExternalRule {
        final java.util.regex.Pattern pattern;
        final String raw;
        final boolean pathSpecific;
        ExternalRule(java.util.regex.Pattern pattern,String raw,boolean pathSpecific){this.pattern=pattern;this.raw=raw;this.pathSpecific=pathSpecific;}
        boolean matches(String url){return pattern.matcher(url).find();}
    }

    private static final Set<String> SESSION_EXACT=new HashSet<>();
    private static final Map<String,Long> LEARNED_EXACT=new HashMap<>();
    private static Observer observer;

    static synchronized void setObserver(Observer value){observer=value;}

    /** Quarantine this exact confirmed host until the process exits. */
    static synchronized void quarantineExact(String host){
        String normalized=normalize(host);
        if(!normalized.isEmpty()&&!providerAllowed(normalized))SESSION_EXACT.add(normalized);
    }

    /** Load/store a temporary exact-host rule with an absolute expiry time. */
    static synchronized void learnExact(String host,long expiry){
        String normalized=normalize(host);
        if(normalized.isEmpty()||providerAllowed(normalized))return;
        if(expiry>System.currentTimeMillis())LEARNED_EXACT.put(normalized,expiry);
        else LEARNED_EXACT.remove(normalized);
    }

    static synchronized boolean blocks(String host){
        String normalized=normalize(host);
        if(normalized.isEmpty()||providerAllowed(normalized))return false;
        pruneExpired();
        String reason=reason(normalized);
        if(reason==null)return false;
        if(observer!=null)observer.onBlocked(normalized,reason);
        return true;
    }

    /** Match the existing host rules plus supported EasyList URL and path rules. */
    static boolean blocksUrl(String address){
        if(address==null||address.length()>8192)return false;
        final java.net.URI uri;
        try{uri=new java.net.URI(address);}catch(Exception ignored){return false;}
        String host=normalize(uri.getHost());
        if(host.isEmpty())return false;
        boolean protectedHost=providerAllowed(host);
        if(!protectedHost&&blocks(host))return true;
        List<ExternalRule> exceptions=externalExceptions;
        for(ExternalRule rule:exceptions)if(rule.matches(address))return false;
        List<ExternalRule> filters=externalBlocks;
        for(ExternalRule rule:filters)if((!protectedHost||rule.pathSpecific)&&rule.matches(address)){
            synchronized(AdBlockRules.class){if(observer!=null)observer.onBlocked(host,"easylist:"+rule.raw);}
            return true;
        }
        return false;
    }

    /** Replace only after a usable list has been parsed; the built-in rules always remain active. */
    static synchronized boolean installExternalRules(String text){
        if(text==null||text.length()>1_500_000)return false;
        ArrayList<ExternalRule> blocks=new ArrayList<>(),exceptions=new ArrayList<>();
        for(String raw:text.split("\\r?\\n")){
            String line=raw.trim();
            if(line.isEmpty()||line.startsWith("!")||line.startsWith("[")||line.indexOf('#')>=0)continue;
            boolean exception=line.startsWith("@@");
            if(exception)line=line.substring(2);
            // Deliberately accept anchored domain and full-URL patterns only.
            // Resource-type and third-party options need request metadata that WebView does not expose.
            if(line.isEmpty()||line.contains("$")||(!line.startsWith("||")&&!line.startsWith("|")))continue;
            if(line.length()>512)continue;
            java.util.regex.Pattern pattern=compileExternal(line);
            if(pattern==null)continue;
            List<ExternalRule> target=exception?exceptions:blocks;
            if(target.size()<(exception?2500:10000))target.add(new ExternalRule(pattern,raw.trim(),line.indexOf('/')>=0));
        }
        if(blocks.size()<25)return false;
        externalBlocks=Collections.unmodifiableList(blocks);
        externalExceptions=Collections.unmodifiableList(exceptions);
        return true;
    }

    private static java.util.regex.Pattern compileExternal(String line){
        try{
            StringBuilder out=new StringBuilder();
            int i=0;
            if(line.startsWith("||")){out.append("^[a-z][a-z0-9+.-]*://(?:[^/?#]*\\.)?");i=2;}
            else if(line.startsWith("|")){out.append("^");i=1;}
            boolean end=line.endsWith("|")&&!line.endsWith("||");
            int limit=end?line.length()-1:line.length();
            for(;i<limit;i++){
                char c=line.charAt(i);
                if(c=='*')out.append(".*");
                else if(c=='^')out.append("(?:[^a-zA-Z0-9_.%-]|$)");
                else if("\\.^$+?()[]{}|".indexOf(c)>=0)out.append('\\').append(c);
                else out.append(c);
            }
            if(end)out.append("$");
            else out.append(".*");
            return java.util.regex.Pattern.compile(out.toString(),java.util.regex.Pattern.CASE_INSENSITIVE);
        }catch(Exception ignored){return null;}
    }

    static synchronized boolean providerAllowed(String host){
        String normalized=normalize(host);
        if(normalized.isEmpty())return false;
        for(String domain:PROVIDER_ALLOWLIST)if(matches(normalized,domain))return true;
        return false;
    }

    static synchronized String blockReason(String host){
        String normalized=normalize(host);
        if(normalized.isEmpty()||providerAllowed(normalized))return null;
        pruneExpired();
        return reason(normalized);
    }

    private static String reason(String normalized){
        if(SESSION_EXACT.contains(normalized))return "session-quarantine";
        Long expiry=LEARNED_EXACT.get(normalized);
        if(expiry!=null&&expiry>System.currentTimeMillis())return "temporary-learned";
        for(String domain:DOMAINS)if(matches(normalized,domain))return "static:"+domain;
        return null;
    }

    private static void pruneExpired(){
        long now=System.currentTimeMillis();
        LEARNED_EXACT.entrySet().removeIf(entry->entry.getValue()==null||entry.getValue()<=now||providerAllowed(entry.getKey()));
    }

    private static boolean matches(String host,String domain){return host.equals(domain)||host.endsWith("."+domain);}

    private static String normalize(String host){
        if(host==null)return "";
        String value=host.trim().toLowerCase(Locale.ROOT);
        while(value.endsWith("."))value=value.substring(0,value.length()-1);
        return value;
    }
}
