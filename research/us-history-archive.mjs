// Pure archive staging; no database writes or provider calls.
// Adjusted bars must share an independently verified adjustment revision.
export function stageUSHistory(input={}){
 const wait=reason=>({status:'WAIT',reason,append:[],orders:[],delete:[]});
 if(!input)return wait('INPUT');
 const {quote,existing,revision,existingRevision,expected,sourceVerified,calendarVerified,sessions}=input;
 if(sourceVerified!==true||calendarVerified!==true||typeof revision!=='string'||!revision||!Array.isArray(existing)||!Array.isArray(sessions))return wait('EVIDENCE');
 if(existing.length&&existingRevision!==revision)return wait('ADJUSTMENT_REVISION');
 if(!quote||quote.status!=='ready'||quote.analysisVersion!==3||quote.source!=='Alpaca SIP split daily'||quote.valuationSource!=='Alpaca SIP raw daily'||quote.currency!=='USD'||quote.date!==expected||quote.expectedDate!==expected||!/^[A-Z][A-Z0-9.\-]{0,14}$/.test(quote.symbol??'')||!Array.isArray(quote.bars)||quote.bars.length!==40)return wait('QUOTE');
 const allowed=new Set(sessions);
 if(sessions.length!==40||allowed.size!==40||sessions.at(-1)!==expected||sessions.some((d,i)=>typeof d!=='string'||!/^\d{8}$/.test(d)||(i&&d<=sessions[i-1])))return wait('CALENDAR');
 const valid=b=>b&&typeof b.date==='string'&&/^\d{8}$/.test(b.date)&&[b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&Number.isSafeInteger(b.volume)&&b.volume>=0;
 const fields=b=>[b.open,b.high,b.low,b.close,b.volume];
 const old=new Map();
 for(const b of existing){if(!valid(b)||b.symbol!==quote.symbol||b.revision!==revision||old.has(b.date))return wait('ARCHIVE');old.set(b.date,b);}
 const append=[];
 for(let i=0;i<40;i++){
 const b=quote.bars[i];if(!valid(b)||b.date!==sessions[i]||!allowed.has(b.date))return wait('BAR');
 if(old.has(b.date)){if(JSON.stringify(fields(old.get(b.date)))!==JSON.stringify(fields(b)))return wait('OVERLAP_CONFLICT');}
 else append.push({symbol:quote.symbol,date:b.date,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume,revision,basis:'split-adjusted',source:quote.source});
 }
 if(Math.abs(quote.bars.at(-1).close-quote.close)>0.000001||!Number.isFinite(quote.close))return wait('CLOSE');
 return {status:append.length?'REVIEW':'NO_CHANGE',reason:'STAGING_ONLY',append,orders:[],delete:[]};
}
