// IEUM INVEST — 박정호 / AI assistance 이음.
// Synthetic authenticated page delta experiment; not a production vault.
import {createHash,createCipheriv,createDecipheriv,randomBytes,hkdfSync} from 'node:crypto';
import {changedPages} from './note-page-change-plan.mjs';
const digest=x=>createHash('sha256').update(x).digest('hex');
const validGen=x=>Number.isSafeInteger(x)&&x>=0;
export function openDeltaExperiment({owner,key,syntheticOnly}){
 if(syntheticOnly!==true||typeof owner!=='string'||!owner||!Buffer.isBuffer(key)||key.length!==32)throw Error('CONFIG');
 const k=Buffer.from(hkdfSync('sha256',key,Buffer.from(owner),Buffer.from('IEUM_DELTA_V1'),32));
 const aad=(p,g)=>Buffer.from(JSON.stringify(['IEUM_DELTA_V1',owner,p,g]));
 function seal(p,g,s){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv);c.setAAD(aad(p,g));const data=Buffer.concat([c.update(s,'utf8'),c.final()]);return {g,iv,tag:c.getAuthTag(),data}}
 function open(p,r){const c=createDecipheriv('aes-256-gcm',k,r.iv);c.setAAD(aad(p,r.g));c.setAuthTag(r.tag);return Buffer.concat([c.update(r.data),c.final()]).toString('utf8')}
 function root(state,g){if(!validGen(g)||state.root.g!==g)throw Error('STALE');const d=JSON.parse(open(0,state.root));if(!Array.isArray(d)||d.length>50)throw Error('DIRECTORY');return d}
 return {
 initialize(){return {root:seal(0,0,'[]'),pages:new Map()}},
 publish(state,{expectedGeneration,sourceGeneration,pages}){
 const old=root(state,expectedGeneration);
 if(!validGen(sourceGeneration)||sourceGeneration<=expectedGeneration||!Array.isArray(pages)||pages.length>50||pages.some(x=>typeof x!=='string'||Buffer.byteLength(x)>65536))throw Error('INPUT');
 const hashes=pages.map(digest),plan=changedPages(old.map(x=>x.hash),hashes),next=new Map(state.pages);
 const directory=hashes.map((hash,i)=>({hash,g:plan.write.includes(i+1)?sourceGeneration:old[i].g}));
 let bytes=0;
 for(const p of plan.write){const r=seal(p,sourceGeneration,pages[p-1]);next.set(p,r);bytes+=r.data.length}
 for(const p of plan.remove)next.delete(p);
 const r=seal(0,sourceGeneration,JSON.stringify(directory));bytes+=r.data.length;
 return {state:{root:r,pages:next},writeRows:1+plan.write.length,deleteRows:plan.remove.length,cipherBytes:bytes,plan};
 },
 read(state,{generation,page}){const d=root(state,generation);if(!Number.isInteger(page)||page<1||page>50)throw Error('PAGE');if(page>d.length)return null;const r=state.pages.get(page),e=d[page-1];if(!r||r.g!==e.g)throw Error('PAGE_VERSION');const s=open(page,r);if(digest(s)!==e.hash)throw Error('PAGE_HASH');return s},
 close(){k.fill(0)}
 };
}
