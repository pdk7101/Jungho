// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
export function inspectDiscontinuity({previous,current,adjacentVerified,rateTolerance}={}){
 const wait=reason=>({status:'WAIT',reason,adjustmentVerified:false,orders:[]});
 if(adjacentVerified!==true||previous?.verified!==true||current?.verified!==true||!previous.symbol||previous.symbol!==current.symbol||!/^\d{8}$/.test(previous.date??'')||!/^\d{8}$/.test(current.date??'')||previous.date>=current.date)return wait('SESSION');
 if(![previous.close,current.close].every(x=>Number.isFinite(x)&&x>0)||!Number.isFinite(current.change)||!Number.isFinite(current.rate)||!Number.isFinite(rateTolerance)||rateTolerance<0)return wait('INPUT');
 const reference=current.close-current.change;if(reference<=0)return wait('REFERENCE');
 const rawRate=100*(current.close/previous.close-1),referenceRate=100*current.change/reference;
 if(Math.abs(referenceRate-current.rate)>rateTolerance)return wait('SOURCE_INCONSISTENT');
 const review=reference!==previous.close||Math.abs(rawRate-current.rate)>rateTolerance;
 return {status:review?'REVIEW_REQUIRED':'NO_DISCREPANCY',rawRate,referenceRate,reference,adjustmentVerified:false,backtestReady:false,orders:[]};
}
