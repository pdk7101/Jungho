import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../v17-validation-bundle/preview/',import.meta.url);
test('packaged dashboard resolves actual module graph without browser globals',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=()=>{throw Error('NETWORK_FORBIDDEN')};
 try{
 const dashboard=await import(new URL('dashboard-unified-v17.mjs',root));
 const facade=await import(new URL('research/v17-read-facade.mjs',root));
 assert.equal(typeof dashboard.mountUnified,'function');
 assert.equal(typeof dashboard.mountManagementLayout,'function');
 assert.equal(typeof facade.createReadFacade,'function');
 const manifest=JSON.parse(readFileSync(new URL('../manifest.json',root),'utf8'));
 for(const name of ['dashboard-unified-v17.mjs','research/v17-read-facade.mjs','account-summary.js'])
 assert.ok(manifest.files.some(x=>x.path==='preview/'+name),name);
 }finally{globalThis.fetch=original}
});
