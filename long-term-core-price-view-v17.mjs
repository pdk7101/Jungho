// Existing authenticated US daily cache only; display-only price research.
export const CORE_US=Object.freeze(['SCHD','AGNC','JEPQ','SPYM']);
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const dateOK=d=>typeof d==='string'&&/^\d{8}$/.test(d);
const pct=(a,b)=>(a/b-1)*100;
export function corePriceRows({daily,expected,audit}={}){
 return CORE_US.map(symbol=>{
  const q=daily?.bySymbol?.[symbol];
  const empty=(status,date=null)=>({symbol,status,date,return20:null,drawdown20:null,maGap20:null});
  if(!dateOK(expected)||daily?.schema!=='us-private-daily-v17'||daily.cachedOnly!==true||daily.expectedDate!==expected||q?.symbol!==symbol)return empty('unavailable');
  if(dateOK(q.date)&&q.date<expected)return empty('stale',q.date);
  if(q.date!==expected||q.expectedDate!==expected||q.currency!=='USD'||q.status!=='ready'||q.barCount!==40||!Array.isArray(q.bars)||q.bars.length!==40||typeof audit!=='function')return empty('unavailable');
  let confirmed;try{confirmed=audit(q,symbol);}catch{return empty('unverified',q.date);}
  if(confirmed?.ok!==true)return empty('unverified',q.date);
  const closes=q.bars.map(b=>b?.close);
  if(closes.some(c=>!positive(c))||closes.at(-1)!==q.close)return empty('unverified',q.date);
  const recent=closes.slice(-20),last=recent.at(-1),ma=recent.reduce((s,c)=>s+c,0)/20;
  const values=[pct(last,closes.at(-21)),pct(last,Math.max(...recent)),pct(last,ma)];
  if(!values.every(Number.isFinite))return empty('unverified',q.date);
  return {symbol,status:'ready',date:q.date,return20:values[0],drawdown20:values[1],maGap20:values[2]};
 });
}
export function paintCorePriceView(doc,host,rows){
 const section=doc.createElement('section');section.id='v17-core-price-view';section.setAttribute('aria-label','장기 적립 4종목 가격 흐름');
 const add=(parent,tag,content,cls)=>{const e=doc.createElement(tag);e.textContent=content;if(cls)e.className=cls;parent.append(e);return e;};
 const title=add(section,'h3','장기 적립 4종목 · 최근 가격 흐름');title.style.margin='12px 0 6px';
 const count=rows.filter(r=>r.status==='ready').length;
 add(section,'p','최신 확정 일봉 '+count+'/4 확인 · 달러 기준 가격 변화율 (분배금·환율 제외)','sub');
 const grid=add(section,'div','');grid.style.cssText='display:grid;grid-template-columns:minmax(66px,1fr) repeat(3,minmax(0,1fr));gap:5px 7px;align-items:baseline;font-variant-numeric:tabular-nums;';
 grid.setAttribute('role','table');grid.setAttribute('aria-label','20거래일 가격 변화 비교');
 const header=add(grid,'div','');header.setAttribute('role','row');header.style.display='contents';
 for(const s of ['종목/기준일','20일 변화','고점 대비','20일선 대비']){const e=add(header,'span',s,'sub');e.setAttribute('role','columnheader');e.style.textAlign=s==='종목/기준일'?'left':'right';}
 const format=n=>Number.isFinite(n)?(n>0?'+':'')+(Math.abs(n)<0.005?0:n).toFixed(2)+'%':'—';
 for(const r of rows){
  const row=add(grid,'div','');row.setAttribute('role','row');row.style.display='contents';
  const name=add(row,'div',r.symbol);name.setAttribute('role','rowheader');
  const date=r.date?r.date.slice(4,6)+'/'+r.date.slice(6):'';
  add(name,'div',r.status==='ready'?date:r.status==='stale'?'지연 '+date:r.status==='unverified'?'검증 대기':'자료 대기','sub');
  for(const n of [r.return20,r.drawdown20,r.maGap20]){
   const cell=add(row,'span',format(n),'sub');cell.setAttribute('role','cell');cell.style.textAlign='right';cell.style.whiteSpace='nowrap';
  }
 }
 add(section,'p','20일 변화: 20거래일 전 종가 대비 · 고점 대비: 최근 20개 종가 최고값 대비 · 20일선 대비: 최근 20개 종가 평균 대비. 실제 투자수익률 및 매수 신호 아님.','sub');
 const old=host.querySelector?.('#v17-core-price-view');if(old)old.replaceWith(section);else host.append(section);
 return section;
}
