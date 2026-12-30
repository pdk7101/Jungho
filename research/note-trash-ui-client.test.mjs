import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrashUIClient} from './note-trash-ui-client.mjs';
test('client blocks duplicate requests and unconfirmed deletion',async()=>{let release,calls=0;const c=createTrashUIClient({syntheticOnly:true,send:r=>{calls++;return new Promise(resolve=>{release=()=>resolve({status:'READY',request:r})})}});const pending=c.list({trash:true});assert.equal((await c.targets()).reason,'BUSY');assert.equal((await c.empty({confirmed:false})).reason,'CONFIRMATION');release();assert.deepEqual((await pending).request,{action:'list',args:{trash:true}});assert.equal(calls,1)});
test('transport failure releases lock and never claims success',async()=>{let calls=0;const c=createTrashUIClient({syntheticOnly:true,send:()=>{if(++calls===1)throw Error('test');return {status:'READY'}}});assert.equal((await c.targets()).reason,'TRANSPORT_FAILED');assert.equal((await c.targets()).status,'READY')});
