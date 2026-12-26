// Owner: Park Jungho (박정호). AI assistant: 이음.
// Offline normalized contract only; not a provider response parser.
export function reviewBar(bar, expected) {
  const reject = reason => ({ accepted:false, reason, verified:false, analysisReady:false });
  if (!bar || !expected || !Array.isArray(expected.sessions) || !expected.symbol || !expected.listingDate) return reject('missing-context');
  if (bar.symbol !== expected.symbol || bar.currency !== 'KRW') return reject('identity');
  if (typeof bar.date !== 'string' || !/^\d{8}$/.test(bar.date) || !expected.sessions.includes(bar.date) || bar.date < expected.listingDate) return reject('session');
  if (bar.priceKind !== 'trade' || bar.adjustment !== 'raw') return reject('price-basis');
  const {open,high,low,close,volume}=bar;
  if (![open,high,low,close].every(v=>Number.isFinite(v)&&v>0) || !Number.isSafeInteger(volume) || volume<0 || low>Math.min(open,close) || high<Math.max(open,close) || high<low) return reject('ohlcv');
  return {accepted:true,reason:'normalized-shape-only',verified:false,analysisReady:false};
}
