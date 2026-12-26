// Owner: 박정호. AI assistant: 이음.
// Explicit evidence only; this function does not establish a provider license.
export function reviewPreviewRights(input){
 const deny=reason=>({allowed:false,reason});
 if(!input||input.scope!=='owner-private')return deny('scope-unconfirmed');
 if(!Array.isArray(input.sources)||!input.sources.length)return deny('sources-unconfirmed');
 for(const source of input.sources){
  if(!source||typeof source.provider!=='string'||!source.provider.trim()||typeof source.evidenceRef!=='string'||!source.evidenceRef.trim()||source.personalAnalysisAllowed!==true||source.current!==true)return deny('rights-unconfirmed');
 }
 return {allowed:true,reason:'private-analysis-evidence-present'};
}
