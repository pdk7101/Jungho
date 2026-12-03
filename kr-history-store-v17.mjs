// Isolated KR daily history storage. No portfolio or order writes.
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
export function validateKRBar(row,expected){
 if(!row||typeof expected!=='string'||!/^\d{8}$/.test(expected)||!/^\d{8}$/.test(row.date)||row.date>expected||!/^\d{8}$/.test(String(row.date)))return null;
 const iso=row.date.slice(0,4)+'-'+row.date.slice(4,6)+'-'+row.date.slice(6,8);
 const d=new Date(iso+'T00:00:00Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==iso||[0,6].includes(d.getUTCDay()))return null;
 if(typeof row.code!=='string'||!/^[0-9A-Z]{6}$/.test(row.code)||![row.open,row.high,row.low,row.close].every(positive)||row.high<Math.max(row.open,row.close)||row.low>Math.min(row.open,row.close)||row.low>row.high||!Number.isSafeInteger(row.volume)||row.volume<0)return null;
 return {symbol:row.code,date:row.date,open:row.open,high:row.high,low:row.low,close:row.close,volume:row.volume};
}
export async function storeKRHistory(db,rows,expected){
 if(!Array.isArray(rows)||rows.length>2000)throw new TypeError('Invalid history batch');
 const unique=new Map(),conflicts=new Set();
 for(const row of rows){const b=validateKRBar(row,expected);if(!b)continue;const k=b.symbol+':'+b.date;if(unique.has(k)&&JSON.stringify(unique.get(k))!==JSON.stringify(b))conflicts.add(k);else unique.set(k,b);}
 for(const k of conflicts)unique.delete(k);
 await db.prepare('CREATE TABLE IF NOT EXISTS kr_daily_history_v17 (symbol TEXT NOT NULL, trade_date TEXT NOT NULL, open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume INTEGER NOT NULL, PRIMARY KEY(symbol,trade_date))').run();
 const bars=[...unique.values()];
 for(let i=0;i<bars.length;i+=50)await db.batch(bars.slice(i,i+50).map(b=>db.prepare('INSERT INTO kr_daily_history_v17(symbol,trade_date,open,high,low,close,volume) VALUES(?,?,?,?,?,?,?) ON CONFLICT(symbol,trade_date) DO NOTHING').bind(b.symbol,b.date,b.open,b.high,b.low,b.close,b.volume)));
 return {accepted:bars.length,conflicts:conflicts.size};
}
