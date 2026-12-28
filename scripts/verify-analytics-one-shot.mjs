import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../portfolio-sync.js',import.meta.url),'utf8');
const src=source.replace(/\nmount\(\);\s*\}\)\(\);\s*$/, '\nwindow.test={mountAnalyticsCheck};\n})();');
assert.notEqual(src,source);
const token='synthetic-credential-not-real-00000000';
const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
const key='isa-portfolio-sync-config-v1';
const disconnect='isa-portfolio-sync-disconnected-v1';
const data={status:'ANALYTICS_ESTIMATE',reads:123,writes:4,windowId:'2026-12-29',queriedThrough:Date.parse('2026-12-29T01:00:00Z'),verified:false,executionAuthorized:false};
function fixture({origin='https://pdk7101.github.io',pathname='/Jungho/',search='?ieum-analytics-check=1',config={url,token},disconnected=false,session=false,reply,fail=false}={}){
 const calls=[], writes=[];
 const local=new Map(), temp=new Map();
 if(config)(session?temp:local).set(session?'isa-portfolio-sync-session-v1':key,JSON.stringify(config));
 if(disconnected)local.set(disconnect,'1');
 const storage=map=>({getItem:k=>map.get(k)??null,setItem:(...a)=>writes.push(a),removeItem:(...a)=>writes.push(a)});
 const panel={children:[],append(...items){this.children.push(...items)}}, settings={tagName:'DETAILS'};
 const window={};
 const context={window,location:{origin,pathname,search},document:{getElementById:()=>settings,createElement:()=>({setAttribute(){}})},localStorage:storage(local),sessionStorage:storage(temp),URL,URLSearchParams,AbortSignal,fetch:async(...args)=>{calls.push(args);if(fail)throw Error(token);if(reply)return reply(local);return {ok:true,status:200,json:async()=>({...data,secret:token})}}};
 vm.runInNewContext(src,context);
 window.test.mountAnalyticsCheck(panel);
 return {panel,settings,calls,writes,local,context};
}
let count=0;
function ok(){count++}
for(const options of [{search:''},{origin:'https://jungho-v17-preview.pages.dev'},{pathname:'/other/'},{search:'?ieum-analytics-check=0'}]){
 const f=fixture(options);assert.equal(f.panel.children.length,0);assert.equal(f.calls.length,0);ok();
}
for(const options of [{config:null},{config:{url:'https://wrong.workers.dev/sync',token}},{disconnected:true},{config:{url,token:'short'}}]){
 const f=fixture(options);await f.panel.children[0].onclick();assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);ok();
}
for(const session of [false,true]){
 const f=fixture({session});const [button,result]=f.panel.children;
 assert.equal(f.calls.length,0);assert.equal(f.settings.open,true);
 await Promise.all([button.onclick(),button.onclick()]);
 assert.equal(f.calls.length,1);assert.equal(button.disabled,true);
 const [target,options]=f.calls[0];assert.equal(target,'https://jungho-portfolio-sync.pdk7101.workers.dev/owner/analytics-diagnostic');
 assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,'Bearer '+token);assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.body,undefined);
 assert.match(result.textContent,/123행/);assert.match(result.textContent,/실행 승인 아님/);assert.ok(!result.textContent.includes(token));assert.equal(f.writes.length,0);ok();
}
for(const body of [{...data,verified:true},{...data,executionAuthorized:true},{...data,reads:-1},{...data,writes:'4'},{...data,windowId:'wrong'},{...data,queriedThrough:Infinity},{status:'UNKNOWN'}]){
 const f=fixture({reply:()=>({ok:true,status:200,json:async()=>body})});await f.panel.children[0].onclick();assert.match(f.panel.children[1].textContent,/미확인/);assert.equal(f.writes.length,0);ok();
}
for(const status of [401,403,404,503]){
 const f=fixture({reply:()=>({ok:false,status,json:async()=>{throw Error('unexpected')}})});await f.panel.children[0].onclick();assert.ok(!f.panel.children[1].textContent.includes(token));assert.equal(f.calls.length,1);assert.equal(f.writes.length,0);ok();
}
{const f=fixture({fail:true});await f.panel.children[0].onclick();assert.match(f.panel.children[1].textContent,/미확인/);assert.ok(!f.panel.children[1].textContent.includes(token));ok();}
{const f=fixture({reply:local=>{local.delete(key);return {ok:true,status:200,json:async()=>data}}});await f.panel.children[0].onclick();assert.match(f.panel.children[1].textContent,/결과 폐기/);assert.equal(f.writes.length,0);ok();}
for(const [reason,label] of Object.entries({CONFIG_OR_WINDOW:'환경설정',API_AUTH:'인증·권한',API_LIMIT:'호출 한도',API_HTTP:'HTTP 오류',API_JSON:'응답 형식',GRAPHQL_ERROR:'GraphQL',ACCOUNT_RESPONSE:'계정 응답',GROUP_RESPONSE:'그룹 응답',METRIC_RESPONSE:'사용량 수치',API_FETCH_FAILED:'Analytics API 호출 실패',NETWORK_OR_RUNTIME:'네트워크',UNCLASSIFIED:'미분류'})){
 const f=fixture({reply:()=>({ok:false,status:503,json:async()=>({status:'UNKNOWN',reason,executionAuthorized:false,secret:token})})});await f.panel.children[0].onclick();assert.ok(f.panel.children[1].textContent.includes(label));assert.match(f.panel.children[1].textContent,/실행 승인 아님/);assert.ok(!f.panel.children[1].textContent.includes(token));assert.equal(f.calls.length,1);assert.equal(f.writes.length,0);ok();
}
for(const body of [{status:'UNKNOWN',reason:token,executionAuthorized:false},{status:'UNKNOWN',reason:'__proto__',executionAuthorized:false},{status:'UNKNOWN',reason:'API_AUTH',executionAuthorized:true},null]){
 const f=fixture({reply:()=>({ok:false,status:503,json:async()=>body})});await f.panel.children[0].onclick();assert.equal(f.panel.children[1].textContent,'사용량 미확인 · 실행 승인 아님');assert.equal(f.writes.length,0);ok();
}
console.log(count+' diagnostic cases passed');
