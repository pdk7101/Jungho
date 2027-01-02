// IEUM INVEST — 박정호 / AI 보조 이음. Reuse the existing journal UI without editing it.
// This is an in-memory candidate served only by the offline acceptance harness.
export function buildOwnerNotePreview(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('Owner preview anchor mismatch');source=source.replace(a,b)};
 const cut=(a,b,replacement)=>{const i=source.indexOf(a),j=source.indexOf(b,i+1);if(i<0||j<0)throw Error('Owner preview block mismatch');source=source.slice(0,i)+replacement+source.slice(j)};
 replace('</style>','[hidden]{display:none!important}</style>');
 replace('<p>연구 미리보기 · 모의 데이터 전용 · 새로고침 시 초기화 · 운영 연결 없음</p>','<p>소유자 인증 연구 미리보기 · 모의 기록 전용 · 운영 연결 없음</p><p><a href="../index.html">IEUM INVEST 돌아가기</a></p>');
 replace('</header><div class="filters">','</header><p id="owner-lock" role="status">개인 일지 인증 확인 중</p><p id="owner-usage" role="status" hidden></p><div id="owner-private" hidden inert><div class="filters">');
 replace('</div></section></div><footer>','</div></section></div></div><footer>');
 replace('<script type="module">','<script src="../portfolio-sync.js"></script><script type="module">');
 cut('import {mountBackupPanel}','const codes=', 'import {createResearchOwnerBrowserSession} from "./note-owner-browser-session.mjs";\n');
 cut('let notes=','const $=','');
 cut('let nextId=4,editing=null,trashMode=false;','const client=createNoteUIAdapter',`let nextId=4,editing=null,trashMode=false;
const localMode=true;let page=1;
const ownerSession=createResearchOwnerBrowserSession({win:window,syntheticOnly:true,fetchImpl:(url,options)=>{
 if(url!=='https://jungho-portfolio-sync.pdk7101.workers.dev/owner/notes-research')throw Error('SCOPE');
 // Loopback test relay only; no live Worker call.
 return fetch('/__owner-request',options);
},onUsage:level=>{
 const messages={normal:'',warning:'무료 사용량 70% 이상 · 불필요한 일지 사용을 줄여 주세요.',readOnly:'무료 사용량 85% 이상 · 일지 목록 및 상세 조회만 가능합니다.',stopped:'무료 사용량 95% 이상 · 클라우드 일지 사용을 일시 중지합니다.',unknown:'무료 사용량 확인 불가 · 클라우드 일지 사용을 일시 중지합니다.'};
 const el=$('owner-usage');el.textContent=messages[level];el.hidden=level==='normal';
 const limited=['readOnly','stopped','unknown'].includes(level);
 for(const id of ['save','remove','restore','purge','query'])$(id).disabled=limited;
 // Keep text already typed; the server independently enforces every action.
},onLock:()=>{
 $('owner-usage').hidden=true;renderVersion++;resetDraft();detail(null);$('query').value='';$('category').value='';
 $('list').replaceChildren();$('status').textContent='';$('owner-private').hidden=true;$('owner-private').inert=true;
 $('owner-lock').textContent='개인 일지 잠금 · 기존 연결 확인 후 다시 접속하세요.';
}});
const transport=createTrashUIClient({syntheticOnly:true,send:ownerSession.send});
`);
 replace("if(result.status!=='NOTE_LIST_READY'){detail(null);", "if(!ownerSession.isOpen())return; $('owner-private').hidden=false;$('owner-private').inert=false;$('owner-lock').textContent='소유자 인증 확인 · 연구용 기록';\n if(result.status!=='NOTE_LIST_READY'){detail(null);");
 replace("localMode?'모의 노트 저장 완료. 이 브라우저에 저장되었습니다.':'모의 노트 저장 완료. 새로고침하면 사라집니다.'","'모의 소유자 일지 저장 완료'");
 // The gated session cannot be re-opened in the same page; stale UI callbacks
 // are invalidated by renderVersion and denied responses after lock.
 replace("});render();\n</script>","});if(ownerSession.start())render();\n</script>");
 return source;
}


// Generate a separate owner page; existing research and local backup pages remain untouched.
export function buildProductionNotePage(source){
 source=buildOwnerNotePreview(source);
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error('Production page anchor mismatch: '+a);source=source.replace(a,b)};
 replace('IEUM INVEST NOTE 연구 미리보기','IEUM INVEST 투자 일지');
 replace('소유자 인증 연구 미리보기 · 모의 기록 전용 · 운영 연결 없음','개인 투자 일지 · 암호화 클라우드 저장');
 replace('박정호 · AI 보조 이음 | 실제 투자 기록 아님','박정호 · AI 보조 이음');
 replace('<h3>모의 노트 작성</h3>','<h3>투자 일지 작성</h3>');
 replace('관련 종목 (모의)','관련 종목 코드');
 replace('<select id="draftInstrument"><option value="">선택 안 함</option><option value="KR:KOSPI:000001">국내 모의 종목</option><option value="US:US:DEMO">미국 모의 ETF</option></select>','<input id="draftInstrument" maxlength="32" placeholder="예: KR:KOSPI:005930 또는 US:US:SCHD" style="width:100%">');
 replace('import {createResearchOwnerBrowserSession}', 'import {createProductionOwnerBrowserSession}');
 const begin=source.indexOf('const ownerSession=createResearchOwnerBrowserSession');
 // The import was replaced only once; now replace construction and loopback relay.
 if(begin<0)throw Error('Production session anchor');
 const end=source.indexOf('onUsage:level=>',begin);
 if(end<0)throw Error('Production usage anchor');
 source=source.slice(0,begin)+'const ownerSession=createProductionOwnerBrowserSession({win:window,onResume:new URLSearchParams(location.search).get(\'setup\')===\'1\'?undefined:()=>location.reload(),'+source.slice(end);
 replace('import {createTrashUIClient}', 'import {createProductionNoteUIClient}');
 replace('createTrashUIClient({syntheticOnly:true,send:ownerSession.send})','createProductionNoteUIClient({send:ownerSession.send})');
 replace('import {createNoteUIAdapter}', 'import {createProductionNoteUIAdapter}');
 replace('createNoteUIAdapter(transport,{syntheticOnly:true})','createProductionNoteUIAdapter(transport)');
 replace('소유자 인증 확인 · 연구용 기록','소유자 인증 확인 · 클라우드 기록');
 replace('},onLock:()=>{','},onLock:reason=>{');
 replace("$('owner-lock').textContent='개인 일지 잠금 · 기존 연결 확인 후 다시 접속하세요.';","$('owner-lock').textContent=reason==='background'?'개인 일지 보호 중 · 화면 복귀 시 자동 인증합니다.':'개인 일지 잠금 · 기존 연결 확인 후 다시 접속하세요.';");
 replace('모의 소유자 일지 저장 완료','투자 일지 저장 완료');
 replace('<p id="owner-lock" role="status">개인 일지 인증 확인 중</p>','<p id="owner-lock" role="status">개인 일지 인증 확인 중</p><p><a href="./note-owner.html">새로고침하여 동기화</a></p>');
 replace("['save','remove','restore','purge','query']","['save','remove','restore','purge','query','emptyTrash']");
 replace("for(const id of ['save','remove','restore','purge','query','emptyTrash'])$(id).disabled=limited;","for(const id of ['save','remove','restore','purge','query','emptyTrash'])$(id).disabled=limited; if(limited)$('query').value='';");
 replace("if(ownerSession.start())render();","if(new URLSearchParams(location.search).get('setup')==='1'){\n const button=document.createElement('button');button.type='button';button.textContent='최초 암호화 저장소 생성';\n $('owner-lock').textContent='최초 설정 전용 · 기존 연결 인증 사용';\n $('owner-lock').after(button);\n button.addEventListener('click',async()=>{\n  if(!confirm('개인 투자 일지 저장소를 최초 한 번 생성할까요?'))return;\n  button.disabled=true;\n  const result=await ownerSession.provisionOnce();\n  const reasons={AUTH:'기존 연결 인증 거부',AUTH_CHANGED:'인증 설정 변경',DISABLED:'운영 권한 잠금',PROVISION_DISABLED:'최초 생성 권한 잠금',FREE_JOURNAL_HOLD:'무료 사용량 보호',BLOCKED:'서버 내부 처리 차단',ORIGIN:'접속 주소 거부',PATH:'요청 경로 오류',CONTENT_TYPE:'요청 형식 오류',BODY:'요청 내용 오류',LIMIT:'요청 크기 초과',OWNER_SESSION_LOCKED:'연결 또는 응답 확인 실패'};\n  $('owner-lock').textContent=result.status==='NOTE_VAULT_PROVISIONED'&&result.storageAuthorized===true?'저장소 생성 완료 · 초기화 권한을 잠근 후 일반 화면으로 접속하세요.':'초기화 미확인 · '+(Object.hasOwn(reasons,result.reason)?reasons[result.reason]:'응답 확인 실패')+' · 재실행하지 말고 서버 상태를 확인하세요.';\n });\n}else if(ownerSession.start())render();");
 replace('<details open><summary>작성 도움말</summary><p id="draftHint"></p></details>','');
 replace("$('draftHint').textContent=hints[i]??'';",'');
 source=source.replace(/^const hints=.*;\n/m,'');
 return source.replaceAll('모의 ','').trimEnd()+'\n';
}
