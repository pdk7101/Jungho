package io.jungho.v17collector;
import android.content.*;
import androidx.annotation.NonNull;
import androidx.work.*;
import java.time.LocalDate;
import org.json.JSONObject;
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
   LocalDate today=LocalDate.now(TradeDates.KST);
   String date=automatic?null:getInputData().getString("date");
   if(!automatic&&(date==null||!TradeDates.valid(date,today))){status(c,"INVALID_DATE");return Result.failure();}
   if(!Vault.exists(c)){status(c,"KEYS_REQUIRED");return Result.failure();}
   try{
    Collector.wifi(c);
    JSONObject keys=Vault.read(c);
    Collector.SymbolPlan plan=null;
    if(automatic){
     // Server storage is authoritative; never skip based on stale local done flags.
     plan=Collector.nextPlan(c,keys);
     if(plan==null){status(c,"자동 대기 · 수집 대상 없음");return Result.success();}
     date=plan.date;
     if(isStopped()||!prefs.getBoolean("auto_enabled",false))return Result.success();
    }
    status(c,"수집 중 · "+date);
    int count=Collector.run(c,keys,date,plan);
    prefs.edit().putString("last_saved",date).putString("status","저장 성공 · "+date+" · "+count+"종목 (검증 대기)").apply();
    return Result.success();
   }catch(Collector.Problem e){status(c,(date==null?"자동 계획":date)+" · "+e.status);return automatic?Result.success():Result.failure();}
   catch(Exception e){status(c,(date==null?"자동 계획":date)+" · NETWORK_OR_LOCAL_ERROR");return automatic?Result.success():Result.failure();}
  }
 }
}
