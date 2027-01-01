// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic encrypted base envelope.
import {createNoteCrypto} from './note-cloud/crypto.mjs';
import {prepareNote} from './invest-note.mjs';
const valid=b=>b&&prepareNote(b.note).status==='NOTE_DRAFT_READY'&&['localRevision','remoteRevision','localLifecycleRevision','remoteLifecycleRevision'].every(k=>Number.isSafeInteger(b[k])&&b[k]>0);
export async function createCommonBaseCodec({key,scope,syntheticOnly=false}={}){
 if(syntheticOnly!==true||typeof scope!=='string'||!/^[A-Za-z0-9_-]{1,60}$/.test(scope))throw Error('BASE_CONFIG');
 const codec=await createNoteCrypto('sync-base-'+scope,key);
 return Object.freeze({
 async seal({candidate,generation}){
 if(candidate?.status!=='COMMON_BASE_CANDIDATE'||!valid(candidate.base)||!Number.isSafeInteger(generation)||generation<1)throw Error('BASE_INPUT');
 const locator=await codec.locator(candidate.base.note.id);
 return {locator,generation,...await codec.seal('head',locator,generation,candidate.base)};
 },
 async open({id,generation,row}){
 const locator=await codec.locator(id);
 if(!Number.isSafeInteger(generation)||generation<1||row?.locator!==locator||row.generation!==generation)throw Error('BASE_LINK');
 const base=await codec.open('head',locator,generation,row);
 if(!valid(base)||base.note.id!==id)throw Error('BASE_CONTENT');
 return base;
 }
 });
}
