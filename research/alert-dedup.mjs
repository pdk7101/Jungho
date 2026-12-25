// Pure alert transition planner. No delivery or persistent storage.
export function alertDedup(input={}){
 const fail=()=>({status:'WAIT',visible:[],notify:[],nextState:null,delivery:false,execute:false});
 const rank={INFO:1,WARNING:2,CRITICAL:3};
 const valid=a=>a&&typeof a.code==='string'&&/^[A-Z0-9_]{1,100}$/.test(a.code)&&Object.hasOwn(rank,a.severity)&&typeof a.message==='string'&&typeof a.action==='string';
 const now=input?.now,alerts=input?.alerts,previous=input?.previous;
 if(!Number.isSafeInteger(now)||now<0||!Array.isArray(alerts)||!alerts.every(valid)||new Set(alerts.map(a=>a.code)).size!==alerts.length||!Array.isArray(previous)||!previous.every(a=>valid(a)&&Number.isSafeInteger(a.lastNotified)&&a.lastNotified>=0&&a.lastNotified<=now)||new Set(previous.map(a=>a.code)).size!==previous.length)return fail();
 const old=new Map(previous.map(a=>[a.code,a])),notify=[],nextState=[];
 for(const a of alerts){
 const p=old.get(a.code);
 const changed=!p||rank[a.severity]>rank[p.severity]||a.message!==p.message||a.action!==p.action;
 const due=a.severity==='CRITICAL'&&p&&now-p.lastNotified>=24*60*60*1000;
 const shouldNotify=rank[a.severity]>=2&&(changed||due);
 const item={code:a.code,severity:a.severity,message:a.message,action:a.action};
 if(shouldNotify)notify.push(item);
 nextState.push({...item,lastNotified:shouldNotify?now:p?.lastNotified??now});
 }
 const visible=nextState.map(({lastNotified,...a})=>a).sort((a,b)=>rank[b.severity]-rank[a.severity]||a.code.localeCompare(b.code));
 return {status:'REVIEW',visible,notify,nextState,delivery:false,execute:false};
}
