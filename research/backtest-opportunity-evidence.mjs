// IEUM INVEST — 박정호 / AI assistance 이음. Research opportunity evidence only.
// Called only after mixed distribution evidence-frame review. No network or trade authorization.
const ref=x=>typeof x==='string'&&!!x.trim();
const bps=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const key=(m,s)=>m+':'+s;
const stamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(x)&&Number.isFinite(Date.parse(x))?Date.parse(x):NaN;
const profiles=new Set(['index','dividend','coveredCall','mortgageReit','equityReit','specialTheme','bond','growth','equity','highRiskIncome']);
const wait=reason=>({status:'WAIT',reason,researchOnly:true,executionAuthorized:false,providerCalls:0,orders:[]});
function adjustedWindow(w,market){
 const sessions=w.calendar.sessions.slice(-252);
 const records=market==='KR'?w.adjustments:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(w.bytes));
 const map=new Map(records.map(r=>[market==='KR'?r.trade_date.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'):r.date,r]));
 return sessions.map(date=>{const r=map.get(date);return {date,close:r.adjustedClose,basis:market==='KR'?r.basis:r.adjustmentBasis,availableAt:r.adjustmentAvailableAt};});
}
export function attachReviewedOpportunity({built,universe,opportunityResearch:r}={}){
 try{
  if(built?.status!=='DISTRIBUTION_PERIOD_READY'||r?.reviewed!==true||r.mode!==built.mode||!ref(r.evidenceRef)||
    r.method!=='252-session-peak-recovery-one-close'||!Array.isArray(r.policies)||!Array.isArray(r.risks)||!Array.isArray(universe))return wait('OPPORTUNITY_CONTEXT');
  const symbols=new Set(universe.map(u=>key(u.market,u.symbol))),policies=new Map(),risks=new Map(),evidence=new Map(),audit=[];
  for(const p of r.policies){
   const k=key(p?.market,p?.symbol);
   if(!p||!symbols.has(k)||policies.has(k)||p.mode!==built.mode||p.researchApproved!==true||!ref(p.evidenceRef)||!ref(p.version)||
     !profiles.has(p.profile)||!['split-only','total-return'].includes(p.adjustmentBasis)||
     !bps(p.eventBps)||!p.eventBps||!bps(p.minPullbackBps)||!p.minPullbackBps||!bps(p.maxPullbackBps)||p.minPullbackBps>p.maxPullbackBps||
     !Number.isFinite(stamp(p.fixedAt))||!Number.isFinite(stamp(p.validUntil))||stamp(p.fixedAt)>=stamp(p.validUntil))return wait('OPPORTUNITY_POLICY');
   policies.set(k,p);
  }
  if(policies.size!==symbols.size)return wait('OPPORTUNITY_POLICY_COVERAGE');
  for(const risk of r.risks){
   if(!risk||!ref(risk.decisionId)||risks.has(risk.decisionId)||risk.mode!==built.mode||risk.reviewed!==true||!ref(risk.evidenceRef)||
       typeof risk.eligible!=='boolean'||!Number.isFinite(stamp(risk.availableAt)))return wait('OPPORTUNITY_RISK');
   risks.set(risk.decisionId,risk);
  }
  for(const u of universe){
   const k=key(u.market,u.symbol),p=policies.get(k);
   for(let i=0;i<u.decisions.length;i++){
    const d=u.decisions[i],w=u.windows[i],risk=risks.get(d.id),at=stamp(d.decidedAt);
    if(!Number.isFinite(at)||stamp(p.fixedAt)>at||stamp(p.validUntil)<=at)return wait('OPPORTUNITY_POLICY_TIME');
    if(!risk||risk.market!==u.market||risk.symbol!==u.symbol||risk.date!==d.date||risk.profile!==p.profile||stamp(risk.availableAt)>at)return wait('OPPORTUNITY_RISK_TIME_OR_IDENTITY');
    risks.delete(d.id);
    const rows=adjustedWindow(w,u.market);
    if(rows.length!==252||rows.at(-1)?.date!==d.date||rows.some(x=>!Number.isFinite(x.close)||x.close<=0||x.basis!==p.adjustmentBasis||!Number.isFinite(stamp(x.availableAt))||stamp(x.availableAt)>at))return wait('OPPORTUNITY_PRICE_VINTAGE');
    const peak=Math.max(...rows.map(x=>x.close)),latest=rows.at(-1).close;
    // Conservative integer bps, derived from the prior 252-session window only.
    const pullbackBps=Math.floor((peak-latest)/peak*10000);
    const recoveryConfirmed=latest>rows.at(-2).close&&latest<peak;
    const id=k+':'+d.date;
    if(evidence.has(id))return wait('OPPORTUNITY_DUPLICATE_SIGNAL');
    // approved is legacy research-only policy gate, not approval for live orders.
    const policy={approved:true,version:p.version,profile:p.profile,eventBps:p.eventBps,minPullbackBps:p.minPullbackBps,maxPullbackBps:p.maxPullbackBps,highRiskEligible:p.highRiskEligible===true};
    const fields={profile:p.profile,riskVerified:risk.eligible,adjustedHistoryVerified:true,pullbackBps,recoveryConfirmed};
    evidence.set(id,{opportunityPolicy:policy,opportunityEvidence:fields});
    audit.push({market:u.market,symbol:u.symbol,decisionId:d.id,date:d.date,decidedAt:d.decidedAt,peak,latest,pullbackBps,recoveryConfirmed,riskEligible:risk.eligible,policyVersion:p.version});
   }
  }
  if(risks.size)return wait('OPPORTUNITY_RISK_COVERAGE');
  const seen=new Set();
  const steps=built.steps.map(s=>({...s,groups:s.groups.map(g=>({...g,allocationInput:{...g.allocationInput,rows:g.allocationInput.rows.map(row=>{
   const date=row.date.slice(0,4)+'-'+row.date.slice(4,6)+'-'+row.date.slice(6),id=key(row.market,row.symbol)+':'+date,extra=evidence.get(id);
   if(!extra||seen.has(id))throw Error('FRAME');
   seen.add(id);return {...row,...extra};
  })}}))}));
  if(seen.size!==evidence.size)return wait('OPPORTUNITY_FRAME_COVERAGE');
  return {...built,steps,opportunityAudit:audit,opportunityResearchOnly:true,executionAuthorized:false,orders:[]};
 }catch{return wait('OPPORTUNITY_INVALID_EVIDENCE');}
}
