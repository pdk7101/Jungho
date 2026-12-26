import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewFeature} from './feature-entitlement.mjs';
for(const f of ['technical-analysis','decision-explanation','exit-review','portfolio-basic','education-basic','discovery-basic']) test('free '+f,()=>assert.deepEqual(reviewFeature(f),{eligible:true,reason:'free-core',requiresQuota:true,paidActive:false}));
for(const f of ['intraday','advanced-backtest','advanced-report','premium-ai','discovery-expanded']) test('disabled '+f,()=>assert.equal(reviewFeature(f,'paid').eligible,false));
for(const f of [null,undefined,'unknown','constructor',{}]) test('unknown '+String(f),()=>assert.equal(reviewFeature(f).eligible,false));
