package io.jungho.v17collector;
import android.app.Activity;
import android.os.*;
import android.content.*;
import android.graphics.Typeface;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import androidx.work.*;
import java.time.LocalDate;
import java.util.concurrent.TimeUnit;

public class MainActivity extends Activity {
 private EditText app,secret,collector,date;
 private TextView status,configured;
 private Switch auto;
 private final Handler refresh=new Handler(Looper.getMainLooper());
 private final Runnable update=new Runnable(){public void run(){showStatus();refresh.postDelayed(this,1500);}};
 private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density);}
 private android.content.SharedPreferences state(){return getSharedPreferences(CollectionWorker.PREF,0);}
 private void info(LinearLayout box,String s){TextView v=new TextView(this);v.setText(s);v.setTextSize(15);v.setPadding(0,dp(5),0,dp(8));box.addView(v);}
 private EditText field(LinearLayout box,String label,boolean secretField){
  info(box,label);EditText v=new EditText(this);v.setSingleLine(true);v.setTextSize(17);
  v.setInputType(secretField?InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS:InputType.TYPE_CLASS_NUMBER);
  v.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
  v.setSaveEnabled(false);box.addView(v,new LinearLayout.LayoutParams(-1,-2));return v;
 }
 private void button(LinearLayout b,String label,Runnable r){Button v=new Button(this);v.setText(label);v.setAllCaps(false);v.setOnClickListener(x->r.run());b.addView(v,new LinearLayout.LayoutParams(-1,-2));}
 private void showStatus(){if(status==null)return;status.setText(state().getString("status","대기 중"));configured.setText(Vault.exists(this)?"암호화 인증키 보관됨":"인증키 설정 필요");}
 private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 private void pauseAuto(){
  state().edit().putBoolean("auto_enabled",false).apply();
  WorkManager.getInstance(this).cancelUniqueWork(CollectionWorker.AUTO);
 }
 @Override public void onCreate(Bundle b){
  super.onCreate(b);getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE,WindowManager.LayoutParams.FLAG_SECURE);
  ScrollView sc=new ScrollView(this);sc.setFitsSystemWindows(true);LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(22),dp(28),dp(22),dp(24));sc.addView(box);setContentView(sc);
  ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.ieum_invest_icon);logo.setContentDescription("IEUM INVEST");box.addView(logo,new LinearLayout.LayoutParams(dp(80),dp(80)));
  TextView title=new TextView(this);title.setText("IEUM INVEST 주가 수집기");title.setTextSize(27);title.setTypeface(null,Typeface.BOLD);box.addView(title);
  info(box,"수집·전송 전용 · 주문 없음 · D1 검증 대기 저장");
  configured=new TextView(this);configured.setTextSize(17);box.addView(configured);
  status=new TextView(this);status.setTextSize(18);status.setPadding(0,dp(14),0,dp(18));status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);box.addView(status);
  app=field(box,"키움 APP KEY",true);secret=field(box,"키움 APP SECRET",true);collector=field(box,"Cloudflare 컬렉터 키",true);
  button(box,"인증키 암호화 저장",()->{
   try{Vault.save(this,app.getText().toString(),secret.getText().toString(),collector.getText().toString());app.setText("");secret.setText("");collector.setText("");CollectionWorker.status(this,"인증키 저장 완료");showStatus();toast("인증키 3개 저장 완료");}
   catch(Exception e){toast("저장 실패 — 인증키 형식을 확인하세요");}
  });
  date=field(box,"수동 조회일 (YYYYMMDD)",false);date.setText(TradeDates.candidate(java.time.ZonedDateTime.now(TradeDates.KST)));
  button(box,"선택 거래일 수동 수집",()->{
   if(!Vault.exists(this)){toast("인증키를 먼저 저장하세요");return;}
   String d=date.getText().toString();if(!TradeDates.validCandidate(d,java.time.ZonedDateTime.now(TradeDates.KST))){toast("이전 평일 또는 오후 6시 이후 당일 평일만 허용합니다");return;}
   Constraints constraints=new Constraints.Builder().setRequiredNetworkType(NetworkType.UNMETERED).build();
   OneTimeWorkRequest req=new OneTimeWorkRequest.Builder(CollectionWorker.class).setConstraints(constraints).setInputData(new Data.Builder().putString("date",d).build()).build();
   CollectionWorker.status(this,"수동 요청 대기 · "+d);
   WorkManager.getInstance(this).enqueueUniqueWork(CollectionWorker.MANUAL,ExistingWorkPolicy.KEEP,req);showStatus();
  });
  info(box,"자동 수집은 오후 6시 이후 당일 평일, 그 전에는 직전 평일을 Wi-Fi에서 조회합니다. 휴장일 및 확정 여부는 서버 검증이 필요합니다.");
  auto=new Switch(this);auto.setText("자동 수집 사용");auto.setChecked(state().getBoolean("auto_enabled",false));box.addView(auto);
  auto.setOnCheckedChangeListener((v,on)->{
   if(on&&!Vault.exists(this)){v.setChecked(false);toast("인증키를 먼저 저장하세요");return;}
   if(!on){pauseAuto();return;}
   state().edit().putBoolean("auto_enabled",true).apply();
   Constraints constraints=new Constraints.Builder().setRequiredNetworkType(NetworkType.UNMETERED).build();
   PeriodicWorkRequest req=new PeriodicWorkRequest.Builder(CollectionWorker.class,1,TimeUnit.HOURS).setConstraints(constraints).setInputData(new Data.Builder().putBoolean("auto",true).build()).build();
   WorkManager.getInstance(this).enqueueUniquePeriodicWork(CollectionWorker.AUTO,ExistingPeriodicWorkPolicy.KEEP,req);
   CollectionWorker.status(this,"자동 수집 예약 · Wi-Fi 대기");showStatus();
  });
  button(box,"저장 인증키 삭제",()->new android.app.AlertDialog.Builder(this).setTitle("인증키를 삭제할까요?").setMessage("향후 자동 작업을 중지합니다. 이미 진행 중인 전송은 완료될 수 있습니다. 서버 데이터는 삭제되지 않습니다.").setNegativeButton("취소",null).setPositiveButton("삭제",(d,w)->{
   auto.setChecked(false);pauseAuto();WorkManager.getInstance(this).cancelUniqueWork(CollectionWorker.MANUAL);
   try{Vault.clear(this);app.setText("");secret.setText("");collector.setText("");CollectionWorker.status(this,"인증키 삭제됨");showStatus();}catch(Exception e){toast("삭제 실패");}
  }).show());
  showStatus();
 }
 @Override protected void onResume(){super.onResume();refresh.post(update);}
 @Override protected void onPause(){refresh.removeCallbacks(update);super.onPause();}
}
