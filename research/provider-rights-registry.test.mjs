import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewProviderRight as review} from './provider-rights-registry.mjs';
const now=new Date('2026-12-26T00:00:00Z');
const r={provider:'synthetic',scope:'personal-analysis',allowed:true,reviewed:true,evidenceRef:'fixture-only',validFrom:'2026-12-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'};
test('reviewed personal scope',()=>assert.equal(review([r],r.provider,r.scope,now).allowed,true));
for(const scope of ['automated-collection','storage','derived-data','redistribution','commercial-use'])test('no implied '+scope,()=>assert.equal(review([r],r.provider,scope,now).allowed,false));
for(const patch of [{reviewed:false},{allowed:false},{evidenceRef:''},{validUntil:'2026-12-26T00:00:00Z'},{validFrom:'2027-01-01T00:00:00Z'}])test(JSON.stringify(patch),()=>assert.equal(review([{...r,...patch}],r.provider,r.scope,now).allowed,false));
test('duplicate evidence denied',()=>assert.equal(review([r,r],r.provider,r.scope,now).allowed,false));
