// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic SQLite save boundary.
import {DatabaseSync} from 'node:sqlite';
import {openNoteHistory} from './invest-note-history.mjs';
import {openTrashController} from './note-trash-controller.mjs';
import {installTrashWriteGuard} from './note-trash-guard.mjs';
import {saveLifecycleEdit} from './note-trash-atomic-edit.mjs';
import {createNoteListCache} from './note-trash-list-cache.mjs';
const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
export function openSyntheticNoteSession(db,{sandboxAuthorized,syntheticOnly}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)throw Error('SANDBOX_REQUIRED');
 const flags={sandboxAuthorized:true,syntheticOnly:true};
 const store=openNoteHistory(db,flags),controller=openTrashController(db,flags);
 installTrashWriteGuard(db,flags);
 const cache=createNoteListCache(db,flags);
 return Object.freeze({...controller,list:options=>cache.list(options),save(args){
 if(args&&Object.keys(args).length===3&&Object.hasOwn(args,'expectedLifecycleRevision')&&Object.hasOwn(args,'note')&&Object.hasOwn(args,'expectedRevision'))return saveLifecycleEdit(db,{...args,...flags});
 if(!args||Object.keys(args).length!==2||!Object.hasOwn(args,'note')||!Object.hasOwn(args,'expectedRevision')||db.isTransaction)return wait('INPUT');
 if(args.expectedRevision!==0)return wait('LIFECYCLE_REVISION_REQUIRED');
 return store.save(args.note,args.expectedRevision);
 }});
}
