// Isolated Kiwoom diagnostic. Never return credentials, tokens, response bodies or raw error messages.
export async function probeKiwoomAuth(env, request = fetch) {
  if (!env.KIWOOM_APP_KEY || !env.KIWOOM_APP_SECRET) return {ok:false,stage:"missing_credentials"};
  let signal;
  try {
    signal=AbortSignal.timeout(10000);
  } catch {
    return {ok:false,stage:"timeout_setup_error"};
  }
  try {
    const response = await request("https://api.kiwoom.com/oauth2/token", {
      method:"POST",headers:{"Content-Type":"application/json;charset=UTF-8"},
      body:JSON.stringify({grant_type:"client_credentials",appkey:env.KIWOOM_APP_KEY,secretkey:env.KIWOOM_APP_SECRET}),
      redirect:"manual",signal
    });
    if (response.status>=300 && response.status<400) return {ok:false,stage:"upstream_redirect",httpStatus:response.status};
    const data=await response.json().catch(()=>null);
    const safeCode=Number.isSafeInteger(data?.return_code)?data.return_code:null;
    if (safeCode===null) return {ok:false,stage:"upstream_nonstandard_response",httpStatus:response.status};
    return {ok:response.ok && safeCode===0 && typeof data?.token==="string" && data.token.length>0,stage:"token",httpStatus:response.status,returnCode:safeCode};
  } catch(e) {
    return {ok:false,stage:signal.aborted||e?.name==="TimeoutError"||e?.name==="AbortError"?"upstream_timeout":"upstream_network_error"};
  }
}
