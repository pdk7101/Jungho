import {adaptKRX} from './history-krx-adapter.mjs';
import {inspectDiscontinuity} from './history-discontinuity.mjs';
export function compatibleReview({previous,current,symbol,previousDate,currentDate,sourceVerified,adjacentVerified,rateTolerance}={}){
 const wait=reason=>({status:'WAIT',reason,adjustmentVerified:false,backtestReady:false,orders:[]});
 if(sourceVerified!==true)return wait('SOURCE');
 const p=adaptKRX({row:previous,symbol,date:previousDate}),c=adaptKRX({row:current,symbol,date:currentDate});
 if(p.status!=='FIELDS_READY'||c.status!=='FIELDS_READY')return wait('FIELDS');
 return {...inspectDiscontinuity({previous:{...p,verified:true},current:{...c,verified:true},adjacentVerified,rateTolerance}),sharesChanged:p.shares!==c.shares,researchOnly:true,backtestReady:false};
}
