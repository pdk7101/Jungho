// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// ONLY a closed, local SQLite backup. Never runs SQL dumps or uses network,
// Wrangler, credentials, live D1, private account tables or a production binding.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {dirname,basename,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateKRBar} from '../kr-history-store-v17.mjs';
const fail=reason=>{throw Error(reason);};
const validDay=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)).toISOString().slice(0,10).replaceAll('-','')===d;
const weekday=d=>validDay(d)&&![0,6].includes(new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').getUTCDay());
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const fields=['open','high','low','close','volume'];
function snapshot(p){
 const s=lstatSync(p,{bigint:true});
 if(!s.isFile()||s.nlink!==1n||s.size===0n||s.size>536870912n)fail('LOCAL_BACKUP_REQUIRED');
 for(const suffix of ['-wal','-shm','-journal'])if(existsSync(p+suffix))fail('BACKUP_NOT_CLOSED');
 return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':');
}
function outputPath(path){
 if(typeof path!=='string'||!path.trim())fail('NEW_PRIVATE_OUTPUT_REQUIRED');
 const absolute=resolve(path),p=join(realpathSync(dirname(absolute)),basename(absolute));
 if(existsSync(p))fail('NEW_PRIVATE_OUTPUT_REQUIRED');
 // Do not write raw prices or drafts inside a Git worktree.
 for(let d=dirname(p);;d=dirname(d)){if(existsSync(join(d,'.git')))fail('OUTPUT_OUTSIDE_GIT_REQUIRED');if(dirname(d)===d)break;}
 return p;
}
function verifyTable(db,table,cols){
 const r=db.prepare("SELECT type,sql FROM sqlite_schema WHERE name=?").all(table);
 if(r.length!==1||r[0].type!=='table'||!/^CREATE\s+TABLE\b/i.test(r[0].sql??''))fail('EXPECTED_PHYSICAL_PRICE_TABLE_REQUIRED');
 const fields=db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map(x=>x.name);
 if(!cols.every(x=>fields.includes(x)))fail('PRICE_SCHEMA_MISMATCH');
}
function normalizeUS(r,from,to){
 let q;try{q=JSON.parse(r.payload);}catch{fail('INVALID_US_PAYLOAD');}
 const source=q?.source,basis=q?.analysisVersion;
 if(q?.symbol!==r.symbol||q.currency!=='USD'||q.status!=='ready'||!weekday(q.date)||q.expectedDate!==q.date||!validDay(r.expected)||q.date>r.expected||
    !Array.isArray(q.bars)||q.bars.length!==40||
    !(basis===2&&['Alpaca SIP raw daily','Yahoo Finance 비공식 일봉'].includes(source)||basis===3&&source==='Alpaca SIP split daily'&&q.valuationSource==='Alpaca SIP raw daily'))fail('US_CACHE_NOT_REUSABLE');
 const bars=q.bars.map((b,i)=>{
  if(!weekday(b?.date)||b.date<from||b.date>to||i&&b.date<=q.bars[i-1].date||
     !fields.slice(0,4).every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||b.high<b.low||!Number.isSafeInteger(b.volume)||b.volume<0)fail('INVALID_US_PRICE_ROW');
  return {date:b.date,...Object.fromEntries(fields.map(k=>[k,b[k]]))};
 });
 if(bars.at(-1).date!==q.date||bars.at(-1).close!==q.close)fail('US_CACHE_CLOSE_MISMATCH');
 const safe={symbol:r.symbol,date:q.date,expectedDate:q.expectedDate,currency:'USD',status:'ready',close:q.close,source,analysisVersion:basis,bars};
 if(basis===3)safe.valuationSource='Alpaca SIP raw daily';
 return {symbol:r.symbol,expected:r.expected,payload:JSON.stringify(safe)};
}
export function exportLocalV17Prices({input,out,market,mode,symbols,from,to,capturedAt}={}){
 if(!['KR','US'].includes(market)||!['synthetic','historical'].includes(mode)||!Array.isArray(symbols)||!symbols.length||symbols.length>100||
    symbols.some(s=>typeof s!=='string'||!(market==='KR'?/^[0-9A-Z]{6}$/:/^[A-Z][A-Z0-9.-]{0,14}$/).test(s))||new Set(symbols).size!==symbols.length||
    !validDay(from)||!validDay(to)||from>to||!stamp(capturedAt)||Date.parse(capturedAt)>Date.now())fail('INVALID_EXPORT_SCOPE');
 const localCapture=new Intl.DateTimeFormat('sv-SE',{timeZone:market==='KR'?'Asia/Seoul':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(capturedAt)).replaceAll('-','');
 if(to>localCapture)fail('CAPTURE_SCOPE_CONFLICT');
 if(typeof input!=='string'||!input.trim())fail('LOCAL_BACKUP_REQUIRED');
 const original=resolve(input);if(!lstatSync(original).isFile())fail('LOCAL_BACKUP_REQUIRED');
 const p=realpathSync(original),before=snapshot(p),dest=outputPath(out);
 let db,rows;
 const marks=symbols.map(()=>'?').join(',');
 try{
  db=new DatabaseSync(p,{readOnly:true,allowExtension:false});
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
  if(market==='KR'){
   verifyTable(db,'kr_daily_history_v17',['symbol','trade_date',...fields]);
   rows=db.prepare("SELECT symbol,trade_date,open,high,low,close,volume FROM kr_daily_history_v17 WHERE symbol IN ("+marks+") AND trade_date BETWEEN ? AND ? ORDER BY symbol,trade_date LIMIT 20001").all(...symbols,from,to);
   if(rows.length>20000)fail('EXPORT_ROW_LIMIT');
   const keys=new Set();
   rows=rows.map(r=>{
    const b=validateKRBar({code:r.symbol,date:r.trade_date,...Object.fromEntries(fields.map(k=>[k,r[k]]))},to);
    const key=r.symbol+':'+r.trade_date;
    if(!b||keys.has(key)||!symbols.includes(r.symbol)||r.trade_date<from)fail('INVALID_KR_PRICE_ROW');keys.add(key);
    return {symbol:b.symbol,trade_date:b.date,...Object.fromEntries(fields.map(k=>[k,b[k]]))};
   });
  }else{
   verifyTable(db,'us_daily_v17',['symbol','expected','payload']);
   rows=db.prepare("SELECT symbol,expected,payload FROM us_daily_v17 WHERE symbol IN ("+marks+") AND expected<=? ORDER BY symbol LIMIT 101").all(...symbols,to);
   if(rows.length>100||new Set(rows.map(r=>r.symbol)).size!==rows.length)fail('EXPORT_ROW_LIMIT_OR_DUPLICATE');
   rows=rows.map(r=>normalizeUS(r,from,to));
  }
 }finally{db?.close();}
 if(snapshot(p)!==before)fail('BACKUP_CHANGED_DURING_READ');
 const bytes=Buffer.from(JSON.stringify(rows)+'\n');
 if(bytes.length>8388608)fail('EXPORT_BYTE_LIMIT');
 const manifest={format:market==='KR'?'KR_D1_EXPORT':'US_D1_EXPORT',market,dataMode:mode,sha256:createHash('sha256').update(bytes).digest('hex'),
  capturedAt,reviewed:false,scopeReviewed:false,evidenceRef:null,scope:{symbols:[...symbols],from,to},exportedAt:new Date().toISOString(),
  sourceProvenanceVerified:false,rightsVerified:false,adjustmentVerified:false,backtestReady:false};
 // New private directory only; never overwrite. Partial output is not a reviewed artifact.
 mkdirSync(dest,{mode:0o700});
 writeFileSync(join(dest,'prices.json'),bytes,{flag:'wx',mode:0o600});
 writeFileSync(join(dest,'manifest.draft.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
 return {status:'LOCAL_EXPORT_DRAFT',market,mode,records:rows.length,bars:market==='KR'?rows.length:rows.length*40,
  symbolsWithoutExport:symbols.filter(s=>!rows.some(r=>r.symbol===s)),sha256:manifest.sha256,
  reviewed:false,scopeReviewed:false,backtestReady:false,executionAuthorized:false,storageAuthorized:false,providerCalls:0,productionWrites:0};
}
function cli(args){
 const allowed=new Set(['input','out','market','mode','symbols','from','to','captured-at']);const o={};
 if(args.length!==16)fail('EXPLICIT_EXPORT_ARGUMENTS_REQUIRED');
 for(let i=0;i<args.length;i+=2){const k=args[i].slice(2);if(!args[i].startsWith('--')||!allowed.has(k)||Object.hasOwn(o,k)||!args[i+1])fail('INVALID_EXPORT_ARGUMENTS');o[k]=args[i+1];}
 return exportLocalV17Prices({...o,symbols:o.symbols.split(','),capturedAt:o['captured-at']});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(cli(process.argv.slice(2))));}
 catch{console.error('LOCAL_EXPORT_BLOCKED: check closed SQLite backup, explicit scope, private new directory and price schema. No live requests.');process.exitCode=1;}
}
