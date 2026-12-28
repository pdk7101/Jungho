import {storageBudget} from './history-storage-budget.mjs';
export async function guardedStorage({rows,quota,now,windowId,authorized,reserve,write}={}){
 const result={status:'WAIT',reserved:0,attempted:0,confirmed:0,researchOnly:true};
 if(authorized!==true||!Array.isArray(rows)||typeof windowId!=='string'||!windowId||quota?.windowId!==windowId||typeof reserve!=='function'||typeof write!=='function')return result;
 const budget=storageBudget({requested:rows.length,quota,now});
 if(budget.status!=='BUDGET_READY')return result;
 const n=budget.allowed;
 try{if(await reserve(windowId,n)!==true)return result;}catch{return result;}
 result.reserved=n;
 for(const row of rows.slice(0,n)){
  result.attempted++;
  try{if(await write(row)!==true)return {...result,status:'PARTIAL_UNCERTAIN'};result.confirmed++;}
  catch{return {...result,status:'PARTIAL_UNCERTAIN'};}
 }
 return {...result,status:'STORAGE_READY'};
}
