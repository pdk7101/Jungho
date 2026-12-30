// IEUM INVEST — 박정호 / AI assistance 이음. Offline research.
const categories=new Set(['principles','instrument','trade','market','study','review','memo','dividend','psychology']);
export function prepareNote(input){
 const wait=reason=>({status:'WAIT',reason,storageAuthorized:false,providerCalls:0});
 if(!input||typeof input!=='object'||!categories.has(input.category)||typeof input.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(input.id))return wait('IDENTITY');
 if(typeof input.title!=='string'||!input.title.trim()||input.title.length>120||typeof input.body!=='string'||!input.body.trim()||input.body.length>20000)return wait('TEXT');
 const date=input.createdAt;
 if(typeof date!=='string'||!Number.isFinite(Date.parse(date))||new Date(date).toISOString()!==date)return wait('DATE');
 const instrumentId=input.instrumentId??null;
 if(instrumentId!==null&&(typeof instrumentId!=='string'||! /^(KR:(KOSPI|KOSDAQ|KRX-ETF):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(instrumentId)))return wait('INSTRUMENT');
 if(['instrument','trade'].includes(input.category)&&!instrumentId)return wait('INSTRUMENT_REQUIRED');
 return {status:'NOTE_DRAFT_READY',storageAuthorized:false,providerCalls:0,note:{id:input.id,category:input.category,title:input.title.trim(),body:input.body,createdAt:date,instrumentId,visibility:'private',origin:'user'}};
}
