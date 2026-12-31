// IEUM INVEST — 박정호 / AI assistance 이음.
// Isolated synthetic staging only; never accepts a production database.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createCipheriv,createDecipheriv,createHmac} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareLegacyLifecycleProjection,verifyLegacyLifecycleProjection} from './note-legacy-lifecycle-projection.mjs';
export function rehearseAtomicStage(source,{failAfter=-1,maxBytes=1048576}={}){
 const p=prepareLegacyLifecycleProjection(source);
 if(p.status!=='IMPORT_PROJECTION_READY')return p;
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>1048576)return {status:'WAIT',reason:'CAP'};
 const dir=mkdtempSync(join(tmpdir(),'ieum-stage-')),path=join(dir,'stage.sqlite'),key=randomBytes(32);
 let db,bytes=0,rows=0;
 const locator=id=>createHmac('sha256',key).update('id:'+id).digest('hex');
 function seal(id,obj){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from('stage:'+id));const data=Buffer.concat([c.update(JSON.stringify(obj)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),data])}
 function open(id,b){b=Buffer.from(b);const c=createDecipheriv('aes-256-gcm',key,b.subarray(0,12));c.setAAD(Buffer.from('stage:'+id));c.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]))}
 try{
 db=new DatabaseSync(path);db.exec('CREATE TABLE stage(id TEXT PRIMARY KEY, data BLOB NOT NULL) STRICT');
 db.exec('BEGIN IMMEDIATE');
 try{
 const insert=db.prepare('INSERT INTO stage VALUES(?,?)');
 for(const h of p.heads){if(rows===failAfter)throw Error('INJECTED');const id=locator(h.id),b=seal(id,h);bytes+=b.length;if(bytes>maxBytes)throw Error('CAP');insert.run(id,b);rows++}
 const meta=seal('root',{sourceDigest:p.sourceDigest,ids:p.heads.map(h=>locator(h.id))});bytes+=meta.length;if(bytes>maxBytes||rows===failAfter)throw Error('CAP_OR_INJECTED');insert.run('root',meta);
 db.exec('COMMIT');
 }catch{db.exec('ROLLBACK');return {status:'WAIT',reason:'STAGE_ROLLED_BACK',remainingRows:db.prepare('SELECT count(*) n FROM stage').get().n,published:false}}
 db.close();db=new DatabaseSync(path);
 const all=db.prepare('SELECT id,data FROM stage').all(),map=new Map(all.map(r=>[r.id,r.data])),root=open('root',map.get('root'));
 if(map.size!==root.ids.length+1||new Set(root.ids).size!==root.ids.length)throw Error('ROWS');
 const heads=root.ids.map(id=>{const h=open(id,map.get(id));if(locator(h.id)!==id)throw Error('ID');return h});
 const verified=verifyLegacyLifecycleProjection({...source,candidate:{heads,sourceDigest:root.sourceDigest}});
 if(verified.status!=='PROJECTION_MATCH')throw Error('VERIFY');
 return {status:'STAGE_REHEARSAL_READY',counts:verified.counts,bytes,rows:all.length,published:false};
 }catch{return {status:'WAIT',reason:'STAGE_BLOCKED',published:false}}
 finally{try{db?.close()}finally{key.fill(0);rmSync(dir,{recursive:true,force:true})}}
}
