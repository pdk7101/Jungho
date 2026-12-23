// Offline-only reconciliation of a locally exported, standalone portfolio Worker.
// Never reads secrets from Cloudflare, contacts the network, deploys or commits input.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const imports="import {PROOF_PATH,serveKRXEvidence,storeKRXEvidence} from './kr-mobile-krx-evidence-v17.mjs';\nimport {REFERENCE_PATH,serveCacheReference} from './kr-mobile-cache-reference-v17.mjs';\nimport {INTERNAL_PATH,serveRegistryProjection} from './kr-mobile-registry-bridge-v17.mjs';\n";
const helper="function queueKRXEvidence(ctx,env,plan,result){\n if(env.KR_COLLECTOR_KRX_EVIDENCE_MODE==='enabled')ctx.waitUntil(storeKRXEvidence(env.DB,result.sourceEvidence,plan).catch(()=>console.log('KRX_EVIDENCE_STORE_FAILED')));\n}\n";
const routes="\n if(new URL(request.url).pathname===PROOF_PATH)return serveKRXEvidence(request,env);\n if(new URL(request.url).pathname===REFERENCE_PATH)return serveCacheReference(request,env);\n if(new URL(request.url).pathname===INTERNAL_PATH)return serveRegistryProjection(request,env,async()=>{\n  const r=await forwardQuote(new Request(ORIGIN+'/quote/watchlist'),env,'watchlist');\n  if(!r.ok)throw Error('watchlist_unavailable');\n  return r.json();\n });";
const patches=[
 {anchor:'// Separate cache: only validated requested instruments, monotonic source dates.',add:helper,before:true},
 {anchor:'  const saved=await storeDynamicKR(env,plan,result);',add:'\n  queueKRXEvidence(ctx,env,plan,result);'},
 {anchor:'   body=candidate;usedUnified=true;',add:'\n   queueKRXEvidence(ctx,env,plan,result);'},
 {anchor:'},async fetch(request,env){',add:routes}
];
const names=source=>new Set([...source.matchAll(/\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(x=>x[1]));
export function reconcileActiveSource(raw,expected){
 if(!Buffer.isBuffer(raw)||raw.length>250000||!/^[0-9a-f]{64}$/.test(expected)||hash(raw)!==expected)throw Error('source_hash_mismatch');
 const bom=raw.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf]));
 const decoded=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw);
 const text=bom?decoded.slice(1):decoded;
 const crlf=text.includes('\r\n');
 if(/\r(?!\n)/.test(text)||(crlf&&/(?<!\r)\n/.test(text)))throw Error('mixed_line_endings');
 const old=text.replaceAll('\r\n','\n');
 if(/^\s*import\s/m.test(old)||!/^export default \{async scheduled/m.test(old)||/\b(?:queueKRXEvidence|PROOF_PATH|REFERENCE_PATH|INTERNAL_PATH)\b/.test(old))throw Error('unsupported_or_already_patched');
 let candidate=old;
 for(const p of patches){
  if(candidate.split(p.anchor).length!==2)throw Error('anchor_missing_or_ambiguous');
  candidate=candidate.replace(p.anchor,p.before?p.add+p.anchor:p.anchor+p.add);
 }
 candidate=imports+candidate;
 // Byte-for-byte inverse check including the original BOM, line endings and final newline.
 let inverse=candidate.slice(imports.length);
 for(const p of [...patches].reverse()){
  const after=p.before?p.add+p.anchor:p.anchor+p.add;
  if(inverse.split(after).length!==2)throw Error('inverse_ambiguous');
  inverse=inverse.replace(after,p.anchor);
 }
 const reconstructed=Buffer.from((bom?'\ufeff':'')+(crlf?inverse.replaceAll('\n','\r\n'):inverse),'utf8');
 if(!reconstructed.equals(raw))throw Error('inverse_not_exact');
 const oldNames=names(old),newNames=names(candidate);
 if([...oldNames].some(n=>!newNames.has(n)))throw Error('function_lost');
 return {candidate,report:{schema:'v17-local-reconciliation-1',sourceSha256:expected,sourceBytes:raw.length,sourceFunctionCount:oldNames.size,preservedFunctionCount:oldNames.size,addedFunctionCount:newNames.size-oldNames.size,reviewedInsertions:patches.length+1,byteExactInverse:true,activeVersionConfirmed:false,readyForDeployment:false}};
}
export function buildLocalReconciliation(input,expected,outDir){
 const output=path.resolve(outDir),sourcePath=path.resolve(input);
 const relative=path.relative(root,output);
 if(!relative||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative)))throw Error('output_must_be_outside_repo');
 if(fs.existsSync(output))throw Error('output_exists');
 const raw=fs.readFileSync(sourcePath),{candidate,report}=reconcileActiveSource(raw,expected);
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'v17-private-'));
 try{
  fs.mkdirSync(path.join(temp,'scripts'),{mode:0o700});
  fs.copyFileSync(path.join(root,'scripts/build-v17-mobile-workers.mjs'),path.join(temp,'scripts/build-v17-mobile-workers.mjs'));
  for(const name of fs.readdirSync(root).filter(n=>/^(?:kr-calendar-v17|kr-mobile-[a-z-]+-v17|private-krx-etf-worker-mobile-v17)\.mjs$/.test(n)))fs.copyFileSync(path.join(root,name),path.join(temp,name));
  fs.writeFileSync(path.join(temp,'private-portfolio-sync-worker-mobile-v17.mjs'),candidate,{mode:0o600});
  try{execFileSync(process.execPath,[path.join(temp,'scripts/build-v17-mobile-workers.mjs')],{stdio:'pipe'});}catch{throw Error('bundle_build_failed');}
  const packed=path.join(temp,'v17-mobile-worker-bundle/private-portfolio-sync-worker.js');
  try{execFileSync(process.execPath,['--check',packed],{stdio:'pipe'});}catch{throw Error('bundle_syntax_failed');}
  const bundle=fs.readFileSync(packed);
  const manifest={...report,candidateSha256:hash(bundle),candidateBytes:bundle.length};
  fs.mkdirSync(output,{mode:0o700});
  fs.writeFileSync(path.join(output,'private-portfolio-sync-worker-candidate.js'),bundle,{mode:0o600,flag:'wx'});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
  return manifest;
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,expected,outDir]=process.argv.slice(2);
 if(!input||!expected||!outDir||process.argv.length!==5){console.error('Usage: node scripts/reconcile-v17-active-worker.mjs INPUT EXPECTED_SHA256 OUTSIDE_REPO_NEW_DIR');process.exitCode=1;}
 else {try{console.log(JSON.stringify(buildLocalReconciliation(input,expected,outDir)));}catch(e){console.error('Reconciliation stopped:',e.message);process.exitCode=1;}}
}
