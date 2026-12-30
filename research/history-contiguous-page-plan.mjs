// IEUM INVEST — 박정호 / AI assistance 이음. Advisory only.
export function planContiguousPages({sessions,tasks,calendarReviewed=false}={}){
 const locked={researchOnly:true,dispatchAuthorized:false,executionAuthorized:false,storageAuthorized:false,providerCalls:0};
 const wait=reason=>({...locked,status:'WAIT',reason,pages:[]});
 const valid=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)).toISOString().slice(0,10).replaceAll('-','')===d;
 if(calendarReviewed!==true||!Array.isArray(sessions)||!sessions.length||sessions.length>3000||sessions.some((d,i)=>!valid(d)||(i>0&&d<=sessions[i-1]))||!Array.isArray(tasks)||tasks.length>25200)return wait('INPUT');
 const index=new Map(sessions.map((d,i)=>[d,i])),groups=new Map();
 for(const t of tasks){
 if(t?.market!=='KR'||typeof t.symbol!=='string'||!/^[A-Z0-9]{6}$/.test(t.symbol)||!index.has(t.date))return wait('TASK');
 if(!groups.has(t.symbol))groups.set(t.symbol,new Set());
 const g=groups.get(t.symbol),i=index.get(t.date);if(g.has(i))return wait('DUPLICATE');g.add(i);
 }
 const pages=[];
 for(const [symbol,g] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
 let page=[];
 const flush=()=>{if(page.length)pages.push({symbol,from:page[0],to:page.at(-1),dates:page,estimatedRows:page.length});page=[]};
 let prev=-2;
 for(const i of [...g].sort((a,b)=>a-b)){if(i!==prev+1||page.length===50)flush();page.push(sessions[i]);prev=i}
 flush();
 }
 return {...locked,status:'PAGE_ESTIMATE_READY',pages,estimatedPages:pages.length,totalMissing:tasks.length,providerCostVerified:false};
}
