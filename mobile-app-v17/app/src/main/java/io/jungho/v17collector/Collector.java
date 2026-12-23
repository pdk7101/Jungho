package io.jungho.v17collector;
import android.net.*;
import android.content.Context;
import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
import java.time.LocalDate;
final class Collector {
 static final String TOKEN="https://api.kiwoom.com/oauth2/token",CHART="https://api.kiwoom.com/api/dostk/chart",UPLOAD="https://jungho-kr-collector.pdk7101.workers.dev/collector/kr-candidate";
 static final String PLAN="https://jungho-kr-collector.pdk7101.workers.dev/collector/kr-plan";
 static final String[] SYMBOLS={"329200","0167B0","469070","0131V0","455030","278530"};
 static class Problem extends Exception{final String status;Problem(String s){super(s);status=s;}}
 static Network wifi(Context c)throws Problem{
  ConnectivityManager cm=c.getSystemService(ConnectivityManager.class);Network n=cm.getActiveNetwork();
  NetworkCapabilities cap=n==null?null:cm.getNetworkCapabilities(n);
  if(cap==null||!cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)||cap.hasTransport(NetworkCapabilities.TRANSPORT_VPN)||!cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))throw new Problem("WIFI_WAIT");
  return n;
 }
 private static JSONObject post(Network n,String url,JSONObject body,String bearer,boolean chart)throws Exception {
  if(!url.equals(TOKEN)&&!url.equals(CHART)&&!url.equals(UPLOAD)&&!url.equals(PLAN))throw new Problem("INVALID_ENDPOINT");
  if((body==null)!=url.equals(PLAN))throw new Problem("INVALID_REQUEST");
  HttpURLConnection con=(HttpURLConnection)n.openConnection(new URL(url),java.net.Proxy.NO_PROXY);
  try{
   con.setInstanceFollowRedirects(false);con.setConnectTimeout(20000);con.setReadTimeout(20000);con.setRequestMethod(body==null?"GET":"POST");
   con.setRequestProperty("Content-Type","application/json;charset=UTF-8");
   con.setRequestProperty("User-Agent","Jungho-V17-Kiwoom-Collector/1.1");
   if(bearer!=null)con.setRequestProperty("Authorization","Bearer "+bearer);
   if(chart)con.setRequestProperty("api-id","ka11081");
   if(body!=null){con.setDoOutput(true);byte[] data=body.toString().getBytes(StandardCharsets.UTF_8);con.setFixedLengthStreamingMode(data.length);
    try(OutputStream out=con.getOutputStream()){out.write(data);}}
   int status=con.getResponseCode();if(status!=200)throw new Problem((url.equals(PLAN)?"PLAN_HTTP_":url.equals(UPLOAD)?"UPLOAD_HTTP_":"KIWOOM_HTTP_")+status);
   int limit=(url.equals(UPLOAD)||url.equals(PLAN))?8192:2000000;
   try(InputStream in=con.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
    byte[] buf=new byte[4096];int k;while((k=in.read(buf))!=-1){if(out.size()+k>limit)throw new Problem("RESPONSE_TOO_LARGE");out.write(buf,0,k);}
    return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
   }
  }finally{con.disconnect();}
 }
 private static void check(JSONObject j,String stage)throws Problem{
  Object code=j.opt("return_code");if(!(code instanceof Integer)||((Integer)code)!=0){
   String msg=j.optString("return_msg");Matcher m=Pattern.compile("(?<![0-9])(8050|8001)(?![0-9])").matcher(msg);
   throw new Problem(stage+(m.find()?"_"+m.group(1):"_REJECTED"));
  }
 }
 private static long value(JSONObject b,String k,boolean zero)throws Exception{
  Object raw=b.opt(k);if(!(raw instanceof String)||!((String)raw).matches(zero?"[0-9]+":"[+-]?[0-9]+"))throw new Problem("INVALID_NUMBER");
  long v=Long.parseLong((String)raw);if(v==Long.MIN_VALUE)throw new Problem("INVALID_NUMBER");v=Math.abs(v);
  if(v>9007199254740991L||(!zero&&v==0))throw new Problem("INVALID_NUMBER");return v;
 }
 // Only the collector key is sent to the planner; Kiwoom secrets stay on-device.
 static String nextDate(Context c,JSONObject keys)throws Exception{
  JSONObject p=post(wifi(c),PLAN,null,keys.getString("collector"),false);
  LocalDate today=LocalDate.now(TradeDates.KST);
  if(p.length()!=8||!Boolean.TRUE.equals(p.opt("ok"))||!"v17-collector-plan-1".equals(p.opt("schema"))||!today.format(TradeDates.FORMAT).equals(p.opt("serverDate"))||!Boolean.FALSE.equals(p.opt("verified"))||!Boolean.FALSE.equals(p.opt("signalEligible")))throw new Problem("INVALID_PLAN");
  Object status=p.opt("status"),target=p.opt("target"),kind=p.opt("kind");
  if("wait".equals(status)||"blocked".equals(status)){
   if(target!=JSONObject.NULL||kind!=JSONObject.NULL)throw new Problem("INVALID_PLAN");
   if("blocked".equals(status))throw new Problem("PLAN_REVIEW_REQUIRED");
   return null;
  }
  if(!"ready".equals(status)||!(target instanceof String)||!(kind instanceof String)||!TradeDates.validPlan((String)target,(String)kind,today))throw new Problem("INVALID_PLAN");
  return (String)target;
 }
 static void run(Context c,JSONObject keys,String day)throws Exception{
  Network n=wifi(c);
  JSONObject t=post(n,TOKEN,new JSONObject().put("grant_type","client_credentials").put("appkey",keys.getString("app")).put("secretkey",keys.getString("secret")),null,false);
  check(t,"TOKEN");Object tok=t.opt("token");if(!(tok instanceof String)||((String)tok).isEmpty()||((String)tok).matches(".*\\s.*"))throw new Problem("INVALID_TOKEN");
  JSONArray bars=new JSONArray();
  for(String symbol:SYMBOLS){
   if(Thread.currentThread().isInterrupted())throw new Problem("CANCELLED");
   if(!wifi(c).equals(n))throw new Problem("WIFI_CHANGED");
   if(bars.length()>0)Thread.sleep(1000);
   JSONObject r=post(n,CHART,new JSONObject().put("stk_cd",symbol).put("base_dt",day).put("upd_stkpc_tp","0"),(String)tok,true);
   check(r,"CHART");JSONArray rows=r.optJSONArray("result_list");if(!symbol.equals(r.optString("stk_cd"))||rows==null||rows.length()>1000)throw new Problem("INVALID_CHART");
   JSONObject found=null;for(int i=0;i<rows.length();i++){JSONObject b=rows.optJSONObject(i);if(b!=null&&day.equals(b.optString("dt"))){if(found!=null)throw new Problem("DUPLICATE_DATE");found=b;}}
   if(found==null)throw new Problem("DATE_MISSING");
   long o=value(found,"open_pric",false),h=value(found,"high_pric",false),l=value(found,"low_pric",false),cl=value(found,"cur_prc",false),v=value(found,"trde_qty",true);
   if(h<Math.max(o,cl)||l>Math.min(o,cl)||h<l)throw new Problem("INVALID_OHLC");
   bars.put(new JSONObject().put("symbol",symbol).put("date",day).put("open",o).put("high",h).put("low",l).put("close",cl).put("volume",v));
  }
  if(!wifi(c).equals(n))throw new Problem("WIFI_CHANGED");
  JSONObject result=post(n,UPLOAD,new JSONObject().put("schema","v17-kiwoom-mobile-candidate-1").put("date",day).put("bars",bars),keys.getString("collector"),false);
  if(!Boolean.TRUE.equals(result.opt("ok"))||!"candidate".equals(result.optString("mode"))||!day.equals(result.optString("date"))||!Integer.valueOf(6).equals(result.opt("received"))||!Boolean.TRUE.equals(result.opt("stored"))||!Boolean.FALSE.equals(result.opt("verified"))||!Boolean.FALSE.equals(result.opt("signalEligible")))throw new Problem("INVALID_STORAGE_RECEIPT");
 }
}
