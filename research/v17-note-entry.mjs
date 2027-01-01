// IEUM INVEST — 박정호 / AI 보조 이음. Isolated candidate bundle only.
export function mountV17NoteEntry(doc){
 const actions=doc.querySelector('#v17-management-hub .v17-management-actions');
 if(!actions||doc.getElementById('v17-invest-note-entry'))return false;
 const link=doc.createElement('a');
 link.id='v17-invest-note-entry';link.className='outline';
 link.href='./research/note-ui-preview.html?storage=encrypted';
 link.textContent='투자 일지';
 link.title='연구 미리보기 · 암호화 모의 기록 · 이 브라우저에만 저장';
 actions.append(link);actions.classList.add('v17-note-actions');
 return true;
}
if(typeof document!=='undefined'){
 const mount=()=>mountV17NoteEntry(document);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
}
