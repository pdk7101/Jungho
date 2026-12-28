import {adaptKRX} from './history-krx-adapter.mjs';
export function prepareSupplement({row,symbol,date,source,observedAt,sourceVerified}={}){
 if(sourceVerified!==true||!['KRX-ETF','KOSPI','KOSDAQ'].includes(source)||typeof observedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(observedAt)||!Number.isFinite(Date.parse(observedAt)))return {status:'WAIT'};
 const x=adaptKRX({row,symbol,date});
 if(x.status!=='FIELDS_READY')return {status:'WAIT'};
 const iso=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8);
 if(!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso||observedAt.slice(0,10)<iso)return {status:'WAIT'};
 return {status:'INSERT_READY',sql:'INSERT INTO kr_history_supplement_v17 (symbol,trade_date,close,change_price,change_rate,listed_shares,source,observed_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(symbol,trade_date) DO NOTHING',params:[symbol,date,x.close,x.change,x.rate,x.shares,source,observedAt],executionAuthorized:false,adjustmentVerified:false};
}
