// Preview-only renderer; caller must explicitly enable research preview.
export function paintResearchAlerts(doc,result,{preview=false}={}){
 if(!doc?.getElementById)return {rendered:false};
 const host=doc.getElementById('v17-close-readiness');
 if(!host)return {rendered:false};
 const old=host.querySelector('[data-research-collection-alerts]');
 if(old)old.remove();
 if(preview!==true)return {rendered:false};
 if(result?.mode!=='RESEARCH_ONLY'||result.productionEnabled!==false||!Array.isArray(result.alerts))return {rendered:false};
 const ranks={INFO:1,WARNING:2,CRITICAL:3};
 const alerts=result.alerts.filter(a=>a&&Object.hasOwn(ranks,a.severity)&&typeof a.message==='string'&&typeof a.action==='string').sort((a,b)=>ranks[b.severity]-ranks[a.severity]);
 if(!alerts.length)return {rendered:false};
 const section=doc.createElement('section');
 section.dataset.researchCollectionAlerts='true';
 section.setAttribute('aria-label','연구용 자료 수집 안내');
 const label=doc.createElement('p');label.textContent='연구용 검증 화면 · 실제 운영 알림 아님';section.append(label);
 for(const a of alerts){
 const p=doc.createElement('p');p.dataset.state=a.severity==='INFO'?'ready':'waiting';
 p.textContent=({INFO:'안내',WARNING:'주의',CRITICAL:'경고'})[a.severity]+' · '+a.message+' · '+a.action;
 section.append(p);
 }
 host.append(section);
 return {rendered:true,count:alerts.length,delivery:false};
}
