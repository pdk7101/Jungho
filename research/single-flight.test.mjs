import test from 'node:test';
import assert from 'node:assert/strict';
import {createSingleFlight} from './single-flight.mjs';
test('same key shares promise and one call',async()=>{const s=createSingleFlight();let n=0;const a=s.run('a',()=>++n),b=s.run('a',()=>++n);assert.equal(a,b);assert.deepEqual(await Promise.all([a,b]),[1,1]);assert.equal(n,1);assert.equal(s.size(),0);});
test('different keys independent',async()=>{const s=createSingleFlight();assert.deepEqual(await Promise.all([s.run('a',()=>1),s.run('b',()=>2)]),[1,2]);});
test('failure shared and retry possible',async()=>{const s=createSingleFlight();const a=s.run('a',()=>{throw Error('failure')});const b=s.run('a',()=>2);assert.equal(a,b);await assert.rejects(a,/failure/);assert.equal(await s.run('a',()=>3),3);});
test('bounded capacity still allows duplicate',async()=>{const s=createSingleFlight(1);let release;const a=s.run('a',()=>new Promise(r=>{release=r}));assert.equal(s.run('a',()=>2),a);await assert.rejects(s.run('b',()=>2),/capacity/);release(1);await a;assert.equal(await s.run('b',()=>2),2);});
test('invalid input',async()=>{const s=createSingleFlight();await assert.rejects(s.run('',()=>1));await assert.rejects(s.run('a',null));assert.throws(()=>createSingleFlight(0));});
test('separate instances not shared',async()=>{const a=createSingleFlight(),b=createSingleFlight();assert.deepEqual(await Promise.all([a.run('x',()=>1),b.run('x',()=>2)]),[1,2]);});
