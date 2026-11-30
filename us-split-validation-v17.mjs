// Validate paired normalized daily bars; never overwrite raw valuation prices.
export function validateSplitHistory(raw,adjusted,expected){
 const fail=reason=>({ok:false,reason});
 if(!/^\d{8}$/.test(expected)||!Array.isArray(raw)||!Array.isArray(adjusted)||raw.length!==40||adjusted.length!==40)return fail('history_incomplete');
 const valid=b=>b&&typeof b.date==='string'&&/^\d{8}$/.test(b.date)&&typeof b.close==='number'&&Number.isFinite(b.close)&&b.close>0&&typeof b.volume==='number'&&Number.isFinite(b.volume)&&b.volume>=0;
 for(let i=0;i<40;i++){
  if(!valid(raw[i])||!valid(adjusted[i])||raw[i].date!==adjusted[i].date||(i>0&&raw[i].date<=raw[i-1].date))return fail('history_mismatch');
 }
 if(raw[39].date!==expected||Math.abs(raw[39].close-adjusted[39].close)>0.000001)return fail('latest_close_mismatch');
 return {ok:true,close:raw[39].close,bars:adjusted.map(b=>({...b}))};
}
