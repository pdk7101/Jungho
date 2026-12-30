// IEUM INVEST — 박정호 / AI assistance 이음. Local synthetic test only.
import {DatabaseSync} from 'node:sqlite';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {dispatchTrashRequest} from './note-trash-request.mjs';
import {createBackupUIBoundary} from './note-trash-backup-ui-boundary.mjs';
import {openTimedNoteStore} from './timed-note-revision.mjs';
export function createSyntheticLoopback({syntheticOnly,empty=false}={}){
 if(syntheticOnly!==true)throw Error('SYNTHETIC_REQUIRED');
 const db=new DatabaseSync(':memory:'),flags={syntheticOnly:true,sandboxAuthorized:true};
 openTimedNoteStore(db,flags);
 const session=openSyntheticNoteSession(db,flags),backup=createBackupUIBoundary(db,flags);
 const seed=[['demo1','principles','장기투자 원칙',null],['demo2','instrument','ETF 분석 예시','US:US:DEMO'],['demo3','study','배당 공부',null]];
 for(const [id,category,title,instrumentId] of (empty?[]:seed)){
 const note={id,category,title,instrumentId,body:'모의 기록',createdAt:'2026-12-30T00:00:00.000Z'};
 if(session.save({note,expectedRevision:0}).status!=='LOCAL_NOTE_SAVED')throw Error('SEED');
 if(id==='demo2'&&session.save({note,expectedRevision:1,expectedLifecycleRevision:1}).status!=='LOCAL_NOTE_SAVED')throw Error('SEED_REVISION');
 }
 return {close:()=>db.close(),handle:async(req,res)=>{
 const reply=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))};
 if(req.method!=='POST'||!['/synthetic-note','/synthetic-backup'].includes(req.url)||req.headers['content-type']!=='application/json'||req.socket.remoteAddress!=='127.0.0.1'||req.headers.origin!=='http://127.0.0.1:'+req.socket.localPort)return reply(403,{status:'WAIT'});
 try{let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>262144)return reply(413,{status:'WAIT'});chunks.push(chunk)}
 const request=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(req.url==='/synthetic-backup'){
 if(!request||!['exportEncrypted','inspectEncrypted','restoreEncrypted'].includes(request.action)||!request.args||typeof request.args.password!=='string'||request.args.password.length<12||request.args.password.length>256)return reply(400,{status:'WAIT'});
 return reply(200,backup[request.action](request.args));
 }
 return reply(200,dispatchTrashRequest(session,request,flags));
 }catch{return reply(400,{status:'WAIT'})}
 }};
}
