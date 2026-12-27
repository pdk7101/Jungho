import assert from 'node:assert/strict';
import {DEFAULT_CREDENTIAL_SCOPE,credentialConsentView as view,planCredentialConnect as plan} from './sync-credential-consent.mjs';
const ready={credentialsValid:true,sessionAvailable:true,persistentAvailable:true};
assert.equal(DEFAULT_CREDENTIAL_SCOPE,'session');
for(const recovery of ['missing','disconnected','unavailable','unsupported']){
  assert.equal(view({recovery}).scope,'session');
  const p=plan({...ready,recovery});
  assert.equal(p.ok,true);assert.equal(p.writeSession,true);
  assert.equal(p.writePersistent,false);assert.equal(p.requestPersistence,false);
  assert.equal(plan({...ready,recovery,scope:'remember'}).reason,'explicit-consent-required');
  assert.equal(plan({...ready,recovery,scope:'remember',explicitRemember:true}).writePersistent,true);
}
for(const recovery of ['existing','restored']){
  assert.equal(view({recovery}).scope,'remember');
  assert.equal(plan({...ready,recovery}).reason,'disconnect-remembered-first');
  assert.equal(plan({...ready,recovery,scope:'remember'}).reason,'preserve-existing');
}
assert.equal(plan({...ready,active:'remember'}).reason,'disconnect-remembered-first');
assert.equal(plan({...ready,active:'session'}).reason,'session-only');
assert.equal(plan({...ready,active:'session',scope:'remember',explicitRemember:true}).reason,'disconnect-session-first');
assert.equal(plan({...ready,sessionAvailable:false}).reason,'session-storage-unavailable');
assert.equal(plan({...ready,scope:'remember',explicitRemember:true,persistentAvailable:false}).reason,'persistent-storage-unavailable');
assert.equal(plan({...ready,credentialsValid:false}).reason,'invalid-credentials');
for(const bad of [{scope:'maybe'},{active:'maybe'},{recovery:'maybe'},{explicitRemember:'true',scope:'remember'}]){
  const p=plan({...ready,...bad});assert.equal(p.ok,false);assert.equal(p.writePersistent,false);
  assert.equal(p.requestPersistence,false);assert.equal(p.writeSession,false);
}
console.log('PASS: session default, explicit opt-in, legacy preservation, blocked storage and invalid-policy safety');
