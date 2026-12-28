import {SIGNAL_COLORS} from './technical-direction.mjs';
// Preview only. No global CSS, existing chart semantics or runtime mounting.
export function technicalSignalView(result){
 const valid=result?.researchOnly===true&&result.evidenceStatus==='VERIFIED_INPUT'&&Object.hasOwn(SIGNAL_COLORS,result.direction);
 const direction=valid?result.direction:'UNAVAILABLE';
 const label=valid?({BUY:'매수',WAIT:'보류',STOP:'중지'})[direction]:'판단 불가 · 자료 미확인';
 return {direction,label,accent:valid?SIGNAL_COLORS[direction]:'#64748B',background:'#FFFFFF',foreground:'#172033',date:valid?result.date??null:null,researchOnly:true};
}
export function createTechnicalSignal(doc,result){
 const view=technicalSignalView(result),node=doc.createElement('span');
 node.textContent=view.label;
 node.style.cssText='display:inline-block;max-width:100%;white-space:normal;overflow-wrap:anywhere;box-sizing:border-box;padding:.25em .5em;border:1px solid #64748b;border-inline-start:5px solid '+view.accent+';background:'+view.background+';color:'+view.foreground+';border-radius:.25em;font-weight:600';
 node.dataset.researchTechnicalSignal=view.direction;
 return node;
}
