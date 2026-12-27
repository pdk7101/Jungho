"""Build a bounded, local manual device-test kit from the pinned consent candidate.
Owner: 박정호 (Park Jungho); AI development assistant: 이음.
No real account, provider API calls, or production deployment.
"""
import argparse, hashlib, json, pathlib, zipfile
PIN='fe933c19a3d9b619f91e9ab9460bb61e891df54a'
COMMIT='d06bbad4ec70138f264e35e88561967606bde27d'
ORIGIN="const deviceOrigin=()=>typeof location!=='undefined'&&['https://pdk7101.github.io','https://jungho-v17-preview.pages.dev'].includes(location.origin);"
TEST_ORIGIN="const deviceOrigin=()=>typeof location!=='undefined'&&location.origin==='http://127.0.0.1:8765';"
OLD_URL="https://jungho-portfolio-sync.pdk7101.workers.dev/sync"
TEST_URL="https://ieum-synthetic-only.invalid.workers.dev/sync"
TOKEN="synthetic-only-never-real-credential-123456"
CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"
HTML='''<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>IEUM INVEST | 기기 검증 전용</title><link rel="stylesheet" href="style.css">
<main><h1>IEUM INVEST</h1><h2>동기화 연결정보 저장 실기기 검증</h2><p class="warning">가상 자료 전용 · 실제 비밀키 입력 및 운영 계좌 연결 금지</p>
<p>이 화면은 운영 사이트와 분리되어 있으며 네트워크 요청을 차단합니다. 연결 주소와 비밀키는 가상값으로 고정되어 있습니다.</p>
<p>박정호 (개발·저작권) · 이음 (AI 개발 지원)</p>
<button id="fill" type="button">가상 연결값 채우기</button>
<div id="dashboard-settings"></div>
<section><h3>기기 저장 결과</h3><dl id="diagnostic" aria-live="polite"></dl></section>
<p>운영 주소의 실제 저장 정책 및 다른 프로그램 연계는 이 시험만으로 증명되지 않습니다. 브라우저를 완전히 종료 후 재실행하여 확인하세요.</p></main>
<script src="fixture.js"></script><script src="portfolio-sync.test-only.js"></script><script src="diagnostic.js"></script></html>'''
CSS='''*{box-sizing:border-box}body{font-family:system-ui,sans-serif;background:#fff;color:#243044;margin:0;line-height:1.55}main{max-width:660px;margin:auto;padding:20px}h1{color:#24548f;margin:0}h2{font-size:1.3rem}.warning{padding:12px;background:#fff2d7;color:#713d00;font-weight:700}section,details{border:1px solid #ced7e1;border-radius:8px;padding:12px;margin:16px 0}summary{cursor:pointer}label{display:block;margin:12px 0}input:not([type=checkbox]){width:100%;padding:8px}button{padding:9px;margin:4px 4px 4px 0;border:1px solid #a9b8c6;border-radius:5px;background:#f8fafc;color:#153a62;font-weight:600}button:focus-visible,input:focus-visible{outline:3px solid #24548f}.sub{font-size:.9rem}dt{font-weight:bold}dd{margin:0 0 8px}'''
DIAG='''(()=>{const by=id=>document.getElementById(id);const url=by('portfolio-sync-url'),token=by('portfolio-sync-token');
url.readOnly=true;token.readOnly=true;token.autocomplete='off';
const fill=()=>{url.value=window.IEUM_FIXTURE.url;token.value=window.IEUM_FIXTURE.token;};by('fill').onclick=fill;fill();
const yes=v=>v?'있음':'없음';
function read(s,k){try{return s.getItem(k)!==null}catch(_){return null}}
function state(v){return v===null?'저장소 확인 불가':yes(v)}
async function idb(){try{if(!indexedDB)return '지원 안 함';return await new Promise(resolve=>{let q=indexedDB.open('isa-sync-device-v1',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('connection'))q.result.createObjectStore('connection')};q.onerror=q.onblocked=()=>resolve('확인 불가');q.onsuccess=()=>{let db=q.result;let r=db.transaction('connection','readonly').objectStore('connection').get('current');r.onsuccess=()=>{let v=r.result;db.close();resolve(v?.disconnected?'해제 표식':v?.token===window.IEUM_FIXTURE.token?'가상 연결 저장됨':'없음')};r.onerror=()=>{db.close();resolve('확인 불가')}}})}catch(_){return '확인 불가'}}
let pending=false;
async function refresh(){if(pending)return;pending=true;try{let qty='없음';try{let x=JSON.parse(localStorage.getItem('isa-private-positions-v1'));if(x?.sample?.qty===2)qty='가상 수량 2 (정상)';else if(x)qty='예상과 다름'}catch(_){qty='확인 불가'}
let rows=[['이번 탭 임시 연결',state(read(sessionStorage,'isa-portfolio-sync-session-v1'))],['브라우저 저장 연결',state(read(localStorage,'isa-portfolio-sync-config-v1'))],['IndexedDB',await idb()],['가상 투자기록',qty],['차단된 요청',String(window.IEUM_FIXTURE.counts().blocked)]];
let d=by('diagnostic');d.replaceChildren();for(let [k,v] of rows){let a=document.createElement('dt'),b=document.createElement('dd');a.textContent=k;b.textContent=v;d.append(a,b)}}finally{pending=false}}
setInterval(refresh,1500);refresh();})();'''
SERVER='''"""Local loopback-only server, no external network or write endpoints."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser, threading
ROOT=Path(__file__).resolve().parent
CSP=__CSP__
FILES={'/':'index.html','/index.html':'index.html','/fixture.js':'fixture.js','/diagnostic.js':'diagnostic.js','/portfolio-sync.test-only.js':'portfolio-sync.test-only.js','/style.css':'style.css'}
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host')!='127.0.0.1:8765' or self.path not in FILES:
            self.send_error(404);return
        f=ROOT/FILES[self.path];data=f.read_bytes()
        typ={'html':'text/html; charset=utf-8','js':'text/javascript; charset=utf-8','css':'text/css; charset=utf-8'}[f.suffix[1:]]
        self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Content-Length',str(len(data)));self.send_header('Content-Security-Policy',CSP);self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(data)
    def do_POST(self):self.send_error(405)
    def do_PUT(self):self.send_error(405)
    def log_message(self,*args):pass
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',8765),Handler) as server:
        print('IEUM INVEST test: http://127.0.0.1:8765/  (Ctrl+C to stop)',flush=True)
        import sys
        if '--no-browser' not in sys.argv: threading.Timer(.3,lambda:webbrowser.open('http://127.0.0.1:8765/')).start()
        server.serve_forever()
'''.replace('__CSP__',repr(CSP))
README='''IEUM INVEST - 동기화 개선 후보 실기기 시험 키트
개발·저작권 박정호 / AI 개발 지원 이음
후보: d06bbad4ec70138f264e35e88561967606bde27d

1. 압축을 풉니다. Windows에 Python 3가 이미 설치되어 있으면 START_TEST.bat를 실행합니다.
   http://127.0.0.1:8765/ 를 Chrome 또는 Edge에서 직접 열어도 됩니다.
   설치되어 있지 않다면 새 유료 서비스나 프로그램을 구입하지 마세요. 실행 불가로 보고합니다.
2. 가상 연결값 채우기 → 동기화 패널 열기 → 기억 선택하지 않고 연결 → 클라우드 기록 가져오기.
   화면: 임시 연결, 브라우저 저장 연결 없음, 가상 수량 2.
3. 새로고침: 같은 탭에서 임시 연결 유지. 주소를 직접 입력한 독립 새 탭에서는 임시 연결 없음.
4. 기존 탭에서 연결 해제 → 가상 연결값 채우기 → 기억 선택 후 연결.
   브라우저 저장 연결 및 IndexedDB 가상 연결 저장됨 확인. 모든 브라우저 창 종료 후 같은 주소 재실행.
   기억 복구 여부를 실제 결과로 기록합니다. 브라우저의 세션 복원/종료 시 삭제 설정에 따라 달라질 수 있습니다.
5. 연결 해제 → 가상 수량 2 유지, 저장 연결 없음, IndexedDB 해제 표식 확인.
   실제 비밀키나 계좌 정보가 없는 이 화면의 결과만 전달합니다.
6. 서버 종료: 실행된 명령 창에서 Ctrl+C. 기존 운영 사이트의 설정/기록은 건드리지 않습니다.

주의: 운영 후보의 인증 로직을 재사용하지만 테스트용 2개 치환(주소와 허용 origin)이 있습니다.
실제 운영 origin의 기존 저장소 재사용, 완전한 대시보드 연계, Android/Safari/Samsung Internet 실제 시험은 별도 필요합니다.
모의 연결만 처리하며 외부 요청은 CSP와 fetch 대체 구현으로 차단합니다. 실제 시세/계좌/비밀키 없음.
브라우저별 별도 테스트 결과(PASS/FAIL/미검증), 재시작/복원 여부, 기록 유지 여부를 보내주세요.
'''
def build(source,dest):
    raw=source.read_bytes()
    assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==PIN,'Wrong candidate blob'
    src=raw.decode('utf-8')
    assert src.count(ORIGIN)==src.count(OLD_URL)==1
    patched=src.replace(ORIGIN,TEST_ORIGIN).replace(OLD_URL,TEST_URL)
    assert patched.replace(TEST_ORIGIN,ORIGIN).replace(TEST_URL,OLD_URL)==src
    import re
    keys=re.search(r'const KEYS=(\[.*?\]);',src).group(1)
    keys=json.loads(keys.replace("'",'"'))
    records=dict.fromkeys(keys);records[keys[0]]=json.dumps({'sample':{'qty':2}},separators=(',',':'))
    fixture=f"""(()=>{{'use strict';const url={json.dumps(TEST_URL)},token={json.dumps(TOKEN)},records={json.dumps(records)};let get=0,blocked=0;
window.IEUM_FIXTURE=Object.freeze({{url,token,counts:()=>({{get,blocked}})}});
window.fetch=async (input,opts={{}})=>{{const target=String(input),method=String(opts.method||'GET').toUpperCase();
if(target!==url||method!=='GET'||new Headers(opts.headers).get('Authorization')!=='Bearer '+token){{blocked++;throw new Error('Synthetic test: request blocked');}}
get++;return new Response(JSON.stringify({{revision:1,data:records}}),{{status:200,headers:{{'Content-Type':'application/json'}}}});}};
}})();"""
    files={'index.html':HTML,'style.css':CSS,'fixture.js':fixture,'diagnostic.js':DIAG,'portfolio-sync.test-only.js':patched,'serve.py':SERVER,'README.txt':README,'START_TEST.bat':'@echo off\r\ncd /d "%~dp0"\r\nwhere py >nul 2>nul\r\nif errorlevel 1 (python serve.py) else (py -3 serve.py)\r\npause\r\n'}
    dest.mkdir(parents=True,exist_ok=True)
    for k,v in files.items():(dest/k).write_bytes(v.encode('utf-8'))
    manifest={'candidate_commit':COMMIT,'original_git_blob':PIN,'test_only_changes':['deviceOrigin -> loopback only','SYNC_URL -> synthetic endpoint'],'files':{k:hashlib.sha256((dest/k).read_bytes()).hexdigest() for k in files}}
    (dest/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
    z=dest.parent/'IEUM_INVEST_sync_device_test.zip'
    with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as f:
        for name in sorted(set(files)|{'manifest.json'}):f.write(dest/name,name)
    print(z)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('dest',type=pathlib.Path);a=p.parse_args();build(a.source,a.dest)
