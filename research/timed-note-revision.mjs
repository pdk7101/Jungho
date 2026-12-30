// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research only.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {prepareNote} from './invest-note.mjs';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {openNoteHistory} from './invest-note-history.mjs';

const locked={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...locked,status:'WAIT',reason});
const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const hash=s=>createHash('sha256').update(s).digest('hex');
const identity=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id);
const revisionValid=n=>Number.isSafeInteger(n)&&n>=1;
function validSnapshot(note,s,observedAt){
 if(!s||s.recordedAt!==observedAt||!iso(observedAt)||observedAt<note.createdAt)return false;
 const common={instrumentId:note.instrumentId,syntheticOnly:true};
 const v=prepareNoteSnapshot({note:{...note,createdAt:observedAt},quote:{...s.quote,...common,currency:s.currency,final:true},position:{...s.position,...common,currency:s.currency},decision:{...s.decision,...common,quoteAsOf:s.quote?.asOf}});
 return v.status==='NOTE_SNAPSHOT_READY'&&isDeepStrictEqual(v.snapshot,s);
}

export function openTimedNoteStore(db,{sandboxAuthorized=false}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true)throw Error('LOCAL_SANDBOX_REQUIRED');
 openNoteHistory(db,{sandboxAuthorized});
 db.exec('CREATE TABLE IF NOT EXISTS research_timed_note_snapshots(id TEXT NOT NULL,revision INTEGER NOT NULL,observed_at TEXT NOT NULL,note_hash TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(id,revision)) STRICT');
 function save(input,expectedRevision){
  if(db.isTransaction||input?.syntheticOnly!==true||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!iso(input.observedAt))return wait('INPUT');
  const draft=prepareNote(input.note);
  if(draft.status!=='NOTE_DRAFT_READY')return wait('NOTE');
  const n=draft.note,t=input.observedAt,revision=expectedRevision+1;
  if(!revisionValid(revision)||t<n.createdAt||(!expectedRevision&&t!==n.createdAt))return wait('OBSERVATION_TIME');
  const snap=prepareNoteSnapshot({...input,note:{...n,createdAt:t}});
  if(snap.status!=='NOTE_SNAPSHOT_READY')return wait(snap.reason);
  let begun=false;
  try{
   db.exec('BEGIN IMMEDIATE');begun=true;
   const old=db.prepare('SELECT revision,payload FROM research_notes WHERE id=?').get(n.id);
   if((old?.revision??0)!==expectedRevision)throw Error('STALE_REVISION');
   if(old){
    const original=JSON.parse(old.payload);
    if(original.createdAt!==n.createdAt||original.instrumentId!==n.instrumentId)throw Error('IDENTITY_CHANGED');
    const prior=db.prepare('SELECT t.observed_at,t.note_hash,t.payload,h.payload AS historical FROM research_timed_note_snapshots t JOIN research_note_history h ON h.id=t.id AND h.revision=t.revision WHERE t.id=? AND t.revision=?').get(n.id,expectedRevision);
    if(!prior||prior.historical!==old.payload||prior.note_hash!==hash(old.payload)||!validSnapshot(original,JSON.parse(prior.payload),prior.observed_at))throw Error('UNTIMED_PREVIOUS_REVISION');
    if(t<=prior.observed_at||snap.snapshot.decision.asOf<=prior.observed_at)throw Error('NONINCREASING_OBSERVATION');
   }else if(db.prepare('SELECT count(*) n FROM research_notes').get().n>=1000)throw Error('NOTE_CAPACITY');
   if(db.prepare('SELECT count(*) n FROM research_timed_note_snapshots').get().n>=1000)throw Error('SNAPSHOT_CAPACITY');
   const payload=JSON.stringify(n);
   db.prepare('INSERT INTO research_notes VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload').run(n.id,revision,payload);
   // Verify historical trigger wrote the exact revision before saving its observation.
   const historical=db.prepare('SELECT payload FROM research_note_history WHERE id=? AND revision=?').get(n.id,revision);
   if(historical?.payload!==payload)throw Error('HISTORY_MISMATCH');
   db.prepare('INSERT INTO research_timed_note_snapshots VALUES(?,?,?,?,?)').run(n.id,revision,t,hash(payload),JSON.stringify(snap.snapshot));
   db.exec('COMMIT');begun=false;
   return {...locked,status:'TIMED_NOTE_SAVED',revision,observedAt:t};
  }catch{if(begun)try{db.exec('ROLLBACK')}catch{}return wait('SAVE_BLOCKED')}
 }
 return {save};
}

export function readTimedNoteRevision(db,{sandboxAuthorized=false,syntheticOnly=false,id,revision}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('SANDBOX');
 if(!identity(id)||!revisionValid(revision))return wait('IDENTITY');
 try{
  // Single statement: read note, timestamped snapshot and preceding timestamp together.
  const row=db.prepare('SELECT h.payload AS note,t.payload AS snapshot,t.note_hash,t.observed_at,p.observed_at AS previous_at FROM research_note_history h JOIN research_timed_note_snapshots t ON h.id=t.id AND h.revision=t.revision LEFT JOIN research_timed_note_snapshots p ON p.id=t.id AND p.revision=t.revision-1 WHERE h.id=? AND h.revision=?').get(id,revision);
  if(!row)return wait('TIMED_REVISION_MISSING');
  const n=JSON.parse(row.note),s=JSON.parse(row.snapshot),draft=prepareNote(n);
  if(draft.status!=='NOTE_DRAFT_READY'||!isDeepStrictEqual(draft.note,n)||n.id!==id||row.note_hash!==hash(row.note)||!validSnapshot(n,s,row.observed_at))return wait('TIMED_REVISION_INVALID');
  if(revision===1?row.observed_at!==n.createdAt:(!iso(row.previous_at)||row.observed_at<=row.previous_at||s.decision.asOf<=row.previous_at))return wait('TIMESTAMP_ORDER');
  return {...locked,status:'TIMED_REVISION_FOUND',revision,observedAt:row.observed_at,snapshot:s};
 }catch{return wait('READ_BLOCKED')}
}
