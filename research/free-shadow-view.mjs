// Owner: 박정호. AI assistant: 이음.
// Render only supplied results; no network, storage, orders or automatic activation.
export function paintFreeShadow(doc,host,result){
 if(!host)return;
 const p=doc.createElement('p');
 p.textContent='무료 투자 판단 시험 · 실제 주문 아님';
 const nodes=[p];
 if(result?.status!=='evaluated'||!Array.isArray(result.rows)){
  const note=doc.createElement('p');note.textContent='판단 자료 또는 이용 권한 확인 대기';nodes.push(note);
 }else{
  for(const row of result.rows){
   const line=doc.createElement('p');
   const labels={buy:'매수 참고',wait:'보류',stop:'중지',sell:'매도 검토'};
   const label=row.evaluated===true&&row.evidenceState==='verified'&&Object.hasOwn(labels,row.type)?labels[row.type]:'판단 자료 확인 대기';
   line.textContent=String(row.symbol??row.id??'종목')+' · '+label+' · '+String(row.date??'기준일 미확인');
   const colors={buy:'#2563EB',wait:'#16A34A',stop:'#E53935'};
   if(row.evaluated===true&&row.evidenceState==='verified'&&Object.hasOwn(colors,row.type)&&line.style)line.style.color=colors[row.type];
   nodes.push(line);
   if(typeof row.reason==='string'&&row.reason.trim()){
    const reason=doc.createElement('p');reason.textContent='판단 근거: '+row.reason;nodes.push(reason);
   }
  }
 }
 host.replaceChildren(...nodes);
}
