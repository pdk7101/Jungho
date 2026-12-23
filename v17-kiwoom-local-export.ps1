# V17 - local read-only Kiwoom daily export. Windows PowerShell 5.1.
# Run only from a PC/IP registered with Kiwoom. No orders or cloud writes.
param(
 [string]$ExpectedDate = '20261222',
 [ValidateRange(1,120)][int]$HistoryRows = 120,
 [string[]]$Symbols = @('329200','0167B0','469070','0131V0','455030','278530')
)
$ErrorActionPreference = 'Stop'
$targetDate = [datetime]::ParseExact($ExpectedDate,'yyyyMMdd',[Globalization.CultureInfo]::InvariantCulture)
$kst = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([datetime]::UtcNow,'Korea Standard Time')
if ($targetDate -ge $kst.Date -or $targetDate.DayOfWeek -in @('Saturday','Sunday')) {
 throw 'Use an already completed weekday, before today (KST).'
}
if ($Symbols.Count -lt 1 -or $Symbols.Count -gt 100 -or @($Symbols | Sort-Object -Unique).Count -ne $Symbols.Count) { throw 'Check symbol list.' }
foreach ($symbol in $Symbols) { if ($symbol -cnotmatch '^[0-9][0-9A-Z]{5}$') { throw 'Invalid symbol.' } }
function Get-Int([object]$Value,[bool]$IsPrice) {
 $s = [string]$Value
 if ($IsPrice) { if ($s -notmatch '^[+-]?[0-9]+$') { throw 'Invalid price' } }
 elseif ($s -notmatch '^[0-9]+$') { throw 'Invalid volume' }
 $n = [long]$s
 if ($IsPrice) { $n = [Math]::Abs($n); if ($n -lt 1) { throw 'Invalid price' } }
 if ($n -lt 0 -or $n -gt 9007199254740991) { throw 'Invalid value' }
 return $n
}
$rows = New-Object 'System.Collections.Generic.List[object]'
$failures = New-Object 'System.Collections.Generic.List[string]'
try {
 $a = Read-Host 'KIWOOM APP KEY' -AsSecureString
 $s = Read-Host 'KIWOOM APP SECRET' -AsSecureString
 $app = [System.Net.NetworkCredential]::new('', $a).Password
 $sec = [System.Net.NetworkCredential]::new('', $s).Password
 if ([string]::IsNullOrWhiteSpace($app) -or [string]::IsNullOrWhiteSpace($sec)) { throw 'Missing credentials' }
 $body = @{grant_type='client_credentials';appkey=$app;secretkey=$sec} | ConvertTo-Json -Compress
 try {
  $r = Invoke-RestMethod -Uri 'https://api.kiwoom.com/oauth2/token' -Method POST -ContentType 'application/json;charset=UTF-8' -Body $body -TimeoutSec 20 -MaximumRedirection 0 -ErrorAction Stop
 } catch { throw 'Kiwoom token network/HTTP failure. No credentials printed.' }
 if ($null -eq $r.return_code -or $r.return_code -ne 0 -or [string]::IsNullOrWhiteSpace([string]$r.token)) { throw 'Kiwoom token request rejected.' }
 Write-Host 'Token Issued: True'
 $headers = @{Authorization=('Bearer '+$r.token);'api-id'='ka11081'}
 foreach ($symbol in $Symbols) {
  $tmp = New-Object 'System.Collections.Generic.List[object]'
  try {
   $body = @{stk_cd=$symbol;base_dt=$ExpectedDate;upd_stkpc_tp='0'} | ConvertTo-Json -Compress
   $q = Invoke-RestMethod -Uri 'https://api.kiwoom.com/api/dostk/chart' -Method POST -ContentType 'application/json;charset=UTF-8' -Headers $headers -Body $body -TimeoutSec 20 -MaximumRedirection 0 -ErrorAction Stop
   if ($null -eq $q.return_code -or $q.return_code -ne 0 -or [string]$q.stk_cd -cne $symbol -or $null -eq $q.result_list) { throw 'Invalid provider response' }
   $list = @($q.result_list)
   if ($list.Count -lt 1 -or $list.Count -gt 1000) { throw 'Invalid list length' }
   $seen = @{}
   foreach ($x in $list) {
    $dt = [string]$x.dt
    if ($dt -notmatch '^\d{8}$') { throw 'Invalid date' }
    $d = [datetime]::ParseExact($dt,'yyyyMMdd',[Globalization.CultureInfo]::InvariantCulture)
    if ($d -gt $targetDate -or $d.DayOfWeek -in @('Saturday','Sunday') -or $seen.ContainsKey($dt)) { throw 'Invalid or duplicate date' }
    $seen[$dt] = $true
    $o=Get-Int $x.open_pric $true; $h=Get-Int $x.high_pric $true; $l=Get-Int $x.low_pric $true; $c=Get-Int $x.cur_prc $true; $v=Get-Int $x.trde_qty $false
    if ($h -lt [Math]::Max($o,$c) -or $l -gt [Math]::Min($o,$c) -or $h -lt $l) { throw 'Invalid bar' }
    $events = [string]$x.upd_stkpc_tp
    if ($events -notmatch '^[0-9]+(,[0-9]+)*'Kiwoom_ka11081_raw_candidate';verified=$false;signalEligible=$false})
   }
   if (-not $seen.ContainsKey($ExpectedDate)) { throw 'Missing requested date' }
   $selected = @($tmp | Sort-Object date -Descending | Select-Object -First $HistoryRows)
   foreach ($item in $selected) { $rows.Add($item) }
   Write-Host ($symbol+' rows: '+$selected.Count+' target close: '+$selected[0].close)
  } catch { $failures.Add($symbol); Write-Host ($symbol+' FAILED (no rows from this symbol exported)') }
  Start-Sleep -Milliseconds 500
 }
 if ($rows.Count -eq 0) { throw 'No valid data exported.' }
 $folder = [Environment]::GetFolderPath('DesktopDirectory')
 if (-not (Test-Path -LiteralPath $folder -PathType Container)) { throw 'Desktop folder unavailable.' }
 $path = Join-Path $folder ('V17-KIWOOM-'+$ExpectedDate+'-'+[guid]::NewGuid().ToString('N')+'.csv')
 $rows | Export-Csv -LiteralPath $path -NoTypeInformation -Encoding UTF8 -NoClobber
 Write-Host ('CSV: '+$path)
 Write-Host ('Valid symbols: '+($Symbols.Count-$failures.Count)+'/'+$Symbols.Count+'; rows: '+$rows.Count)
 Write-Host 'Candidate only. Do not import into production without verification.'
} finally {
 Remove-Variable a,s,app,sec,body,r,headers,q -ErrorAction SilentlyContinue
}
) { $events = 'unknown' }
    $tmp.Add([pscustomobject]@{symbol=$symbol;date=$dt;open=$o;high=$h;low=$l;close=$c;volume=$v;eventCodes=$events;source='Kiwoom_ka11081_raw_candidate';verified=$false;signalEligible=$false})
   }
   if (-not $seen.ContainsKey($ExpectedDate)) { throw 'Missing requested date' }
   $selected = @($tmp | Sort-Object date -Descending | Select-Object -First $HistoryRows)
   foreach ($item in $selected) { $rows.Add($item) }
   Write-Host ($symbol+' rows: '+$selected.Count+' target close: '+$selected[0].close)
  } catch { $failures.Add($symbol); Write-Host ($symbol+' FAILED (no rows from this symbol exported)') }
  Start-Sleep -Milliseconds 500
 }
 if ($rows.Count -eq 0) { throw 'No valid data exported.' }
 $folder = [Environment]::GetFolderPath('DesktopDirectory')
 if (-not (Test-Path -LiteralPath $folder -PathType Container)) { throw 'Desktop folder unavailable.' }
 $path = Join-Path $folder ('V17-KIWOOM-'+$ExpectedDate+'-'+[guid]::NewGuid().ToString('N')+'.csv')
 $rows | Export-Csv -LiteralPath $path -NoTypeInformation -Encoding UTF8 -NoClobber
 Write-Host ('CSV: '+$path)
 Write-Host ('Valid symbols: '+($Symbols.Count-$failures.Count)+'/'+$Symbols.Count+'; rows: '+$rows.Count)
 Write-Host 'Candidate only. Do not import into production without verification.'
} finally {
 Remove-Variable a,s,app,sec,body,r,headers,q -ErrorAction SilentlyContinue
}
