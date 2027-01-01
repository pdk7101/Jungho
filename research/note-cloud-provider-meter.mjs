// IEUM INVEST — 박정호 / AI assistance 이음.
// D1 result metadata collector for a separately authorized isolated test binding.
// No extra D1 queries, no SQL/parameter/result logging, no execution authorization.
const count=n=>Number.isSafeInteger(n)&&n>=0;
export function createIsolatedD1Meter(db,{syntheticOnly=false,sandboxAuthorized=false}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||typeof db?.prepare!=='function'||typeof db?.batch!=='function')throw Error('RESEARCH_ONLY');
 let batches=0,statements=0,rowsRead=0,rowsWritten=0,maxObservedDatabaseBytes=0,complete=true,pending=0,retried=false;
 const add=(a,b)=>{if(!count(a+b)){complete=false;return a}return a+b};
 const binding=Object.freeze({
  prepare(sql){return db.prepare(sql)},
  async batch(stmts){
   if(!Array.isArray(stmts)||!stmts.length)throw Error('BATCH_INPUT');
   const expected=stmts.length;batches=add(batches,1);statements=add(statements,expected);pending++;
   try{
    const result=await db.batch(stmts);
    // Preserve storage semantics: incomplete metrics must never turn a successful write into a retry.
    try{if(!Array.isArray(result)||result.length!==expected)complete=false;
    else for(const row of result){
     const m=row?.meta;
     if(row?.success!==true||!count(m?.rows_read)||!count(m?.rows_written)||!count(m?.size_after)||!count(m?.total_attempts)||m.total_attempts<1){complete=false;continue}
     if(m.total_attempts>1){retried=true;complete=false}
     rowsRead=add(rowsRead,m.rows_read);rowsWritten=add(rowsWritten,m.rows_written);
     maxObservedDatabaseBytes=Math.max(maxObservedDatabaseBytes,m.size_after);
    }
    }catch{complete=false}
    return result;
   }catch(e){complete=false;throw e}finally{pending--}
  }
 });
 return Object.freeze({binding,snapshot(){return Object.freeze({
  status:complete&&batches>0&&pending===0?'D1_METADATA_OBSERVED':'D1_METADATA_INCOMPLETE',
  batches,statements,rowsRead,rowsWritten,maxObservedDatabaseBytes,pending,retried,
  researchOnly:true,verified:false,executionAuthorized:false,storageAuthorized:false,
  // No provider CPU, account-wide storage, remaining quota or future upper bound is measured here.
  additionalProviderCalls:0
 })}});
}
