// IEUM INVEST — 박정호 / AI 보조 이음. Static-only release; no provider calls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const site=path.resolve(process.argv[2]??'site');
const base=process.env.BASE_SHA??'';
const sha=process.env.GITHUB_SHA??'';
assert.match(base,/^[a-f0-9]{40}$/);assert.match(sha,/^[a-f0-9]{40}$/);
const journal=["research/invest-note.mjs","research/note-local-backup-client.mjs","research/note-local-backup-crypto.mjs","research/note-local-backup-restore.mjs","research/note-local-backup-snapshot.mjs","research/note-local-db.mjs","research/note-local-empty.mjs","research/note-local-lifecycle.mjs","research/note-local-list.mjs","research/note-local-purge.mjs","research/note-local-store.mjs","research/note-local-ui-transport.mjs","research/note-trash-backup-file-ui.mjs","research/note-trash-backup-panel.mjs","research/note-trash-backup-state.mjs","research/note-trash-backup-ui-client.mjs","research/note-trash-ui-adapter.mjs","research/note-trash-ui-client.mjs","research/note-ui-preview.html"];
function inventory(dir,root=dir){
 const result=new Map();
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const full=path.join(dir,e.name),name=path.relative(root,full);
  if(e.isDirectory())for(const [key,value] of inventory(full,root))result.set(key,value);
  else {assert.ok(e.isFile(),'Nonregular artifact entry: '+name);result.set(name,createHash('sha256').update(fs.readFileSync(full)).digest('hex'))}
 }
 return result;
}
assert.ok(!fs.readFileSync('dashboard-unified-v17.mjs','utf8').includes('v17-read-facade.mjs'),'Journal-only overlay cannot publish modular dashboard; separate release required');
const before=inventory(site),dashboard='dashboard-unified-v17.mjs',index='index.html';
assert.ok(before.has(index)&&before.has(dashboard)&&before.has('portfolio-sync.js')&&before.has('us-quotes.json'),'Incomplete prior site artifact');
assert.deepEqual(fs.readFileSync(path.join(site,dashboard)),execFileSync('git',['show',base+':'+dashboard]),'Deployed dashboard differs from approved source base; stop without publishing');
for(const p of journal)assert.ok(!before.has(p),'Unexpected preexisting journal asset: '+p);
let html=fs.readFileSync(path.join(site,index),'utf8'),matches=0;
html=html.replace(/src="\.\/dashboard-unified-v17\.mjs(?:\?v=[A-Za-z0-9_-]+)?"/g,()=>{matches++;return 'src="./dashboard-unified-v17.mjs?v='+sha.slice(0,12)+'"'});
assert.equal(matches,1,'Dashboard reference absent or duplicated');
fs.writeFileSync(path.join(site,index),html);
fs.copyFileSync(dashboard,path.join(site,dashboard));
for(const p of journal){fs.mkdirSync(path.dirname(path.join(site,p)),{recursive:true});fs.copyFileSync(p,path.join(site,p));}
const after=inventory(site),allowed=new Set([index,dashboard,...journal]);
for(const [p,hash] of before)if(!allowed.has(p))assert.equal(after.get(p),hash,'Unrelated asset changed: '+p);
for(const p of after.keys())assert.ok(before.has(p)||allowed.has(p),'Unexpected asset: '+p);
assert.equal(after.size,before.size+journal.length);
console.log('PASS: journal-only overlay; '+(before.size-2)+' existing assets unchanged byte-for-byte; '+journal.length+' journal assets added.');
