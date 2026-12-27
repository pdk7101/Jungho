// IEUM INVEST — Owner/author 박정호; AI assistant 이음.
// Pure policy for sync credential persistence. No keys, storage access, or network.
export const DEFAULT_CREDENTIAL_SCOPE = 'session';
const recoveryStates = new Set(['missing','disconnected','existing','restored','unavailable','unsupported']);
const scopes = new Set(['session','remember']);

// Present legacy saved connections without forcing any preference or migration.
export function credentialConsentView({active='none', recovery='missing'}={}) {
  if(!['none','session','remember'].includes(active)||!recoveryStates.has(recovery))
    return {state:'unknown',scope:null,canConnect:false};
  if(active==='remember'||recovery==='existing'||recovery==='restored')
    return {state:'existing',scope:'remember',canConnect:true};
  if(active==='session')return {state:'active-session',scope:'session',canConnect:true};
  return {state:recovery==='unavailable'?'recovery-unknown':'new',scope:DEFAULT_CREDENTIAL_SCOPE,canConnect:true};
}

// The caller must independently validate the credentials and complete recovery.
// A session selection never authorizes a persistent write or a persistence request.
// An existing remembered connection must be explicitly disconnected before switching
// to session-only, so a stale IndexedDB copy cannot silently re-enable the old mode.
export function planCredentialConnect({active='none',recovery='missing',scope=DEFAULT_CREDENTIAL_SCOPE,
  credentialsValid=false,sessionAvailable=false,persistentAvailable=false,explicitRemember=false}={}) {
  const deny=reason=>({ok:false,reason,writeSession:false,writePersistent:false,requestPersistence:false});
  const view=credentialConsentView({active,recovery});
  if(!view.canConnect||!scopes.has(scope))return deny('unknown-policy');
  if(credentialsValid!==true)return deny('invalid-credentials');
  if(scope==='session'){
    if(view.state==='existing')return deny('disconnect-remembered-first');
    if(sessionAvailable!==true)return deny('session-storage-unavailable');
    return {ok:true,reason:'session-only',writeSession:true,writePersistent:false,requestPersistence:false};
  }
  if(view.state==='active-session')return deny('disconnect-session-first');
  if(view.state!=='existing'&&explicitRemember!==true)return deny('explicit-consent-required');
  if(persistentAvailable!==true)return deny('persistent-storage-unavailable');
  return {ok:true,reason:view.state==='existing'?'preserve-existing':'explicit-opt-in',
    writeSession:false,writePersistent:true,requestPersistence:true};
}
