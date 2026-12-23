import assert from 'node:assert/strict';
import {krPairQuantities} from '../kr-pair-engine-v17.mjs';
import fs from 'node:fs/promises';
const html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf(" var known=states.robot!=='wait'");
const legacy=html.slice(start,html.indexOf('\n}\nfunction reitCount',start));
for(const robot of ['buy','stop','wait'])for(const space of ['buy','stop','wait'])for(const state of ['buy','stop','wait']){
 const states={robot,space},sol={state,reason:'test'},sources={};
 const old=new Function('states','solDailyEntry','sources',legacy)(states,()=>sol,sources);
 assert.deepEqual(krPairQuantities(states,sol,sources),old);
}
assert.throws(()=>krPairQuantities({robot:'invalid',space:'buy'},{state:'buy'}));
console.log('PASS 27 legacy pair parity cases and invalid input rejection');
