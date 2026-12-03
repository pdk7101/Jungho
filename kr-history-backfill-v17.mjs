// Bounded initial history backfill; page 0 is collected by the existing scheduled task.
export function krBackfillPage({counts=null,completedPages=[],expected=null,attemptedPages=[]}={}){
 if(typeof expected!=='string'||!/^\d{8}$/.test(expected)||!counts||!Array.isArray(completedPages)||!Array.isArray(attemptedPages))return null;
 const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
 if(symbols.every(s=>Number.isInteger(counts[s])&&counts[s]>=40))return null;
 const pending=[1,2,3,4].filter(p=>!completedPages.includes(p));
 return pending.find(p=>!attemptedPages.includes(p))??pending[0]??null;
}
