// IEUM INVEST — 박정호 / AI 보조 이음.
// Integration candidate only. No production storage binding or deployment.
import {createProductionJournalAuth} from './production-owner-auth.mjs';
import {createJournalFreeProtection} from './free-protection.mjs';
import {dispatchTrashRequest} from '../note-trash-request.mjs';
const ORIGIN='https://pdk7101.github.io',PATH='/owner/notes',LIMIT=262144;
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
const reply=(status,body,cors=false)=>new Response(JSON.stringify(body),{status,headers:{...headers,...(cors?{'Access-Control-Allow-Origin':ORIGIN}:{})}});
export function createProductionRouteCandidate({env,portfolioWorker,readSnapshot,openSyntheticController,clock,syntheticOnly=false}={}){
 if(syntheticOnly!==true||typeof openSyntheticController!=='function')throw Error('CANDIDATE_ONLY');
 const auth=createProductionJournalAuth({env,portfolioWorker}),protect=createJournalFreeProtection({readSnapshot,clock});
 const wait=(status,reason,cors=true)=>reply(status,{status:'WAIT',reason,researchOnly:true,storageAuthorized:false},cors);
 return Object.freeze({async handle(req){
 try{
 const u=new URL(req.url);
 if(req.headers.get('Origin')!==ORIGIN)return wait(403,'ORIGIN',false);
 if(u.pathname!==PATH||u.search||u.hash)return wait(404,'PATH');
 if(env.IEUM_NOTE_PRODUCTION_ENABLED!=='true')return wait(403,'DISABLED');
 if(req.method==='OPTIONS'){
 const h=(req.headers.get('Access-Control-Request-Headers')||'').toLowerCase().split(',').map(x=>x.trim()).sort();
 if(req.headers.get('Access-Control-Request-Method')!=='POST'||h.join(',')!=='authorization,content-type')return wait(403,'PREFLIGHT');
 return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'}});
 }
 if(!await auth.authorize(req))return wait(401,'AUTH');
 const token=env.PORTFOLIO_SYNC_TOKEN,stable=()=>env.IEUM_NOTE_PRODUCTION_ENABLED==='true'&&env.PORTFOLIO_SYNC_TOKEN===token;
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('Content-Type')||''))return wait(415,'CONTENT_TYPE');
 if(!req.body)return wait(400,'BODY');
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let n=0,raw='';
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>LIMIT){await reader.cancel();return wait(413,'LIMIT')}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
 let body;try{body=JSON.parse(raw)}catch{return wait(400,'BODY')}
 if(!stable())return wait(401,'AUTH_CHANGED');
 const usage=await protect(body),freeUsage={level:usage.level,percent:usage.percent,message:usage.message};
 if(!stable())return wait(401,'AUTH_CHANGED');
 if(!usage.allowed)return reply(200,{status:'WAIT',reason:'FREE_JOURNAL_HOLD',freeUsage,researchOnly:true,storageAuthorized:false},true);
 const controller=await openSyntheticController();
 if(!stable())return wait(401,'AUTH_CHANGED');
 const result=await dispatchTrashRequest(controller,body,{syntheticOnly:true});
 return stable()?reply(200,{...result,freeUsage,researchOnly:true,storageAuthorized:false},true):wait(401,'AUTH_CHANGED');
 }catch{return wait(503,'BLOCKED')}
 }});
}
