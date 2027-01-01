import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const dir=await mkdtemp(join(tmpdir(),'ieum-inventory-'));
try{
 const data=JSON.stringify([{symbol:'DEMO',date:'2026-12-30',rawClose:20}]);
 const path=join(dir,'us.json'),manifest=join(dir,'manifest.json');
 await writeFile(path,data);
 await writeFile(manifest,JSON.stringify({schema:'ieum-local-inventory-manifest-v1',universe:[{market:'US',symbol:'DEMO'}],us:{path,source:'synthetic',sha256:createHash('sha256').update(data).digest('hex')}}));
 const r=JSON.parse(execFileSync(process.execPath,['scripts/local-history-report.mjs',manifest],{encoding:'utf8'}));
 assert.equal(r.rows[0].count,1);assert.equal(r.backtestReady,false);assert.equal(r.executionAuthorized,false);
 assert.throws(()=>execFileSync(process.execPath,['scripts/local-history-report.mjs',path],{stdio:'pipe'}));
 console.log('PASS local inventory CLI');
}finally{await rm(dir,{recursive:true,force:true});}
