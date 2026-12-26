import assert from 'node:assert/strict';
import {instrument} from '../instrument-registry.mjs';
import {listingAwareHistory as check} from '../research/listing-aware-history.mjs';
// Synthetic weekdays only; these fixtures are never actual exchange evidence.
const sessions=[];
for(let d=new Date('2025-01-01T00:00:00Z');sessions.length<300;d.setUTCDate(d.getUTCDate()+1))
 if(d.getUTCDay()%6)sessions.push(d.toISOString().slice(0,10).replaceAll('-',''));
const expected=sessions.at(-1),recent=sessions.slice(-252);
const mk=(market,venue,symbol)=>{
 const i=instrument({market,venue,symbol,name:'Synthetic fixture'});
 return {instrument:i,expected,calendar:{market,venue,kind:'historical-actual',verified:true,source:'synthetic fixture',sessions},
 listing:{instrumentId:i.id,date:sessions[0],verified:true,source:'synthetic fixture'},
 inventory:{instrumentId:i.id,dates:recent,verified:true,source:'synthetic fixture'}};
};
const base=mk('US','US','TEST'),kr=mk('KR','KRX-ETF','000001');
let n=0;
const test=(input,status,reason,extra={})=>{
 const before=JSON.stringify(input),r=check(input);
 assert.equal(r.status,status);assert.equal(r.reason,reason);
 assert.deepEqual(r.orders,[]);assert.deepEqual(r.deletions,[]);assert.equal(r.analysisReady,false);
 for(const [k,v] of Object.entries(extra))assert.deepEqual(r[k],v,k);
 assert.equal(JSON.stringify(input),before);n++;return r;
};
test(base,'INVENTORY_READY','DATES_ONLY',{eligible:252,count:252,missing:[]});
test(kr,'INVENTORY_READY','DATES_ONLY',{eligible:252});
const inv=dates=>({...base,inventory:{...base.inventory,dates}});
test(inv(recent.slice(-40)),'WAIT','MISSING_SESSIONS',{missing:recent.slice(0,-40),count:40});
test(inv([]),'WAIT','MISSING_SESSIONS',{missing:recent,count:0});
test(inv(sessions),'INVENTORY_READY','DATES_ONLY',{olderCount:48,count:252});
const short=(dates,date=recent.at(-40))=>({...inv(dates),listing:{...base.listing,date}});
test(short(recent.slice(-40)),'WAIT','LISTING_HISTORY_SHORT',{eligible:40,count:40,prelistingExcluded:212,missing:[]});
test(short(recent.slice(-39)),'WAIT','LISTING_HISTORY_SHORT',{eligible:40,missing:[recent.at(-40)]});
test(short([],expected),'WAIT','LISTING_HISTORY_SHORT',{eligible:1,count:0,missing:[expected]});
test(short(recent),'UNAVAILABLE','PRELISTING_DATE',{missing:null});
test(short([],'20250230'),'UNAVAILABLE','LISTING_EVIDENCE');
test(short([],'20990101'),'UNAVAILABLE','LISTING_EVIDENCE');
test(short([],'20250104'),'UNAVAILABLE','LISTING_OFF_CALENDAR');
test(inv([...recent,'20250104']),'UNAVAILABLE','OFF_CALENDAR_DATE');
test(inv([...recent,'20990101']),'UNAVAILABLE','INVALID_OR_DUPLICATE_DATES');
test(inv([...recent,recent[0]]),'UNAVAILABLE','INVALID_OR_DUPLICATE_DATES');
test(inv(['20250230']),'UNAVAILABLE','INVALID_OR_DUPLICATE_DATES');
test(inv(Array(3)),'UNAVAILABLE','INVALID_OR_DUPLICATE_DATES');
test({...base,calendar:{...base.calendar,sessions:sessions.slice(-251)}},'UNAVAILABLE','CALENDAR');
test({...base,calendar:{...base.calendar,sessions:[...sessions].reverse()}},'UNAVAILABLE','CALENDAR');
test({...base,calendar:{...base.calendar,sessions:[...sessions,expected]}},'UNAVAILABLE','CALENDAR');
test({...base,calendar:{...base.calendar,sessions:Array(300)}},'UNAVAILABLE','CALENDAR');
test({...base,calendar:{...base.calendar,verified:false}},'UNAVAILABLE','CALENDAR_EVIDENCE');
test({...base,calendar:{...base.calendar,kind:'planned'}},'UNAVAILABLE','CALENDAR_EVIDENCE');
test({...base,calendar:{...base.calendar,market:'KR'}},'UNAVAILABLE','CALENDAR_EVIDENCE');
test({...kr,calendar:{...kr.calendar,venue:'KOSPI'}},'UNAVAILABLE','CALENDAR_EVIDENCE');
test({...base,listing:null},'UNAVAILABLE','LISTING_EVIDENCE',{missing:null});
test({...base,listing:{...base.listing,instrumentId:kr.instrument.id}},'UNAVAILABLE','LISTING_EVIDENCE');
test({...base,listing:{...base.listing,source:' '}},'UNAVAILABLE','LISTING_EVIDENCE');
test({...base,inventory:{...base.inventory,verified:false}},'UNAVAILABLE','INVENTORY_EVIDENCE');
test({...base,inventory:{...base.inventory,instrumentId:kr.instrument.id}},'UNAVAILABLE','INVENTORY_EVIDENCE');
test({...base,instrument:{...base.instrument,id:kr.instrument.id}},'UNAVAILABLE','IDENTITY_OR_DATE');
test({...base,expected:'20250230'},'UNAVAILABLE','IDENTITY_OR_DATE');
test({...base,instrument:null},'UNAVAILABLE','IDENTITY');
test(null,'UNAVAILABLE','INPUT');
console.log('PASS '+n+' synthetic listing-aware inventory cases; no execution or signal authorization');
