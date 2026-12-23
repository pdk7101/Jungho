import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createKRCapEngine} from '../kr-cap-engine-v17.mjs';
const html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8');
const legacy=html.slice(html.indexOf('function effectiveCap(id){'),html.indexOf('function capStop(id){'));
const valid=n=>n!==null&&n!==undefined&&String(n).trim()!==''&&Number.isFinite(Number(n))&&Number(n)>0;
const round5=n=>Math.floor(n/5)*5;
let count=0;
for(const capMode of ['ma','manual','both'])for(const manual of [9500,11000,null])for(const trend of [{ma5:10100,ma20:10000,maRising:true},{ma5:9900,ma20:10000,maRising:false},{ma5:10000,ma20:10000,maRising:false},{ma5:null,ma20:10000}])for(const ready of [true,false]){
 const settings={capMode,robotCap:manual,spaceCap:manual,solCap:manual};
 const byId=Object.fromEntries(['robot','space','sol'].map(id=>[id,{date:'20261127',trend}]));
 const verified=()=>ready;
 const old=new Function('settings','byId','verified','valid','round5',legacy+';return effectiveCap;')(settings,byId,verified,valid,round5);
 const next=createKRCapEngine({settings,byId,verified});
 for(const id of ['robot','space','sol','reit']){assert.deepEqual(next(id),old(id));count++;}
}
console.log('PASS '+count+' legacy cap parity comparisons');
