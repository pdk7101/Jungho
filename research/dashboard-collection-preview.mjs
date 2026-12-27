import {dashboardCollectionBridge} from './dashboard-collection-bridge.mjs';
import {paintResearchAlerts} from './dashboard-alert-view.mjs';
// Explicit synthetic preview only; no production data or delivery.
export function paintCollectionPreview(doc,input={},options={}){
 const enabled=options.preview===true&&options.synthetic===true;
 if(!enabled)return paintResearchAlerts(doc,null,{preview:false});
 return paintResearchAlerts(doc,dashboardCollectionBridge(input),{preview:true});
}
