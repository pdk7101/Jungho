// IEUM INVEST — 박정호 / AI assistance 이음. Local research only.
import {openNoteStore} from './invest-note-store.mjs';
export function openNoteHistory(db,{sandboxAuthorized=false}={}){
 const store=openNoteStore(db,{sandboxAuthorized});
 db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS research_note_history(id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(id,revision)) STRICT;
 INSERT OR IGNORE INTO research_note_history SELECT id,revision,payload FROM research_notes;
 CREATE TRIGGER IF NOT EXISTS research_note_history_insert AFTER INSERT ON research_notes BEGIN INSERT INTO research_note_history VALUES(NEW.id,NEW.revision,NEW.payload); END;
 CREATE TRIGGER IF NOT EXISTS research_note_history_update AFTER UPDATE ON research_notes BEGIN INSERT INTO research_note_history VALUES(NEW.id,NEW.revision,NEW.payload); END;
 COMMIT;`);
 function history(id){
 const locked={providerCalls:0,storageAuthorized:false};
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id))return {...locked,status:'WAIT'};
 try{const rows=db.prepare('SELECT revision,payload FROM research_note_history WHERE id=? ORDER BY revision LIMIT 1001').all(id);
 if(rows.length>1000)return {...locked,status:'WAIT',reason:'HISTORY_LIMIT'};
 return {...locked,status:'LOCAL_NOTE_HISTORY',versions:rows.map(r=>({revision:r.revision,note:JSON.parse(r.payload)}))};
 }catch{return {...locked,status:'WAIT',reason:'READ_BLOCKED'}}
 }
 return {...store,history};
}
