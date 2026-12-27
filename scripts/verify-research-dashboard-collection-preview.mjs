import assert from 'node:assert/strict';
import {paintCollectionPreview} from '../research/dashboard-collection-preview.mjs';
class Element {
 constructor(){this.children=[];this.dataset={};this.textContent='';}
 append(n){n.parent=this;this.children.push(n);}
 remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
 querySelector(){return this.children.find(n=>n.dataset.researchCollectionAlerts==='true');}
 setAttribute(){}
}
const host=new Element(), original=new Element();host.append(original);
const doc={getElementById:id=>id==='v17-close-readiness'?host:null,createElement:()=>new Element()};
assert.equal(paintCollectionPreview(doc,{}, {preview:true}).rendered,false);
assert.equal(host.children.length,1);
const result=paintCollectionPreview(doc,{}, {preview:true,synthetic:true});
assert.equal(result.rendered,true);
assert.equal(result.delivery,false);
assert.equal(host.children[0],original);
assert.equal(host.children.length,2);
paintCollectionPreview(doc,{}, {preview:true,synthetic:true});
assert.equal(host.children.length,2);
paintCollectionPreview(doc,{}, {preview:false,synthetic:true});
assert.equal(host.children.length,1);
console.log('PASS collection preview integration checks');
