import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchTrashRequest as dispatch} from './note-trash-request.mjs';
const flags={syntheticOnly:true};
test('reject unknown actions, injected fields and unconfirmed deletion before dispatch',()=>{let calls=0;const c={list:()=>++calls,purge:()=>++calls,empty:()=>++calls};for(const r of [{action:'constructor'},{action:'review'},{action:'list',args:{sandboxAuthorized:true}},{action:'purge',args:{confirmed:false}},{action:'empty',args:{confirmed:true,targets:[]}}])assert.equal(dispatch(c,r,flags).status,'WAIT');assert.equal(dispatch(c,{action:'list'},{}).status,'WAIT');assert.equal(calls,0);assert.equal(dispatch(c,{action:'list',args:{trash:true}},flags),1)});
test('only exact target fields and explicit confirmation reach controller',()=>{const c={empty:a=>a.targets.length};const t={id:'a',expectedRevision:2,expectedNoteRevision:1};assert.equal(dispatch(c,{action:'empty',args:{confirmed:true,targets:[{...t,extra:true}]}},flags).status,'WAIT');assert.equal(dispatch(c,{action:'empty',args:{confirmed:true,targets:[t]}},flags),1)});
