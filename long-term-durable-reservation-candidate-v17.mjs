// Local SQLite rehearsal ONLY: one fixed account/database epoch, one shared file.
// Never use an investment database or deploy this Node adapter to Cloudflare.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {closeSync,openSync,statSync} from 'node:fs';
import {createReservationRehearsal} from './long-term-reservation-audit-candidate-v17.mjs';
const FORMAT='v17-local-reservation-1', MAX_EVENTS=1024;
const hash=s=>createHash('sha256').update(s).digest('hex');
const json=x=>JSON.stringify(x);
const estimateFields=['accountScope','databaseScope','action','reviewedAt','conservativeUpperBound','storageGrowthBytes','rowsRead','rowsWritten','workerRequests','workerCpuMs','d1Queries'];
const select=(x,fields)=>Object.fromEntries(fields.map(k=>[k,x?.[k]]));
const units=['storageGrowthBytes','rowsRead','rowsWritten','workerRequests','workerCpuMs','d1Queries'];
const nonnegative=x=>Number.isSafeInteger(x)&&x>=0;
// Synthetic conservative accounting only. Actual cloud overhead requires independent metering.
export function combineReservationCost(estimate,auditEstimate,now){
 const a=auditEstimate,e=estimate;
 const fresh=t=>nonnegative(t)&&nonnegative(now)&&t<=now&&now-t<=15*60000;
 const same=a?.accountScope===e?.accountScope&&a?.databaseScope===e?.databaseScope;
 if(!same||e?.action!=='collect'||a?.action!=='reservation_audit'||e.conservativeUpperBound!==true||a.conservativeUpperBound!==true||!fresh(e.reviewedAt)||!fresh(a.reviewedAt)||!units.every(k=>nonnegative(e[k])&&nonnegative(a[k]))||a.rowsWritten<4||a.storageGrowthBytes===0)return null;
 const totals=Object.fromEntries(units.map(k=>[k,e[k]+a[k]]));
 if(!units.every(k=>nonnegative(totals[k])))return null;
 return {...select(e,estimateFields),...totals,reviewedAt:Math.min(e.reviewedAt,a.reviewedAt)};
}
const offline={collectionAuthorization:false,actualNetworkRequests:0,actualProductionWrites:0};
function baselineOf(baseline){
 const serialized=json(baseline);if(typeof serialized!=='string')throw Error('invalid baseline');
 const b=JSON.parse(serialized);
 createReservationRehearsal(b); // validate baseline before opening/creating a file
 if(!b.metering?.scope?.accountScope||!b.metering?.scope?.databaseScope)throw Error('missing scope');
 return {b,digest:hash(FORMAT+':'+serialized)};
}
function eventDigest(previous,revision,event){return hash(json([previous,revision,event]));}
function setup(path,baseline,create){
 const {b,digest}=baselineOf(baseline);
 if(typeof path!=='string'||!path.endsWith('.reservation-test.sqlite'))throw Error('isolated rehearsal filename required');
 if(create){const fd=openSync(path,'wx',0o600);closeSync(fd);} // explicit exclusive initialization
 else if(!statSync(path).isFile())throw Error('reservation file unavailable'); // no implicit reset
 const db=new DatabaseSync(path);
 try {
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  if(create){
   db.exec('BEGIN IMMEDIATE');
   try {
    db.exec('CREATE TABLE epoch (id INTEGER PRIMARY KEY CHECK(id=1), format TEXT NOT NULL, baseline TEXT NOT NULL, revision INTEGER NOT NULL, head TEXT NOT NULL); CREATE TABLE events (revision INTEGER PRIMARY KEY, payload TEXT NOT NULL, digest TEXT NOT NULL);');
    db.prepare('INSERT INTO epoch VALUES(1,?,?,0,?)').run(FORMAT,digest,digest);
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
  }
  const tx=fn=>{
   db.exec('BEGIN IMMEDIATE'); // independent processes serialize before reading revision
   try{const r=fn();db.exec('COMMIT');return r;}
   catch(e){db.exec('ROLLBACK');throw e;}
  };
  function replay(){
   const meta=db.prepare('SELECT * FROM epoch WHERE id=1').get();
   if(!meta||meta.format!==FORMAT||meta.baseline!==digest)throw Error('different or invalid reservation epoch');
   if(!Number.isSafeInteger(meta.revision)||meta.revision<0||meta.revision>MAX_EVENTS)throw Error('invalid audit revision');
   const rows=db.prepare('SELECT revision,payload,digest FROM events ORDER BY revision LIMIT ?').all(MAX_EVENTS+1);
   if(rows.length!==meta.revision)throw Error('incomplete audit history');
   const m=createReservationRehearsal(b);let prev=digest;
   for(const row of rows){
    const rev=m.snapshot().revision+1;
    if(row.revision!==rev||row.digest!==eventDigest(prev,rev,row.payload))throw Error('audit integrity mismatch');
    const {kind,args}=JSON.parse(row.payload);
    if(!['reserve','finish'].includes(kind))throw Error('invalid audit event');
    const result=m[kind](args);
    if(result.revision!==rev||!['reserved_simulation','recorded_simulation'].includes(result.status))throw Error('audit replay mismatch');
    prev=row.digest;
   }
   if(prev!==meta.head)throw Error('audit head mismatch');
   return {m,meta};
  }
  function transition(kind,args){
   // Persist only the known inputs, never arbitrary response bodies, credentials or baseline holdings.
   const combined=kind==='reserve'?combineReservationCost(args?.estimate,args?.auditEstimate,args?.now):null;
   const filtered=kind==='reserve'?{...select(args,['expectedRevision','now','jobKey']),estimate:combined}:select(args,['expectedRevision','now','id','outcome']);
   return tx(()=>{
    const {m,meta}=replay();
    if(kind==='reserve'&&!combined)return {status:'audit_cost_unconfirmed',revision:meta.revision,...offline,localAuditWrites:0};
    if(meta.revision>=MAX_EVENTS)return {status:'audit_capacity_exhausted',revision:meta.revision,...offline};
    const result=m[kind](filtered);
    if(!['reserved_simulation','recorded_simulation'].includes(result.status))return {...result,...offline,localAuditWrites:0};
    const payload=json({kind,args:filtered}),head=eventDigest(meta.head,result.revision,payload);
    db.prepare('INSERT INTO events VALUES(?,?,?)').run(result.revision,payload,head);
    const changed=db.prepare('UPDATE epoch SET revision=?,head=? WHERE id=1 AND revision=? AND head=?').run(result.revision,head,meta.revision,meta.head);
    if(changed.changes!==1)throw Error('reservation conflict');
    return {...result,...offline,localAuditWrites:2};
   });
  }
  const snapshot=()=>tx(()=>{const {m,meta}=replay();return {...m.snapshot(),...offline,localAuditEvents:meta.revision,localFileBytes:statSync(path).size};});
  snapshot(); // validate ledger on every open; never auto-repair or clear uncertain records
  return Object.freeze({snapshot,reserve:args=>transition('reserve',args),finish:args=>transition('finish',args),close:()=>db.close()});
 } catch(e){db.close();throw e;}
}
export const initializeDurableReservationRehearsal=(path,baseline)=>setup(path,baseline,true);
export const openDurableReservationRehearsal=(path,baseline)=>setup(path,baseline,false);
