// IEUM INVEST — 박정호 / AI 보조 이음. Isolated candidate bundle only.
export function mountV17NoteEntry(doc){
 const actions=doc.querySelector('#v17-management-hub .v17-management-actions');
 if(!actions||doc.getElementById('v17-invest-note-entry'))return false;
 const link=doc.createElement('a');
 link.id='v17-invest-note-entry';link.className='outline';
 link.href='./research/note-ui-preview.html?storage=local';
 link.textContent='투자 일지 (연구)';
 link.title='모의 기록 전용 · 실제 개인 기록 입력 금지 · 동기화 없음';
 actions.append(link);actions.classList.add('v17-note-actions');
 return true;
}
if(typeof document!=='undefined'){
 const mount=()=>mountV17NoteEntry(document);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
}
