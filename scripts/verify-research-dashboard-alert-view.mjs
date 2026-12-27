import assert from 'node:assert/strict';
import {paintResearchAlerts} from '../research/dashboard-alert-view.mjs';
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.textContent='';}
 append(n){n.parent=this;this.children.push(n);}
 remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
 querySelector(){return this.children.find(n=>n.dataset.researchCollectionAlerts==='true');}
 setAttribute(k,v){this.attributes[k]=v;}
}
const host=new Element('div'),original=new Element('p');original.textContent='국내 10/10';host.append(original);
const doc={getElementById:id=>id==='v17-close-readiness'?host:null,createElement:t=>new Element(t)};
const a={severity:'INFO',message:'wait',action:'review'},b={severity:'CRITICAL',message:'<img src=x onerror=alert(1)>',action:'hold'};
const result={mode:'RESEARCH_ONLY',productionEnabled:false,alerts:[a,b]};
const paint=(r=result,preview=true)=>paintResearchAlerts(doc,r,{preview});
assert.equal(paint(result,false).rendered,false);
assert.equal(host.children.length,1);
assert.equal(paint().count,2);
assert.equal(host.children[0],original);
assert.equal(host.children.length,2);
assert.equal(host.children[1].tag,'section');
assert.equal(host.children[1].attributes['aria-label'],'연구용 자료 수집 안내');
assert.ok(host.children[1].children[0].textContent.includes('실제 운영 알림 아님'));
assert.ok(host.children[1].children[1].textContent.includes(b.message));
assert.equal(host.children[1].children[1].children.length,0);
assert.equal(host.children[1].children[1].dataset.state,'waiting');
assert.equal(host.children[1].children[2].dataset.state,'ready');
assert.equal(paint().delivery,false);
assert.equal(host.children.length,2);
assert.equal(paint({...result,alerts:[]}).rendered,false);
assert.equal(host.children.length,1);
paint();assert.equal(paint(result,false).rendered,false);
assert.equal(host.children.length,1);
paint();assert.equal(paint({...result,productionEnabled:true}).rendered,false);
assert.equal(host.children.length,1);
assert.equal(paint({...result,alerts:[null,{severity:'UNKNOWN'}]}).rendered,false);
assert.equal(paintResearchAlerts(null,result,{preview:true}).rendered,false);
assert.equal(paintResearchAlerts({getElementById:()=>null},result,{preview:true}).rendered,false);
assert.equal(original.textContent,'국내 10/10');
console.log('PASS 24 synthetic alert view checks');
