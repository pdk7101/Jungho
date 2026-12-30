// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local research.
import {DatabaseSync} from 'node:sqlite';
export function installTrashWriteGuard(db,{sandboxAuthorized,syntheticOnly}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true||syntheticOnly!==true||db.isTransaction)throw Error('SANDBOX_REQUIRED');
 db.prepare('SELECT id,status FROM research_note_lifecycle LIMIT 0').all();
 db.exec(`BEGIN IMMEDIATE;
 CREATE TRIGGER IF NOT EXISTS research_note_trash_insert_guard BEFORE INSERT ON research_notes
 WHEN EXISTS(SELECT 1 FROM research_note_lifecycle WHERE id=NEW.id AND status<>'ACTIVE')
 BEGIN SELECT RAISE(ABORT,'NOTE_NOT_ACTIVE'); END;
 CREATE TRIGGER IF NOT EXISTS research_note_trash_update_guard BEFORE UPDATE ON research_notes
 WHEN EXISTS(SELECT 1 FROM research_note_lifecycle WHERE id=OLD.id AND status<>'ACTIVE')
 OR EXISTS(SELECT 1 FROM research_note_lifecycle WHERE id=NEW.id AND status<>'ACTIVE')
 BEGIN SELECT RAISE(ABORT,'NOTE_NOT_ACTIVE'); END;
 COMMIT;`);
 return {status:'TRASH_GUARD_READY',providerCalls:0,storageAuthorized:false};
}
