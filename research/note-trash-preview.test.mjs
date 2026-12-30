import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
test('preview module parses and uses common client for all lifecycle actions',()=>{
 const html=readFileSync(new URL('./note-ui-preview.html',import.meta.url),'utf8');
 const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
 assert.ok(script);
 const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:script,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 for(const action of ['list','detail','change','purge','targets','empty','save'])assert.ok(script.includes('client.'+action+'('),action);
 assert.ok(script.includes('version!==renderVersion'));
});

test('preview retry budget and stale edit guard remain present',()=>{const html=readFileSync(new URL('./note-ui-preview.html',import.meta.url),'utf8');assert.ok(html.includes('retries<5'));assert.ok(html.includes('render(retries+1)'));assert.ok(html.includes('(old?.revision??0)!==args.expectedRevision||old?.deletedAt'));assert.ok(html.includes('client.save({note:v.note,expectedRevision:old?.revision??0,...(old?{expectedLifecycleRevision:old.lifecycleRevision}:{})})'))});

test('selected lifecycle actions use returned detail rather than backing array',()=>{const html=readFileSync(new URL('./note-ui-preview.html',import.meta.url),'utf8');assert.ok(html.includes('selectedRecord=n?{...n}:null'));assert.ok(!html.includes('notes.find(x=>x.id===selected'));assert.ok(html.includes('!n.deletedAt||!confirm'))});

test('empty trash availability uses unfiltered controller targets',()=>{const html=readFileSync(new URL('./note-ui-preview.html',import.meta.url),'utf8');assert.ok(html.includes("$('emptyTrash').disabled=targets.targets.length===0"));assert.ok(!html.includes('!notes.some(n=>n.deletedAt)'))});
