// Local owner-only command. Input JSON via stdin, read token via environment only.
// --observe: two read-only requests at most; --prepare: no network.
// No token printing, environment mutation, secret upload, or Worker deployment.
import {observeWithReadOnlyToken,prepareHistoryOperationBudget} from '../long-term-cloudflare-history-bridge-v17.mjs';
const fail=()=>({status:'blocked',reason:'invalid_input',collectionAuthorization:false});
let result;
try{
 const mode=process.argv[2];if(process.argv.length!==3||!['--observe','--prepare'].includes(mode))throw Error('mode');
 const chunks=[];let bytes=0;
 for await(const chunk of process.stdin){bytes+=chunk.length;if(bytes>131072)throw Error('size');chunks.push(chunk);}
 const input=JSON.parse(Buffer.concat(chunks).toString('utf8')),now=Date.now();
 result=mode==='--observe'?await observeWithReadOnlyToken({config:input.config,permission:input.permission,now,token:process.env.V17_CLOUDFLARE_READ_TOKEN}):prepareHistoryOperationBudget({meterInput:input.meterInput,grant:input.grant,now});
}catch{result=fail();}
console.log(JSON.stringify(result,null,2));
if(result.status==='blocked')process.exitCode=2;
