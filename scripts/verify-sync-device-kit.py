"""Check the new isolated manual-test delivery, not repeat prior browser CI."""
import hashlib,json,pathlib,subprocess,sys,urllib.request,urllib.error,zipfile,time
p=pathlib.Path(sys.argv[1]).resolve()
m=json.loads((p/'manifest.json').read_text())
for k,h in m['files'].items(): assert hashlib.sha256((p/k).read_bytes()).hexdigest()==h,k
with zipfile.ZipFile(p.parent/'IEUM_INVEST_sync_device_test.zip') as f:
 assert f.testzip() is None
 assert set(f.namelist())==set(m['files'])|{'manifest.json'}
 for n in f.namelist():assert f.read(n)==(p/n).read_bytes()
for n in ('fixture.js','diagnostic.js','portfolio-sync.test-only.js'):subprocess.run(['node','--check',str(p/n)],check=True)
subprocess.run(['node','--input-type=module','-e',"""
import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const c={window:{},Headers,Response};vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),c);
const f=c.window.IEUM_FIXTURE,q=c.window.fetch;
const r=await q(f.url,{method:'GET',headers:{Authorization:'Bearer '+f.token}});
const x=await r.json();assert.equal(x.revision,1);assert.equal(Object.keys(x.data).length,18);assert.equal(JSON.parse(x.data['isa-private-positions-v1']).sample.qty,2);
for(const [url,method,token] of [[f.url,'PUT',f.token],[f.url,'GET','wrong'],['https://example.com/','GET',f.token]])await assert.rejects(q(url,{method,headers:{Authorization:'Bearer '+token}}));
assert.equal(f.counts().get,1);assert.equal(f.counts().blocked,3);
console.log('PASS: mock GET exact fixture, wrong credential/PUT/external URL blocked');
""",str(p/'fixture.js')],check=True)
s=subprocess.Popen([sys.executable,str(p/'serve.py'),'--no-browser'],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
try:
 for _ in range(50):
  if s.poll() is not None:raise RuntimeError(s.stderr.read().decode())
  try:
   with urllib.request.urlopen('http://127.0.0.1:8765/',timeout=.3) as r:
    assert r.status==200;assert "connect-src 'none'" in r.headers['Content-Security-Policy'];assert "form-action 'none'" in r.headers['Content-Security-Policy'];assert r.read()==(p/'index.html').read_bytes()
   break
  except urllib.error.URLError:time.sleep(.1)
 else:raise RuntimeError('server not ready')
 for n in ('fixture.js','diagnostic.js','portfolio-sync.test-only.js','style.css'):
  with urllib.request.urlopen('http://127.0.0.1:8765/'+n) as r:assert r.read()==(p/n).read_bytes()
 for path,method,host,expected in [('/manifest.json','GET',None,404),('/serve.py','GET',None,404),('/','POST',None,405),('/','PUT',None,405),('/','GET','other.invalid',404)]:
  req=urllib.request.Request('http://127.0.0.1:8765/'+path.lstrip('/'),method=method,headers={'Host':host} if host else {})
  try:urllib.request.urlopen(req);raise AssertionError(path)
  except urllib.error.HTTPError as e:assert e.code==expected,(path,e.code)
 print('PASS: hashes, ZIP, syntax, isolated loopback server, CSP and route/method allowlist')
finally:s.terminate();s.wait(timeout=5)
