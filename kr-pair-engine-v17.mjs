// Legacy pair quantity calculation, isolated from quote collection and UI.
export function krPairQuantities(states,sol,sources={}){
 if(!['buy','stop','wait'].includes(states?.robot)||!['buy','stop','wait'].includes(states?.space)||!['buy','stop','wait'].includes(sol?.state))throw new TypeError('Invalid decision state');
 var known=states.robot!=='wait'&&states.space!=='wait';
 var stopped=(states.robot==='stop'?1:0)+(states.space==='stop'?1:0);
 var needsSol=known&&stopped>0;
 // Four REIT shares only on a CONFIRMED SOL no-buy. Missing evidence => no forced increase.
 var reitQty=known?(needsSol&&sol.state==='stop'?4:stopped+1):1;
 var solQty=!known?null:!needsSol?0:sol.state==='buy'?1:sol.state==='stop'?0:null;
 return {known:known,robot:states.robot,space:states.space,stopped:known?stopped:null,
  reitQty:reitQty,solQty:solQty,solStatus:sol.state,solReason:sol.reason,solNeeded:needsSol,sources:sources};
}
