// IEUM INVEST | 박정호; AI assistant 이음. Owner-only offline screen trial, not production.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const bundle='v17-validation-bundle',out='ieum-owner-offline-preview';
const m=JSON.parse(await fs.readFile(path.join(bundle,'manifest.json'),'utf8'));
assert.equal(m.schema,'v17-validation-bundle');
for(const f of m.files){assert.ok(f.path.startsWith('preview/')||f.path.startsWith('workers/')||f.path==='DEPLOYMENT.md');assert.ok(!f.path.includes('..'));assert.equal(createHash('sha256').update(await fs.readFile(path.join(bundle,f.path))).digest('hex'),f.sha256);}
await fs.rm(out,{recursive:true,force:true});await fs.mkdir(out,{recursive:true});
await fs.cp(path.join(bundle,'preview'),path.join(out,'preview'),{recursive:true});
for(const f of ['preview_server.py','START_PREVIEW.bat','README_KO.txt'])await fs.copyFile(path.join('preview-support',f),path.join(out,f));
const banner='<div role="status" style="background:#fff4d7;color:#452b00;padding:10px 16px;text-align:center;font:600 14px/1.5 system-ui,sans-serif">IEUM INVEST 오프라인 화면 검토판 · 실제 시세·계좌 미연결 · 임시 로컬 저장 · 인증키 입력 금지</div>';
const lock='<script>document.addEventListener("DOMContentLoaded",()=>{const lock=()=>document.querySelectorAll("input[type=password]").forEach(e=>{e.disabled=true;e.value="";e.placeholder="오프라인 검토판";});lock();new MutationObserver(lock).observe(document.body,{childList:true,subtree:true});});</script>';
for(const f of await fs.readdir(path.join(out,'preview'))){if(!f.endsWith('.html'))continue;const file=path.join(out,'preview',f);let s=await fs.readFile(file,'utf8');assert.match(s,/<body\b[^>]*>/i);assert.ok(s.includes('</body>'));s=s.replace(/(<body\b[^>]*>)/i,'$1'+banner).replace('</body>',lock+'</body>');await fs.writeFile(file,s);}
await fs.writeFile(path.join(out,'SOURCE.txt'),'Source commit: '+m.commit+'\nOriginal bundle manifest verified; preview HTML modified only for offline banner and password lock.\n');
await fs.writeFile(path.join(out,'README_KO.txt'),(await fs.readFile(path.join(out,'README_KO.txt'),'utf8')).replace(/기준: GitHub Actions #862, 소스 [a-f0-9]+\./,'기준 소스: '+m.commit+'.'));
console.log('PASS offline package build, verified source manifest, preview only');
