// IEUM INVEST — 박정호 / AI 보조 이음. Build research-only candidate, never deploy.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const hash=body=>createHash('sha256').update(body).digest('hex');
const root=new URL('../',import.meta.url);
const source=await fs.readFile(new URL('index.html',root));
const pages=await fs.readFile(new URL('.github/workflows/pages.yml',root));
assert.ok(!source.includes('v17-note-entry.mjs'),'production source already has research entry');
assert.ok(!pages.includes('v17-note-entry.mjs'),'production workflow must not publish research entry');
execFileSync(process.execPath,['scripts/build-v17-validation-bundle.mjs'],{stdio:'inherit'});
const dest=path.resolve('v17-validation-bundle'),preview=path.join(dest,'preview');
const manifestPath=path.join(dest,'manifest.json');
const manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));
const allowlist=[
 "research/note-private-local/vault.mjs",
 "research/note-cloud/crypto.mjs",
 "research/note-cloud/controller.mjs",
 "research/note-cloud/d1-storage.mjs",
 "research/invest-note-view.mjs",
 "research/note-trash.mjs",
 "research/note-ui-preview.html",
 "research/note-local-ui-transport.mjs",
 "research/note-local-backup-client.mjs",
 "research/note-local-backup-restore.mjs",
 "research/note-trash-backup-state.mjs",
 "research/note-local-backup-crypto.mjs",
 "research/note-local-backup-snapshot.mjs",
 "research/note-local-empty.mjs",
 "research/note-local-purge.mjs",
 "research/note-local-list.mjs",
 "research/note-local-lifecycle.mjs",
 "research/note-local-db.mjs",
 "research/note-local-store.mjs",
 "research/invest-note.mjs",
 "research/note-trash-ui-client.mjs",
 "research/note-trash-ui-adapter.mjs",
 "research/note-trash-backup-panel.mjs",
 "research/note-trash-backup-ui-client.mjs",
 "research/note-trash-backup-file-ui.mjs",
 "research/v17-note-entry.mjs"
];
const supplied=new Set(allowlist);
for(const name of allowlist){
 const body=await fs.readFile(new URL(name,root),'utf8');
 // Validate static and dynamic relative imports and reject accidental missing modules.
 for(const m of body.matchAll(/(?:from\s+|import\()\s*['"](\.[^'"]+)['"]/g)){
  const dep=path.posix.normalize(path.posix.join(path.posix.dirname(name),m[1]));
  assert.ok(supplied.has(dep),name+' missing '+dep);
 }
 const relative='preview/'+name;
 assert.ok(!manifest.files.some(f=>f.path===relative),'duplicate bundle entry '+relative);
 await fs.mkdir(path.dirname(path.join(dest,relative)),{recursive:true});
 await fs.writeFile(path.join(dest,relative),body);
 manifest.files.push({path:relative,sha256:hash(body)});
}
const file=path.join(preview,'index.html');
let html=await fs.readFile(file,'utf8');
assert.equal(html.split('</body>').length,2,'missing/duplicate body boundary');
assert.equal(html.split('</head>').length,2,'missing/duplicate head boundary');
const script='<script type="module" src="./research/v17-note-entry.mjs"></script>';
const style='<style id="v17-note-integration-style">.v17-management-actions.v17-note-actions{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:650px){.v17-management-actions.v17-note-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.v17-management-actions.v17-note-actions>a{grid-column:auto}}</style>';
html=html.replace('</head>',style+'</head>').replace('</body>',script+'</body>');
await fs.writeFile(file,html);
manifest.files.find(f=>f.path==='preview/index.html').sha256=hash(html);
manifest.schema='v17-note-research-validation-bundle';
manifest.researchOnly=true;
manifest.productionDeployment=false;
await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
assert.equal(hash(await fs.readFile(new URL('index.html',root))),hash(source));
assert.equal(hash(await fs.readFile(new URL('.github/workflows/pages.yml',root))),hash(pages));
console.log('PASS: isolated V17 note entry and '+allowlist.length+' allowed note assets; production sources unchanged');
