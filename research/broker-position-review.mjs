// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Pure advisory comparison of independently normalized domestic position snapshots.
// No broker authentication, transport, raw vendor parsing, persistence, or trading.
const LIMIT = Object.freeze({rows: 100, maxAgeMs: 24 * 60 * 60 * 1000});
const ACCOUNTS = new Set(['kiwoom-isa', 'toss-kr']);
const locked = Object.freeze({researchOnly: true, writeAuthorized: false, dispatchAuthorized: false, providerCalls: 0});
const wait = reason => ({...locked, status: 'WAIT', reason, changes: []});
const stamp = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
const revision = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
const instrument = s => typeof s === 'string' && /^KR:(KRX-ETF|KOSPI|KOSDAQ):[0-9A-Z]{6}$/.test(s);
// Decimal strings only, no floating-point conversion, rounding or inferred cost basis.
function decimal(s) {
  if (typeof s !== 'string' || !/^\d{1,18}(\.\d{1,12})?$/.test(s)) throw Error('INVALID_DECIMAL');
  const [whole, fraction = ''] = s.split('.');
  const a = whole.replace(/^0+(?=\d)/, '');
  const b = fraction.replace(/0+$/, '');
  return b ? a + '.' + b : a;
}
function normalizeRows(rows) {
  if (!Array.isArray(rows) || rows.length > LIMIT.rows) throw Error('INVALID_ROWS');
  const byId = new Map();
  // A code may not be assigned two venues within the same snapshot.
  const byCode = new Set();
  for (const row of rows) {
    if (!row || !instrument(row.instrumentId) || row.currency !== 'KRW' ||
        row.costBasis !== 'ACQUISITION_AVERAGE') throw Error('UNVERIFIED_IDENTITY_OR_BASIS');
    const code = row.instrumentId.split(':')[2];
    if (byId.has(row.instrumentId) || byCode.has(code)) throw Error('DUPLICATE_IDENTITY');
    const quantity = decimal(row.quantity);
    const averagePrice = decimal(row.averagePrice);
    if (quantity !== '0' && averagePrice === '0') throw Error('INVALID_COST_BASIS');
    if (quantity === '0' && averagePrice !== '0') throw Error('AMBIGUOUS_ZERO_POSITION');
    byCode.add(code);
    byId.set(row.instrumentId, {quantity, averagePrice});
  }
  return byId;
}
// Inputs are account-scoped only; caller must establish authenticated scope, completeness,
// currency and semantics before setting review flags. This function cannot establish them.
// Returns an ephemeral review proposal, NEVER an authorized update or liquidation.
export function reviewBrokerPositions(input) {
  const {current, snapshot, context} = input ?? {};
  if (!current || !snapshot || !context || !ACCOUNTS.has(current.account) ||
      current.account !== snapshot.account || current.account !== context.account ||
      current.market !== 'KR' || snapshot.market !== 'KR' || context.market !== 'KR') return wait('SCOPE_MISMATCH');
  if (!revision(current.revision) || current.revision !== context.expectedRevision) return wait('STALE_REVISION');
  if (!['SYNTHETIC','REVIEWED'].includes(context.mode) || snapshot.mode !== context.mode ||
      current.mode !== context.mode) return wait('MODE_MISMATCH');
  if (snapshot.status !== 'SUCCESS' || snapshot.complete !== true ||
      snapshot.paginationComplete !== true || snapshot.scopeReviewed !== true ||
      snapshot.costBasisReviewed !== true || snapshot.identityReviewed !== true ||
      (context.mode === 'REVIEWED' && snapshot.authenticatedScopeReviewed !== true)) return wait('INCOMPLETE_OR_UNREVIEWED');
  if (!stamp(snapshot.asOf) || !stamp(context.now) || !stamp(current.updatedAt) ||
      Date.parse(snapshot.asOf) > Date.parse(context.now) || Date.parse(current.updatedAt) > Date.parse(context.now) ||
      Date.parse(snapshot.asOf) < Date.parse(current.updatedAt) ||
      Date.parse(context.now) - Date.parse(snapshot.asOf) > LIMIT.maxAgeMs) return wait('STALE_OR_FUTURE_SNAPSHOT');
  try {
    const old = normalizeRows(current.rows);
    const next = normalizeRows(snapshot.rows);
    if (next.size === 0) return wait('EMPTY_SNAPSHOT_RETAIN_MANUAL');
    const changes = [];
    const oldByCode = new Map([...old.keys()].map(id => [id.split(':')[2], id]));
    for (const [id, after] of next) {
      const before = old.get(id);
      const priorIdentity = oldByCode.get(id.split(':')[2]);
      if (priorIdentity && priorIdentity !== id) return wait('IDENTITY_CONFLICT');
      const type = after.quantity === '0' ? 'ZERO_REVIEW_RETAIN' : !before ? 'ADD_REVIEW' :
        before.quantity === after.quantity && before.averagePrice === after.averagePrice ? 'UNCHANGED' : 'UPDATE_REVIEW';
      changes.push({instrumentId:id, type, before:before ?? null, proposed:after});
    }
    for (const [id, before] of old) {
      if (!next.has(id)) changes.push({instrumentId:id, type:'MISSING_RETAIN', before, proposed:null});
    }
    return {...locked, status:'REVIEW_ONLY', mode:context.mode, expectedRevision:current.revision,
      account:current.account, asOf:snapshot.asOf, changes};
  } catch (error) { return wait(error.message); }
}
