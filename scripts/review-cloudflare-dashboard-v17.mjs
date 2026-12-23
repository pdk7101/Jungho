// Offline operator checklist: node scripts/review-cloudflare-dashboard-v17.mjs < reviewed.json
// Inputs remain local. Never supply secrets. Never outputs raw evidence.
import {reviewDashboardEvidence} from '../long-term-cloudflare-dashboard-review-v17.mjs';
const fail=()=>{console.log(JSON.stringify({status:'invalid_input',collectionAuthorization:false,actualNetworkRequests:0}));process.exitCode=2;};
if(process.argv.length!==2)fail();
else{
 try{
  const chunks=[];let bytes=0;
  for await(const chunk of process.stdin){bytes+=chunk.length;if(bytes>65536)throw Error('input size');chunks.push(chunk);}
  const v=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  // Use actual clock, never caller-supplied now, in operator mode; synthetic tests use pure function.
  const report=reviewDashboardEvidence({now:Date.now(),accountScope:v.accountScope,targetScopes:v.targetScopes,evidence:v.evidence});
  console.log(JSON.stringify(report,null,2));
  process.exitCode=report.status==='independent_review_pending'?0:2;
 }catch{fail();}
}
