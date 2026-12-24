package io.jungho.v17collector;
import android.content.*;
import androidx.annotation.NonNull;
import androidx.work.*;
import java.time.LocalDate;
public class CollectionWorker extends Worker {
 static final String PREF="v17_status",MANUAL="v17-manual",AUTO="v17-periodic";
 private static final Object LOCK=new Object();
 public CollectionWorker(@NonNull Context context,@NonNull WorkerParameters params){super(context,params);}
 static void status(Context c,String s){c.getSharedPreferences(PREF,0).edit().putString("status",s).apply();}
 @NonNull @Override public Result doWork(){
  Context c=getApplicationContext();var prefs=c.getSharedPreferences(PREF,0);
  boolean automatic=getInputData().getBoolean("auto",false);
  synchronized(LOCK){
   if(isStopped()||(automatic&&!prefs.getBoolean("auto_enabled",false)))return Result.success();
   java.time.ZonedDateTime now=java.time.ZonedDateTime.now(TradeDates.KST);
   String date=automatic?TradeDates.candidate(now):getInputData().getString("date");
   if(date==null||!TradeDates.validCandidate(date,now)){status(c,"INVALID_DATE");return Result.failure();}
   if(automatic&&prefs.getBoolean("done_"+date,false))return Result.success();
   if(!Vault.exists(c)){status(c,"KEYS_REQUIRED");return Result.failure();}
   try{
    Collector.wifi(c);
    status(c,"수집 중 · "+date);
    Collector.run(c,Vault.read(c),date);
    prefs.edit().putBoolean("done_"+date,true).putString("last_saved",date).putString("status","저장 성공 · "+date+" · 6종목 (검증 대기)").apply();
    return Result.success();
   }catch(Collector.Problem e){status(c,date+" · "+e.status);return automatic?Result.success():Result.failure();}
   catch(Exception e){status(c,date+" · NETWORK_OR_LOCAL_ERROR");return automatic?Result.success():Result.failure();}
  }
 }
}
