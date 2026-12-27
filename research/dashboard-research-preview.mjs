import {paintCollectionPreview} from './dashboard-collection-preview.mjs';
import {paintAnalysisPreview} from './dashboard-analysis-preview.mjs';
// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
// Explicit synthetic-only composition; no automatic startup or network access.
export function paintResearchPreview(doc,host,options={}){
 const enabled=options.preview===true&&options.synthetic===true;
 const flags={preview:enabled,synthetic:enabled};
 const collection=paintCollectionPreview(doc,options.collection,flags);
 const analysis=paintAnalysisPreview(doc,host,{...flags,technical:options.technical,horizon:options.horizon});
 return {collectionRendered:collection.rendered===true,...analysis,productionEnabled:false,delivery:false};
}
