import assert from 'node:assert/strict';
import {reviewProductionVaultConfiguration as review} from '../research/note-cloud/production-storage-config.mjs';
const key='ab'.repeat(32),env={IEUM_NOTE_PRODUCTION_ENABLED:'true',IEUM_NOTE_STORAGE_ENABLED:'true',IEUM_NOTE_FREE_PLAN_CONFIRMED:'true',IEUM_NOTE_VAULT_OWNER:'owner-fixture',IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:'c'.repeat(64),DB:{prepare(){throw Error('no DB access')},batch(){throw Error('no DB access')}}};
assert.deepEqual(review(env),{ready:true,storageAuthorized:false});
for(const flag of ['IEUM_NOTE_PRODUCTION_ENABLED','IEUM_NOTE_STORAGE_ENABLED','IEUM_NOTE_FREE_PLAN_CONFIRMED'])assert.equal(review({...env,[flag]:'false'}).ready,false);
for(const patch of [{DB:null},{IEUM_NOTE_VAULT_KEY_HEX:'bad'},{IEUM_NOTE_VAULT_OWNER:'bad owner'},{PORTFOLIO_SYNC_TOKEN:key},{CF_ANALYTICS_TOKEN:key.toUpperCase()},{KIWOOM_APP_SECRET:Buffer.from(key,'hex').toString('base64')},{IEUM_NOTE_VAULT_OWNER:key}])assert.deepEqual(review({...env,...patch}),{ready:false,storageAuthorized:false});
assert.equal(review(null).ready,false);
console.log('PASS production storage configuration gate');
