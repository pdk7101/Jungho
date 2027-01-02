// IEUM INVEST — 박정호 / AI 보조 이음. Production journal entry.
export function mountV17NoteEntry(doc){
 const actions=doc.querySelector('#v17-management-hub .v17-management-actions');
 if(!actions||doc.getElementById('v17-invest-note-entry'))return false;
 const link=doc.createElement('a');
 link.id='v17-invest-note-entry';link.className='outline';
 link.href='./research/note-owner.html';
 link.textContent='투자 일지';
 link.title='개인 투자 일지 · 암호화 클라우드 저장';
 actions.append(link);actions.classList.add('v17-note-actions');
 return true;
}
if(typeof document!=='undefined'){
 const mount=()=>mountV17NoteEntry(document);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
}
