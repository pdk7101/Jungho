// Bounded initial history backfill; page 0 is collected by the existing scheduled task.
export function krBackfillPage({counts=null,completedPages=[],expected=null}={}){
 if(typeof expected!=='string'||!/^\d{8}$/.test(expected)||!counts||!Array.isArray(completedPages))return null;
 const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
 if(symbols.every(s=>Number.isInteger(counts[s])&&counts[s]>=40))return null;
 return [1,2,3,4].find(p=>!completedPages.includes(p))??null;
}
