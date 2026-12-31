// IEUM INVEST — 박정호 / AI assistance 이음
// Pure synthetic planning experiment. No storage, authorization or encryption.
export function changedPages(before, after) {
 if (![before,after].every(x=>Array.isArray(x)&&x.length<=50&&x.every(p=>typeof p==='string'))) throw new Error('INVALID_PAGES');
 const write=[], remove=[];
 for(let i=0;i<after.length;i++) if(before[i]!==after[i]) write.push(i+1);
 for(let i=after.length;i<before.length;i++) remove.push(i+1);
 return {write,remove,unchanged:after.length-write.length};
}
