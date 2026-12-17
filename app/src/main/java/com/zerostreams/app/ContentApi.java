package com.zerostreams.app;

import org.json.*;
import java.net.*;
import java.io.*;
import java.util.*;

final class ContentApi {
    static final String MANGA="https://api.mangadex.org";
    static final String LIVE="https://streamed.pk";
    static Object json(String address) throws Exception {
        URL url=new URL(address);if(!url.getProtocol().equals("https"))throw new IOException("HTTPS required");
        HttpURLConnection c=(HttpURLConnection)url.openConnection();c.setConnectTimeout(12000);c.setReadTimeout(20000);c.setInstanceFollowRedirects(false);c.setRequestProperty("Accept","application/json");
        try{if(c.getResponseCode()!=200)throw new IOException("Content service HTTP "+c.getResponseCode());try(InputStream in=c.getInputStream()){return new JSONTokener(Catalog.read(in,5_000_000)).nextValue();}}finally{c.disconnect();}
    }
    static String title(JSONObject attributes) {
        JSONObject names=attributes.optJSONObject("title");String title=names==null?"Manga":names.optString("en");
        if(title.isEmpty()){JSONArray alt=attributes.optJSONArray("altTitles");if(alt!=null)for(int i=0;i<alt.length();i++){String english=alt.optJSONObject(i)==null?"":alt.optJSONObject(i).optString("en");if(!english.isEmpty()){title=english;break;}}}
        if(title.isEmpty()&&names!=null){Iterator<String> keys=names.keys();if(keys.hasNext())title=names.optString(keys.next());}return title;
    }
    static List<Catalog.Item> manga(String query,int offset) throws Exception {
        String url=MANGA+"/manga?limit=40&offset="+offset+"&includes%5B%5D=cover_art&contentRating%5B%5D=safe&contentRating%5B%5D=suggestive&order%5BfollowedCount%5D=desc"+(query.isEmpty()?"":"&title="+URLEncoder.encode(query,"UTF-8"));
        JSONArray data=((JSONObject)json(url)).getJSONArray("data");List<Catalog.Item> rows=new ArrayList<>();
        for(int i=0;i<data.length();i++){JSONObject m=data.getJSONObject(i),a=m.getJSONObject("attributes"),description=a.optJSONObject("description");String id=m.getString("id"),poster="";
            JSONArray relationships=m.optJSONArray("relationships");if(relationships!=null)for(int j=0;j<relationships.length();j++){JSONObject rel=relationships.getJSONObject(j);if(rel.optString("type").equals("cover_art")&&rel.optJSONObject("attributes")!=null){String file=rel.getJSONObject("attributes").optString("fileName");if(!file.isEmpty())poster="https://uploads.mangadex.org/covers/"+id+"/"+file+".256.jpg";}}
            JSONObject item=new JSONObject().put("id","manga-"+id).put("mangaId",id).put("title",title(a)).put("type","manga").put("description",description==null?"":description.optString("en")).put("poster",poster).put("year",a.optInt("year"));rows.add(new Catalog.Item(item));
        }return rows;
    }
    static JSONArray chapters(String id,int offset) throws Exception {
        return ((JSONObject)json(MANGA+"/manga/"+id+"/feed?translatedLanguage%5B%5D=en&order%5Bchapter%5D=desc&limit=100&offset="+offset)).getJSONArray("data");
    }
    static List<Catalog.Item> live(String base) throws Exception {
        Object raw=json(base+"/api/matches/all-today");if(!(raw instanceof JSONArray))throw new IOException("Invalid live event response");JSONArray data=(JSONArray)raw;List<Catalog.Item> rows=new ArrayList<>();
        for(int i=0;i<data.length();i++){JSONObject event=data.getJSONObject(i);String poster=event.optString("poster");if(!poster.startsWith("https://"))poster=poster.isEmpty()?"":base+poster;
            JSONObject item=new JSONObject().put("id","live-"+event.getString("id")).put("title",event.optString("title","Live event")).put("type","live").put("description",event.optString("category","Live sports").toUpperCase(Locale.ROOT)).put("poster",poster).put("streams",new JSONArray()).put("liveSources",event.optJSONArray("sources")).put("liveBase",base);rows.add(new Catalog.Item(item));
        }return rows;
    }
    static JSONArray liveStreams(Catalog.Item event) throws Exception {
        JSONArray result=new JSONArray(),sources=event.raw.optJSONArray("liveSources");if(sources==null)return result;String base=event.raw.optString("liveBase",LIVE);
        for(int i=0;i<sources.length();i++){JSONObject source=sources.getJSONObject(i);String type=source.optString("source"),id=source.optString("id");if(!type.matches("[A-Za-z0-9_-]+")||!id.matches("[A-Za-z0-9_-]+"))continue;
            try{Object response=json(base+"/api/stream/"+type+"/"+id);if(!(response instanceof JSONArray))continue;JSONArray streams=(JSONArray)response;
                for(int j=0;j<streams.length();j++){JSONObject stream=streams.getJSONObject(j);String url=stream.optString("embedUrl");if(url.startsWith("https://"))result.put(new JSONObject().put("label",stream.optString("language","Live")+" · "+(stream.optBoolean("hd")?"HD":"SD")+" · "+type+" "+stream.optInt("streamNo",j+1)).put("url",url).put("embed",true));}
            }catch(Exception ignored){}
        }return result;
    }


    static JSONObject tmdb(String path,String key,String extra) throws Exception {
        if(key.isEmpty())throw new IOException("Add your TMDB API key in Settings");
        String url="https://api.themoviedb.org/3"+path+"?api_key="+URLEncoder.encode(key,"UTF-8")+"&language=en-US"+extra;
        return TmdbRequestCache2260.load(url,()->(JSONObject)json(url));
    }
    static List<Catalog.Item> tmdbRows(JSONArray data,String mediaDefault,boolean search) throws JSONException {
        List<Catalog.Item> rows=new ArrayList<>();
        for(int i=0;i<data.length();i++){
            JSONObject raw=data.getJSONObject(i);String media=raw.optString("media_type",mediaDefault);if(!media.equals("movie")&&!media.equals("tv")||raw.optBoolean("adult"))continue;
            long id=raw.optLong("id");if(id<=0)continue;String type=media.equals("tv")?"series":"movie",name=raw.optString(media.equals("tv")?"name":"title");if(name.isEmpty())continue;
            String date=raw.optString(media.equals("tv")?"first_air_date":"release_date"),poster=raw.optString("poster_path"),backdrop=raw.optString("backdrop_path");int year=0;try{if(date.length()>=4)year=Integer.parseInt(date.substring(0,4));}catch(NumberFormatException ignored){}
            JSONObject item=new JSONObject().put("id","tmdb-"+type+"-"+id).put("title",name).put("type",type).put("year",year).put("description",raw.optString("overview")).put("popularity",raw.optDouble("popularity",0)).put("rating",raw.optDouble("vote_average",0))
                .put("poster",poster.matches("/[A-Za-z0-9_.-]+")?"https://image.tmdb.org/t/p/w500"+poster:"")
                .put("backdrop",backdrop.matches("/[A-Za-z0-9_.-]+")?"https://image.tmdb.org/t/p/w1280"+backdrop:"").put("releaseDate",date).put("genreIds",raw.optJSONArray("genre_ids")).put("voteCount",raw.optInt("vote_count",0)).put("originalLanguage",raw.optString("original_language","")).put("originCountry",raw.optJSONArray("origin_country")).put("onlineSearch",search);
            rows.add(new Catalog.Item(item));
        }return rows;
    }
    static JSONObject searchPageData(String query,String key,int page) throws Exception {return tmdb("/search/multi",key,"&query="+URLEncoder.encode(query.trim(),"UTF-8")+"&include_adult=false&page="+page);}
    static JSONObject browsePageData(String key,String section,int page) throws Exception {return tmdb(section.equals("Series")?"/tv/popular":"/movie/popular",key,"&page="+page);}
    static List<Catalog.Item> carouselItems(String key,String mode) throws Exception {
        if(mode.equals("streaming"))return StreamingTopTen.load(key,System.currentTimeMillis());
        if(mode.equals("popular")){
            String hollywood="&include_adult=false&with_original_language=en&with_origin_country=US&sort_by=popularity.desc&page=1";
            List<Catalog.Item> movies=tmdbRows(tmdb("/discover/movie",key,hollywood).getJSONArray("results"),"movie",false);
            List<Catalog.Item> series=tmdbRows(tmdb("/discover/tv",key,hollywood).getJSONArray("results"),"tv",false);
            List<Catalog.Item> picks=new ArrayList<>();
            for(int i=0;i<Math.max(movies.size(),series.size());i++){
                if(i<movies.size()&&hollywoodCarouselItem(movies.get(i)))picks.add(movies.get(i));
                if(i<series.size()&&hollywoodCarouselItem(series.get(i)))picks.add(series.get(i));
            }
            return picks;
        }
        String path,media;
        if(mode.equals("recommended")){path="/movie/top_rated";media="movie";}
        else if(mode.equals("now")){path="/movie/now_playing";media="movie";}
        else if(mode.equals("top")){path="/trending/all/week";media="";}
        else return new ArrayList<>();
        return tmdbRows(tmdb(path,key,"&page=1").getJSONArray("results"),media,false);
    }
    static boolean hollywoodCarouselItem(Catalog.Item item){
        if(item==null||!item.raw.optString("originalLanguage").equals("en"))return false;
        JSONArray countries=item.raw.optJSONArray("originCountry");
        if(countries==null||countries.length()==0)return true; // Discover already filters with_origin_country=US.
        for(int i=0;i<countries.length();i++)if("US".equals(countries.optString(i)))return true;
        return false;
    }
    static String providerSortParam(String type,String sort){
        if(!type.equals("movie")&&!type.equals("tv"))throw new IllegalArgumentException("Invalid media type");
        if("new".equals(sort))return type.equals("tv")?"first_air_date.desc":"primary_release_date.desc";
        if("top".equals(sort))return "vote_average.desc";
        return "popularity.desc";
    }
    static JSONObject providerPageData(String key,String type,int provider,String region,int page) throws Exception {
        return providerPageData(key,type,provider,region,page,"popular",0);
    }
    static JSONObject providerPageData(String key,String type,int provider,String region,int page,String sort,int genre) throws Exception {
        if(provider<=0||!region.matches("[A-Z]{2}")||!type.equals("movie")&&!type.equals("tv"))throw new IOException("Invalid provider");
        if(page<1||page>500||genre<0||genre>999999)throw new IOException("Invalid provider filter");
        return tmdb("/discover/"+type,key,"&include_adult=false&with_watch_providers="+provider+
            "&watch_region="+region+"&with_watch_monetization_types=flatrate&sort_by="+providerSortParam(type,sort)+
            ("top".equals(sort)?"&vote_count.gte=100":"")+(genre>0?"&with_genres="+genre:"")+"&page="+page);
    }
    static List<Catalog.Item> searchMovies(String query,String key,int page) throws Exception {
        return tmdbRows(tmdb("/search/multi",key,"&query="+URLEncoder.encode(query.trim(),"UTF-8")+"&include_adult=false&page="+page).getJSONArray("results"),"",true);
    }
    static List<Catalog.Item> browseMovies(String key,String section,int page) throws Exception {return browseMovies(key,section,page,0);}
    static List<Catalog.Item> browseMovies(String key,String section,int page,int homeRotation) throws Exception {
        if(section.equals("Movies"))return tmdbRows(tmdb("/movie/popular",key,"&page="+page).getJSONArray("results"),"movie",false);
        if(section.equals("Series"))return tmdbRows(tmdb("/tv/popular",key,"&page="+page).getJSONArray("results"),"tv",false);
        LinkedHashMap<String,Catalog.Item> rows=new LinkedHashMap<>();
        String[][] endpoints={{"/trending/all/week","","trending"},{"/trending/all/day","","trendingToday"},{"/movie/popular","movie","popular"},{"/tv/popular","tv","popular"},{"/movie/now_playing","movie","nowPlaying"},{"/movie/top_rated","movie","recommended"},{"/movie/upcoming","movie","upcoming"}};
        Exception failure=null;String today=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(new Date());
        for(int i=0;i<endpoints.length;i++){String[] endpoint=endpoints[i];try{for(Catalog.Item item:tmdbRows(tmdb(endpoint[0],key,"&page="+SmartHomeRecommendations.rotatingPage(System.currentTimeMillis(),i+homeRotation,i<2?3:4)).getJSONArray("results"),endpoint[1],false)){
            if(endpoint[2].equals("upcoming")&&item.raw.optString("releaseDate").compareTo(today)<=0)continue;
            item.raw.put(endpoint[2],true);Catalog.Item existing=rows.get(item.id);
            if(existing!=null)existing.raw.put(endpoint[2],true);else rows.put(item.id,item);
        }}catch(Exception error){failure=error;}}
        // Type 4 = US digital/VOD release, not a theatrical run. Availability by platform
        // is a separate region-specific data point; never claim an individual service here.
        try{
            Calendar calendar=Calendar.getInstance(TimeZone.getTimeZone("UTC"),Locale.ROOT);
            calendar.add(Calendar.DAY_OF_YEAR,-180);
            String from=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(calendar.getTime());
            Calendar original=Calendar.getInstance(TimeZone.getTimeZone("UTC"),Locale.ROOT);
            original.add(Calendar.DAY_OF_YEAR,-550);
            String recentOriginal=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(original.getTime());
            String query="&region=US&with_release_type=4&with_origin_country=US&with_original_language=en"
                +"&release_date.gte="+from+"&release_date.lte="+today
                +"&primary_release_date.gte="+recentOriginal
                +"&sort_by=primary_release_date.desc&vote_count.gte=10&page="
                +SmartHomeRecommendations.rotatingPage(System.currentTimeMillis(),homeRotation,2);
            for(Catalog.Item item:tmdbRows(tmdb("/discover/movie",key,query).getJSONArray("results"),"movie",false)){
                String date=item.raw.optString("releaseDate","");
                if(date.compareTo(from)<0||date.compareTo(today)>0)continue;
                item.raw.put("digitalVOD",true);
                Catalog.Item existing=rows.get(item.id);
                if(existing==null)rows.put(item.id,item);
                else existing.raw.put("digitalVOD",true);
            }
        }catch(Exception error){if(failure==null)failure=error;}
        if(rows.isEmpty()&&failure!=null)throw failure;
        return new ArrayList<>(rows.values());
    }
    static String media(Catalog.Item item){return item.type.equals("series")?"tv":"movie";}
    static List<String> subscriptionBrands(Catalog.Item item,String key,String region) throws Exception {
        if(!item.id.matches("tmdb-(movie|series)-[1-9][0-9]*")||!region.matches("[A-Z]{2}"))
            throw new IOException("Invalid title or region");
        String type=item.type.equals("series")?"tv":"movie";
        String id=item.id.substring(item.id.lastIndexOf('-')+1);
        JSONObject response=tmdb("/"+type+"/"+id+"/watch/providers",key,"");
        JSONObject results=response.optJSONObject("results"),country=results==null?null:results.optJSONObject(region);
        JSONArray subscription=country==null?null:country.optJSONArray("flatrate");
        LinkedHashSet<String> brands=new LinkedHashSet<>();
        for(int i=0;subscription!=null&&i<subscription.length();i++){
            JSONObject row=subscription.optJSONObject(i);if(row==null)continue;
            String brand=StreamingTopTen.brand(row.optString("provider_name"));
            if(!brand.isEmpty())brands.add(brand);
        }
        return new ArrayList<>(brands);
    }
    static JSONObject details(Catalog.Item item,String key) throws Exception {
        if(!item.id.matches("tmdb-(movie|series)-[0-9]+"))throw new IOException("Not a TMDB title");
        return tmdb("/"+media(item)+"/"+item.id.substring(item.id.lastIndexOf('-')+1),key,"&append_to_response=credits,videos,recommendations");
    }
    static List<Catalog.Item> personCredits(int personId,String key) throws Exception {
        if(personId<=0)throw new IOException("Invalid person ID");JSONArray cast=tmdb("/person/"+personId+"/movie_credits",key,"").optJSONArray("cast");if(cast==null)return new ArrayList<>();List<JSONObject> raw=new ArrayList<>();for(int i=0;i<cast.length();i++){JSONObject credit=cast.optJSONObject(i);if(credit!=null&&!credit.optBoolean("adult"))raw.add(credit);}Collections.sort(raw,(a,b)->Double.compare(b.optDouble("popularity",0),a.optDouble("popularity",0)));JSONArray ordered=new JSONArray();HashSet<String> seen=new HashSet<>();for(JSONObject credit:raw){String id=credit.optString("media_type")+":"+credit.optLong("id");if(seen.add(id))ordered.put(credit);if(ordered.length()>=40)break;}return tmdbRows(ordered,"movie",false);
    }
    static JSONArray providers(String key,String type,String region) throws Exception {
        if(!type.equals("movie")&&!type.equals("tv")||!region.matches("[A-Z]{2}"))throw new IOException("Invalid provider filter");
        return tmdb("/watch/providers/"+type,key,"&watch_region="+region).getJSONArray("results");
    }
    static List<Catalog.Item> providerTitles(String key,String type,int provider,String region,int page) throws Exception {
        if(provider<=0||!region.matches("[A-Z]{2}")||!type.equals("movie")&&!type.equals("tv"))throw new IOException("Invalid provider");
        return tmdbRows(tmdb("/discover/"+type,key,"&include_adult=false&with_watch_providers="+provider+"&watch_region="+region+"&with_watch_monetization_types=flatrate&sort_by=popularity.desc&page="+page).getJSONArray("results"),type,false);
    }
    static String image(String path,String size){return path.matches("/[A-Za-z0-9_.-]+")?"https://image.tmdb.org/t/p/"+size+path:"";}
    static JSONArray seasons(String id,String key) throws Exception {
        if(!id.matches("[0-9]+"))throw new IOException("Invalid series ID");
        return tmdb("/tv/"+id,key,"").getJSONArray("seasons");
    }
    static JSONArray seasonEpisodes(String id,int season,String key) throws Exception {
        JSONArray episodes=tmdb("/tv/"+id+"/season/"+season,key,"").getJSONArray("episodes"),result=new JSONArray();
        for(int i=0;i<episodes.length();i++){JSONObject ep=episodes.getJSONObject(i);int number=ep.optInt("episode_number");if(number>0)result.put(new JSONObject().put("id","s"+season+"e"+number).put("season",season).put("episode",number).put("title",ep.optString("name","Episode "+number)));}
        return result;
    }
    static JSONArray genres(String type,String key) throws Exception {return DiscoveryApi.genres((path,q)->tmdb(path,key,q),type);}
    static JSONObject animeData(String key,String type,int page)throws Exception {if(!type.equals("tv")&&!type.equals("movie")||page<1||page>500)throw new IllegalArgumentException("Invalid anime page");return tmdb("/discover/"+type,key,"&include_adult=false&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page="+page);}
    static JSONObject categoryData(String key,String type,int id,int page)throws Exception {if(id>0)return genreData(key,type,id,page);if(!type.equals("tv")&&!type.equals("movie")||page<1||page>500)throw new IllegalArgumentException("Invalid page");return tmdb("/discover/"+type,key,"&include_adult=false&with_original_language="+DiscoveryCollections.language(id)+"&sort_by=popularity.desc&page="+page);}
    static JSONObject genreData(String key,String type,int genre,int page) throws Exception {return DiscoveryApi.genrePage((path,q)->tmdb(path,key,q),type,genre,page);}
    static Catalog.Item randomMovie(String key,Random random,Set<Long> recent) throws Exception {
        String today=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(new Date());
        JSONObject raw=DiscoveryApi.randomMovie((path,q)->tmdb(path,key,q),random,today,recent);return tmdbRows(new JSONArray().put(raw),"movie",false).get(0);
    }
    static JSONObject discoverPage(String key,String type,int page,int genre,int yearMin,int yearMax,double rating,String language,int runtimeMax,String country) throws Exception {
        if(!type.equals("movie")&&!type.equals("tv")||page<1||page>500)throw new IOException("Invalid discovery request");StringBuilder extra=new StringBuilder("&include_adult=false&sort_by=popularity.desc&page=").append(page).append("&vote_count.gte=25");
        if(genre>0)extra.append("&with_genres=").append(genre);if(yearMin>0)extra.append(type.equals("tv")?"&first_air_date.gte=":"&primary_release_date.gte=").append(yearMin).append("-01-01");if(yearMax>0)extra.append(type.equals("tv")?"&first_air_date.lte=":"&primary_release_date.lte=").append(yearMax).append("-12-31");if(rating>0)extra.append("&vote_average.gte=").append(String.format(Locale.ROOT,"%.1f",rating));if(language!=null&&language.matches("[a-z]{2}"))extra.append("&with_original_language=").append(language);if(runtimeMax>0)extra.append("&with_runtime.lte=").append(runtimeMax);if(country!=null&&country.matches("[A-Z]{2}"))extra.append("&with_origin_country=").append(country);return tmdb("/discover/"+type,key,extra.toString());
    }
    static JSONArray searchPeople(String query,String key) throws Exception {JSONArray rows=tmdb("/search/person",key,"&query="+URLEncoder.encode(query.trim(),"UTF-8")+"&include_adult=false&page=1").optJSONArray("results");return rows==null?new JSONArray():rows;}
    static JSONObject personDetails(int personId,String key) throws Exception {if(personId<=0)throw new IOException("Invalid person ID");return tmdb("/person/"+personId,key,"");}
    static JSONObject collection(int collectionId,String key) throws Exception {if(collectionId<=0)throw new IOException("Invalid collection ID");return tmdb("/collection/"+collectionId,key,"");}
    static List<Catalog.Item> airingToday(String key) throws Exception {return tmdbRows(tmdb("/tv/airing_today",key,"&page=1").getJSONArray("results"),"tv",false);}
    static JSONObject moodData(String key,String type,int genre,int runtimeMax,double rating,int page) throws Exception {return discoverPage(key,type,page,genre,0,0,rating,"",runtimeMax,"");}
    static JSONArray movieSources(String tmdb,String type,int season,int episode) throws JSONException {
        JSONArray result=new JSONArray();if(!tmdb.matches("[1-9][0-9]*"))return result;
        for(int i=0;i<PlaybackSources.IDS.length;i++)if(PlaybackSources.IDS[i].equals("rawcast"))result.put(new JSONObject().put("label",PlaybackSources.NAMES[i]).put("provider","rawcast").put("type",type).put("tmdb",tmdb).put("season",season).put("episode",episode));else result.put(new JSONObject().put("label",PlaybackSources.NAMES[i]).put("url",PlaybackSources.url(tmdb,type,season,episode,PlaybackSources.IDS[i])).put("embed",true));
        return result;
    }
}
