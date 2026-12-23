// Read-only adapter for existing official KRX date-group responses. No persistence or orders.
import {validateKRBar} from './kr-history-store-v17.mjs';
const paths=Object.freeze({ETF:'etp/etf_bydd_trd',KOSPI:'sto/stk_bydd_trd',KOSDAQ:'sto/ksq_bydd_trd'});
const normalize=v=>String(v??'').trim().toUpperCase().replace(/^A(?=[0-9A-Z]{6}$)/,'');
const number=v=>{const s=String(v??'').trim().replaceAll(',','');return /^\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;};
export function parseKrxHistoryDate({venue,date,codes,payload}={}){
 if(!Object.hasOwn(paths,venue)||!/^\d{8}$/.test(date)||!Array.isArray(codes)||!codes.length||Array.from(codes).some(c=>typeof c!=='string'||!/^[0-9A-Z]{6}$/.test(c))||new Set(codes).size!==codes.length||!Array.isArray(payload?.OutBlock_1))throw Error('invalid KRX request or schema');
 const wanted=new Set(codes),found=new Map(),invalid=new Set();
 for(const r of payload.OutBlock_1){
  const matches=[...new Set([r?.ISU_SRT_CD,r?.ISU_CD,r?.ISU_SHORT_CD,r?.SRT_CD].map(normalize).filter(c=>wanted.has(c)))];
  if(String(r?.BAS_DD??'').replaceAll('-','')!==date)continue;
  if(matches.length!==1){for(const c of matches)invalid.add(c);continue;}
  const code=matches[0];
  const bar=validateKRBar({code,date,open:number(r.TDD_OPNPRC),high:number(r.TDD_HGPRC),low:number(r.TDD_LWPRC),close:number(r.TDD_CLSPRC),volume:number(r.ACC_TRDVOL)},date);
  if(!bar||(found.has(code)&&JSON.stringify(found.get(code))!==JSON.stringify(bar))){invalid.add(code);continue;}
  found.set(code,bar);
 }
 const bars=codes.filter(c=>found.has(c)&&!invalid.has(c)).map(c=>({...found.get(c),verified:true,market:'KR',currency:'KRW',venue,source:'KRX official daily response',priceBasis:'raw'}));
 return {venue,date,bars,missing:codes.filter(c=>!found.has(c)||invalid.has(c)),invalid:[...invalid],recordsVerified:false,splitConsistent:false,researchOnly:true};
}
export async function fetchKrxHistoryDate({venue,date,codes,key,fetchImpl=fetch}={}){
 if(!Object.hasOwn(paths,venue)||!/^\d{8}$/.test(date)||typeof key!=='string'||!key.trim())throw Error('KRX configuration missing');
 const url='https://data-dbg.krx.co.kr/svc/apis/'+paths[venue]+'?basDd='+date;
 let response;
 try{response=await fetchImpl(url,{headers:{AUTH_KEY:key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw Error('KRX request unavailable');}
 if(!response.ok)throw Error('KRX HTTP '+response.status);
 let payload;try{payload=await response.json();}catch{throw Error('KRX invalid JSON');}
 return parseKrxHistoryDate({venue,date,codes,payload});
}
