import {paintTechnicalPreview} from './dashboard-technical-preview.mjs';
import {paintHorizonPreview} from './dashboard-horizon-preview.mjs';
// Shared explicit synthetic preview gate. Never enables production decisions.
export function paintAnalysisPreview(doc,host,options={}){
 const enabled=options.preview===true&&options.synthetic===true;
 const technical=paintTechnicalPreview(doc,host,{...options.technical,preview:enabled});
 const horizon=paintHorizonPreview(doc,{preview:enabled,synthetic:enabled,input:options.horizon});
 return {technicalRendered:technical.rendered===true,horizonRendered:horizon===true,analysisReady:false,orderAuthorized:false,orders:[]};
}
