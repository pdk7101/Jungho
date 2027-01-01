// IEUM INVEST — 박정호 / AI assistance 이음. Local read-only CLI.
import {open} from 'node:fs/promises';
import {localInventoryReport} from '../research/backtest-local-inventory-report.mjs';
const limit=16*1024*1024;
async function readBounded(path){
 const f=await open(path,'r');
 try{
  const s=await f.stat();if(!s.isFile()||s.size<1||s.size>limit)throw Error('FILE_SIZE');
  const bytes=Buffer.alloc(s.size+1);let offset=0;
  while(offset<bytes.length){const r=await f.read(bytes,offset,bytes.length-offset,offset);if(!r.bytesRead)break;offset+=r.bytesRead;}
  if(offset!==s.size)throw Error('FILE_CHANGED');
  return bytes.subarray(0,offset);
 }finally{await f.close();}
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length!==1)throw Error('USAGE: node scripts/local-history-report.mjs manifest.json');
 const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBounded(args[0])));
 if(manifest?.schema!=='ieum-local-inventory-manifest-v1')throw Error('SCHEMA');
 const input={universe:manifest.universe};
 for(const market of ['kr','us']){
  const f=manifest[market];if(f===undefined)continue;
  if(!f||typeof f.path!=='string'||typeof f.source!=='string'||!/^[a-f0-9]{64}$/.test(f.sha256??''))throw Error('MANIFEST_FILE');
  input[market]={bytes:await readBounded(f.path),source:f.source,sha256:f.sha256};
 }
 console.log(JSON.stringify(localInventoryReport(input),null,2));
}
main().catch(()=>{console.error('Local inventory input rejected. Check manifest, file size and readability.');process.exitCode=1;});
