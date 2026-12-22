// Isolated diagnostic. No order, DB, scheduled handler, or token output.
export async function probeKiwoomAuth(env, request = fetch) {
  if (!env.KIWOOM_APP_KEY || !env.KIWOOM_APP_SECRET) return {ok:false,stage:"missing_credentials"};
  try {
    const response = await request("https://api.kiwoom.com/oauth2/token", {
      method:"POST", headers:{"Content-Type":"application/json;charset=UTF-8"},
      body:JSON.stringify({grant_type:"client_credentials",appkey:env.KIWOOM_APP_KEY,secretkey:env.KIWOOM_APP_SECRET}),
      redirect:"error"
    });
    const data = await response.json().catch(()=>null);
    const code = data?.return_code;
    const safeCode = typeof code === "number" && Number.isSafeInteger(code) ? code : null;
    return {ok:response.ok && safeCode===0 && typeof data?.token==="string" && data.token.length>0,stage:"token",httpStatus:response.status,returnCode:safeCode};
  } catch { return {ok:false,stage:"network_or_response_error"}; }
}
