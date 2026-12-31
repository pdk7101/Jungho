// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic offline loopback relay only.
// The hosting process MUST bind 127.0.0.1 and verify peer/Host before invoking this relay.
// The browser cannot select the owner, database, key, destination or storage mode.
import {createResearchDurableOwnerNoteBoundary} from './note-owner-access-boundary.mjs';

const blocked=()=>new Response(JSON.stringify({status:'WAIT',reason:'OWNER_NOTE_ACCESS_BLOCKED',researchOnly:true,storageAuthorized:false}),{
 status:403,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
export function createResearchDurableOwnerLoopback({syntheticOnly=false,sandboxAuthorized=false,loopbackOrigin,env,db,owner,key,maxBytes}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||typeof loopbackOrigin!=='string'||
    !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(loopbackOrigin)||new URL(loopbackOrigin).origin!==loopbackOrigin)throw Error('LOOPBACK_RESEARCH_ONLY');
 const boundary=createResearchDurableOwnerNoteBoundary({syntheticOnly,sandboxAuthorized,env,db,owner,key,maxBytes});
 const endpoint=loopbackOrigin+'/__owner-request';
 let closed=false;
 return Object.freeze({
  close(){closed=true;boundary.close()},
  async handle(request){
   if(closed||!(request instanceof Request)||request.url!==endpoint||request.method!=='POST'||request.headers.get('Origin')!==loopbackOrigin)return blocked();
   try{
    const headers=new Headers({Origin:'https://pdk7101.github.io'});
    for(const name of ['Authorization','Content-Type','Content-Length'])if(request.headers.has(name))headers.set(name,request.headers.get(name));
    // In-process adaptation of the exact prior browser path, not an external fetch.
    return await boundary.handle(new Request('https://note-research.invalid/owner/notes-research',{
     method:'POST',headers,body:request.body,duplex:'half'
    }));
   }catch{return blocked()}
  }
 });
}
