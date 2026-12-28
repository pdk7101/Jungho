import {guardedStorage} from './history-storage-guard.mjs';
import {d1Reservation} from './history-d1-reservation.mjs';
export async function guardedD1Storage({db,rows,quota,now,windowId,authorized}={}){
 if(!Array.isArray(rows)||!rows.every(r=>Array.isArray(r)&&r.length===8&&/^[0-9A-Z]{6}$/.test(r[0])&&/^\d{8}$/.test(r[1])&&Number.isFinite(r[2])&&r[2]>0&&Number.isFinite(r[3])&&Number.isFinite(r[4])&&Number.isSafeInteger(r[5])&&r[5]>0&&['KRX-ETF','KOSPI','KOSDAQ'].includes(r[6])&&typeof r[7]==='string'&&Number.isFinite(Date.parse(r[7]))))return {status:'WAIT',researchOnly:true};
 return guardedStorage({rows,quota,now,windowId,authorized,reserve:d1Reservation(db),write:async row=>{
 const result=await db.prepare('INSERT INTO kr_history_supplement_v17(symbol,trade_date,close,change_price,change_rate,listed_shares,source,observed_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM kr_daily_history_v17 WHERE symbol=? AND trade_date=? AND close<>?) ON CONFLICT(symbol,trade_date) DO NOTHING').bind(...row,row[0],row[1],row[2]).run();
 return result?.success===true&&result.meta?.changes===1;
 }});
}
