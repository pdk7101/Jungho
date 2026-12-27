"""Run the new Windows-only launcher against its local HTTP contract.
Uses Python solely on the development runner, never on the owner's PC.
"""
import hashlib,json,os,pathlib,subprocess,sys,time,urllib.error,urllib.request,zipfile
p=pathlib.Path(sys.argv[1]).resolve()
m=json.loads((p/'manifest.json').read_text())
with zipfile.ZipFile(p.parent/'IEUM_INVEST_sync_device_test_Windows.zip') as z:
 assert z.testzip() is None
 assert set(z.namelist())==set(m['files'])|{'manifest.json'}
 for n,h in m['files'].items():
  assert z.read(n)==(p/n).read_bytes()
  assert hashlib.sha256(z.read(n)).hexdigest()==h
if os.name!='nt':raise RuntimeError('Windows runner required for actual launcher test')
env={**os.environ,'IEUM_TEST_NO_BROWSER':'1'}
with open(p.parent/'windows-launch.log','wb') as log:
 s=subprocess.Popen(['cmd.exe','/d','/c','START_TEST.bat'],cwd=p,env=env,stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT)
 try:
  for _ in range(60):
   if s.poll() is not None:raise RuntimeError('Launcher exited')
   try:
    with urllib.request.urlopen('http://127.0.0.1:8765/',timeout=.5) as r:
     assert r.status==200
     assert "connect-src 'none'" in r.headers['Content-Security-Policy']
     assert "form-action 'none'" in r.headers['Content-Security-Policy']
     assert r.read()==(p/'index.html').read_bytes()
    break
   except urllib.error.URLError:time.sleep(.25)
  else:raise RuntimeError('Launcher HTTP service unavailable')
  for n in ('fixture.js','diagnostic.js','portfolio-sync.test-only.js','style.css'):
   with urllib.request.urlopen('http://127.0.0.1:8765/'+n,timeout=5) as r:assert r.read()==(p/n).read_bytes()
  for path,method,host,expected in [('/manifest.json','GET',None,404),('/serve.py','GET',None,404),('/','POST',None,405),('/','PUT',None,405),('/','GET','other.invalid',404)]:
   req=urllib.request.Request('http://127.0.0.1:8765'+path,method=method,headers={'Host':host} if host else {})
   try:urllib.request.urlopen(req,timeout=5);raise AssertionError(path)
   except urllib.error.HTTPError as e:assert e.code==expected,(path,e.code)
  print('PASS: Windows built-in PowerShell batch launcher, local HTTP, CSP, route/method restrictions')
 finally:
  subprocess.run(['taskkill','/PID',str(s.pid),'/T','/F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=False)
  s.wait(timeout=10)
if (p.parent/'windows-launch.log').exists():print((p.parent/'windows-launch.log').read_text(errors='replace')[:1500])
