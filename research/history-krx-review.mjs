import {extractKRXFields} from './history-krx-fields.mjs';
import {inspectDiscontinuity} from './history-discontinuity.mjs';
export function reviewKRX({previous,current,symbol,previousDate,currentDate,sourceVerified,adjacentVerified,rateTolerance}={}){
 const wait=reason=>({status:'WAIT',reason,adjustmentVerified:false,orders:[]});
 if(sourceVerified!==true)return wait('SOURCE');
 const p=extractKRXFields({row:previous,symbol,date:previousDate}),c=extractKRXFields({row:current,symbol,date:currentDate});
 if(p.status!=='FIELDS_READY'||c.status!=='FIELDS_READY')return wait('FIELDS');
 const result=inspectDiscontinuity({previous:{...p,verified:true},current:{...c,verified:true},adjacentVerified,rateTolerance});
 return {...result,sharesChanged:p.shares!==c.shares,researchOnly:true,backtestReady:false};
}
