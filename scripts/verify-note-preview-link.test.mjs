// IEUM INVEST — 박정호 / AI assistance 이음. Offline preview link regression.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountInvestmentNotePreviewLink} from '../dashboard-unified-v17.mjs';
test('note link selects isolated preview or exact personal route',()=>{
 for(const [origin,expected,pathname] of [
 ['https://jungho-v17-preview.pages.dev',true],
 ['https://candidate.jungho-v17-preview.pages.dev',true],
 ['https://pdk7101.github.io',true,'/Jungho/'],
 ['https://pdk7101.github.io',true,'/Jungho/index.html'],
 ['https://pdk7101.github.io',false,'/Other/'],
 ['https://jungho-v17-preview.pages.dev.example.org',false],
 ['http://jungho-v17-preview.pages.dev',false],
 ['',false]]){
  const children=[];
  const actions={append:n=>children.push(n)};
  const doc={getElementById:id=>children.find(n=>n.id===id),createElement:tag=>({tag})};
  mountInvestmentNotePreviewLink(doc,{location:{origin,pathname}},actions);
  mountInvestmentNotePreviewLink(doc,{location:{origin,pathname}},actions);
  assert.equal(children.length,expected?1:0,origin);
  if(expected){assert.equal(children[0].textContent,'투자일지');assert.equal(children[0].href,'./research/note-ui-preview.html?storage='+(origin==='https://pdk7101.github.io'?'personal':'local'));assert.equal(children[0].tag,'a')}
 }
});
test('entry is adjacent to payout quick action and all local module assets are present',()=>{
 const source=readFileSync(new URL('../dashboard-unified-v17.mjs',import.meta.url),'utf8');
 assert.match(source,/quick\('분배금 입력',group\);\s*mountInvestmentNotePreviewLink\(doc,win,actions\)/);
 const pending=['note-ui-preview.html'],seen=new Set();
 while(pending.length){const name=pending.pop();if(seen.has(name))continue;seen.add(name);
 const content=readFileSync(new URL('../research/'+name,import.meta.url),'utf8');
 for(const m of content.matchAll(/['"]\.\/([a-zA-Z0-9_-]+\.mjs)['"]/g))pending.push(m[1]);}
 assert.ok(seen.has('note-local-ui-transport.mjs'));assert.ok(seen.has('note-local-db.mjs'));
});
