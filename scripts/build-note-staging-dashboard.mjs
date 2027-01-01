// Offline deterministic dashboard bundle for the isolated trial, not a deploy command.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
const actions=process.argv.includes('--actions');
const root=resolve(import.meta.dirname,'..'),entry=actions?'research/note-staging/action-router.mjs':'research/note-staging/worker.mjs';
const modules=new Map(),visiting=new Set(),parts=[];
const external=new Set();
const id=path=> '__ieum_module_'+modules.get(path);
function build(path){
 if(modules.has(path))return;
 if(visiting.has(path)||!(/^(research\/[^\s]+\.mjs|private-portfolio-sync-worker\.js)$/).test(path)||path.includes('..')||path.endsWith('.test.mjs'))throw Error('UNEXPECTED_MODULE: '+path);
 visiting.add(path);
 let source=readFileSync(resolve(root,path),'utf8').replace(/\r\n/g,'\n').trimEnd()+'\n';
 source=source.replace(/^import\s+(.+?)\s+from\s+['"]([^'"]+)['"];\s*$/gm,(_,binding,name)=>{
  if(name==='node:util'&&binding==='{isDeepStrictEqual}'){external.add("import {isDeepStrictEqual as __ieumDeepEqual} from 'node:util';");return 'const isDeepStrictEqual=__ieumDeepEqual;'}
  if(!name.startsWith('.'))throw Error('UNEXPECTED_IMPORT: '+name);
  const target=relative(root,resolve(root,dirname(path),name));build(target);
  if(/^\{[\w,\s]+\}$/.test(binding))return 'const '+binding+'='+id(target)+';';
  if(/^\w+$/.test(binding))return 'const '+binding+'='+id(target)+'.default;';
  throw Error('UNEXPECTED_BINDING');
 });
 const names=[];
 source=source.replace(/^export (async function|function|const) (\w+)/gm,(_,kind,name)=>{names.push(name);return kind+' '+name});
 source=source.replace(/^export default /gm,()=>{names.push('default:__default');return 'const __default='});
 if(/^\s*(?:import\s|export\s)/m.test(source))throw Error('UNTRANSFORMED_MODULE: '+path);
 modules.set(path,modules.size);visiting.delete(path);
 parts.push('// '+path+'\nconst '+id(path)+'=(()=>{\n'+source+'\nreturn {'+names.join(',')+'};\n})();');
}
build(entry);
const output='// GENERATED from checked-in IEUM INVEST staging sources. Do not edit.\n'+[...external].join('\n')+'\n'+parts.join('\n\n')+'\nexport default '+id(entry)+'.default;\n';
const target=resolve(root,actions?'research/note-staging-actions-dashboard.mjs':'research/note-staging-dashboard.mjs');
if(process.argv.includes('--check')){if(readFileSync(target,'utf8')!==output)throw Error('STALE_BUNDLE');}
else writeFileSync(target,output);
console.log('staging dashboard bundle: '+modules.size+' modules, '+Buffer.byteLength(output)+' bytes; not deployed');
