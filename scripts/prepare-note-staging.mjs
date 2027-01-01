// Offline package manifest only; no Cloudflare calls, credentials, or deploy command.
import {readFileSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import {schema} from '../research/note-cloud/d1-storage.mjs';
const root=resolve(import.meta.dirname,'..');
const entry='research/note-staging/worker.mjs';
const seen=new Set();
function walk(path){
 if(seen.has(path))return;
 if(!/^(research\/[^\s]+\.mjs|private-portfolio-sync-worker\.js)$/.test(path)||path.includes('..')||path.endsWith('.test.mjs'))throw Error('UNEXPECTED_MODULE');
 seen.add(path);
 const source=readFileSync(resolve(root,path),'utf8');
 for(const match of source.matchAll(/^import\s+.*?from\s+['"]([^'"]+)['"]/gm)){
  const name=match[1];if(name==='node:util')continue;if(!name.startsWith('.'))throw Error('UNEXPECTED_IMPORT');
  walk(relative(root,resolve(root,dirname(path),name)));
 }
}
walk(entry);
const sql=[...schema,"CREATE TABLE ieum_note_stage_marker (id TEXT PRIMARY KEY CHECK(id='ieum-note-stage-20270101'), claimed INTEGER NOT NULL CHECK(claimed IN (0,1))) STRICT","INSERT INTO ieum_note_stage_marker VALUES('ieum-note-stage-20270101',0)"].map(s=>s+';').join('\n');
const manifest={researchOnly:true,deploymentAuthorized:false,workerName:'ieum-note-stage-20270101',databaseName:'ieum-note-stage-20270101',metadata:{main_module:entry,compatibility_date:'2026-12-01',compatibility_flags:['nodejs_compat'],bindings:[{type:'d1',name:'IEUM_STAGE_DB',database_id:'REPLACE_WITH_VERIFIED_NEW_STAGING_DB_ID'},{type:'plain_text',name:'IEUM_STAGE_ENABLED',text:'false'}]},requiredSeparateSecrets:['IEUM_STAGE_KEY','IEUM_STAGE_TOKEN'],modules:[...seen].sort(),schemaSql:sql,automaticDeploy:false};
console.log(JSON.stringify(manifest,null,2));
