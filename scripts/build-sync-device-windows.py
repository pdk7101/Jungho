"""Build Windows built-in PowerShell launcher from verified prior manual kit.
No Python installation on the user's PC. No change to browser security or execution policy.
"""
import hashlib,json,pathlib,sys,zipfile
CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"
PS=r"""
$ErrorActionPreference='Stop';
$root=(Get-Location).Path;
$crlf=[string][char]13+[char]10;
$ascii=[System.Text.Encoding]::ASCII;
$routes=@{'/'='index.html';'/index.html'='index.html';'/style.css'='style.css';'/fixture.js'='fixture.js';'/portfolio-sync.test-only.js'='portfolio-sync.test-only.js';'/diagnostic.js'='diagnostic.js'};
$types=@{'.html'='text/html; charset=utf-8';'.js'='text/javascript; charset=utf-8';'.css'='text/css; charset=utf-8'};
$csp='__CSP__';
$listener=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,8765);
$listener.Start();
try {
 Write-Host 'IEUM INVEST test: http://127.0.0.1:8765/ (close window to stop)';
 if ($env:IEUM_TEST_NO_BROWSER -ne '1') { try { Start-Process 'http://127.0.0.1:8765/' } catch { Write-Host 'Open the URL shown above in your browser.' } };
 while ($true) {
  $client=$listener.AcceptTcpClient();
  try {
   $client.ReceiveTimeout=2500; $client.SendTimeout=2500;
   $stream=$client.GetStream();
   $header=[System.IO.MemoryStream]::new();
   $tail=0; $complete=$false;
   while ($header.Length -lt 8192) {
    $b=$stream.ReadByte(); if ($b -lt 0) { break };
    $header.WriteByte([byte]$b);
    if (($tail -eq 0 -or $tail -eq 2) -and $b -eq 13) { $tail++ } elseif (($tail -eq 1 -or $tail -eq 3) -and $b -eq 10) { $tail++; if ($tail -eq 4) { $complete=$true; break } } else { $tail=0 };
   };
   if (-not $complete) { continue };
   $lines=$ascii.GetString($header.ToArray()) -split '\r\n';
   $request=$lines[0] -split ' ';
   $hosts=@($lines | Where-Object { $_ -match '^Host\s*:' });
   $code='400 Bad Request'; $type='text/plain; charset=utf-8'; $data=$ascii.GetBytes('Bad Request');
   if ($request.Count -eq 3 -and $request[2] -match '^HTTP/1\.[01]$') {
    if ($request[0] -cne 'GET') { $code='405 Method Not Allowed';$data=$ascii.GetBytes('Method Not Allowed') }
    elseif ($hosts.Count -ne 1 -or $hosts[0] -notmatch '^Host:\s*127\.0\.0\.1:8765\s*$' -or -not $routes.ContainsKey($request[1])) { $code='404 Not Found';$data=$ascii.GetBytes('Not Found') }
    else {
     $name=$routes[$request[1]]; $file=[System.IO.Path]::Combine($root,$name);
     $data=[System.IO.File]::ReadAllBytes($file); $type=$types[[System.IO.Path]::GetExtension($name)]; $code='200 OK';
    };
   };
   $response='HTTP/1.1 '+$code+$crlf+'Content-Type: '+$type+$crlf+'Content-Length: '+$data.Length+$crlf+'Content-Security-Policy: '+$csp+$crlf+'Cache-Control: no-store'+$crlf+'X-Content-Type-Options: nosniff'+$crlf+'Connection: close'+$crlf+$crlf;
   $bytes=$ascii.GetBytes($response);$stream.Write($bytes,0,$bytes.Length);$stream.Write($data,0,$data.Length);
  } catch { } finally { $client.Close() };
 };
} finally { $listener.Stop() };
""".replace('__CSP__',CSP.replace("'","''"))
def build(src,dest):
    old=json.loads((src/'manifest.json').read_text())
    for n,h in old['files'].items():assert hashlib.sha256((src/n).read_bytes()).hexdigest()==h
    dest.mkdir(parents=True,exist_ok=True)
    unchanged=('index.html','style.css','fixture.js','diagnostic.js','portfolio-sync.test-only.js')
    files={n:(src/n).read_bytes() for n in unchanged}
    # All PowerShell logic runs as an ordinary command. No policy flags or admin elevation.
    command=' '.join(x.strip() for x in PS.splitlines() if x.strip())
    assert '"' not in command and '%' not in command and len(command)<7000
    bat='@echo off\r\nsetlocal DisableDelayedExpansion\r\ncd /d "%~dp0"\r\n"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -Command "'+command+'"\r\nif errorlevel 1 echo Unable to open local test. Do not change security settings.\r\npause\r\n'
    files['START_TEST.bat']=bat.encode('ascii')
    readme=(src/'README.txt').read_text(encoding='utf-8').replace('1. 압축을 풉니다. Windows에 Python 3가 이미 설치되어 있으면 START_TEST.bat를 실행합니다.','1. 압축을 풉니다. START_TEST.bat를 더블클릭합니다. Windows 기본 PowerShell을 사용하며 Python 설치가 필요 없습니다.').replace('   설치되어 있지 않다면 새 유료 서비스나 프로그램을 구입하지 마세요. 실행 불가로 보고합니다.','   Windows 보안 정책으로 실행이 제한되면 설정을 바꾸지 말고 실행 불가로 알려주세요.')
    files['README.txt']=readme.encode('utf-8')
    for n,content in files.items():(dest/n).write_bytes(content)
    new={**old,'launcher':'Windows PowerShell (built-in); no installation; loopback only','files':{n:hashlib.sha256(content).hexdigest() for n,content in files.items()}}
    (dest/'manifest.json').write_text(json.dumps(new,indent=2),encoding='utf-8')
    z=dest.parent/'IEUM_INVEST_sync_device_test_Windows.zip'
    with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as f:
        for n in sorted(set(files)|{'manifest.json'}):f.write(dest/n,n)
    print(z)
if __name__=='__main__':build(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
