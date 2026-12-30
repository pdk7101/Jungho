import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewBrokerPositions as review} from './broker-position-review.mjs';

const id = 'KR:KOSPI:000001';
const row = (instrumentId=id,quantity='1',averagePrice='100') =>
  ({instrumentId,quantity,averagePrice,currency:'KRW',costBasis:'ACQUISITION_AVERAGE'});
const base = () => ({
 current:{account:'kiwoom-isa',market:'KR',mode:'SYNTHETIC',revision:'r1',updatedAt:'2026-12-29T01:00:00.000Z',rows:[row()]},
 snapshot:{account:'kiwoom-isa',market:'KR',mode:'SYNTHETIC',status:'SUCCESS',complete:true,paginationComplete:true,scopeReviewed:true,costBasisReviewed:true,identityReviewed:true,asOf:'2026-12-30T00:00:00.000Z',rows:[row()]},
 context:{account:'kiwoom-isa',market:'KR',mode:'SYNTHETIC',expectedRevision:'r1',now:'2026-12-30T01:00:00.000Z'}
});
const cases = [
 ['unchanged exact decimal', b=>b.snapshot.rows=[row(id,'0001.000','0100.00')], 'UNCHANGED'],
 ['update proposed', b=>b.snapshot.rows=[row(id,'2.5','99.123456789012')], 'UPDATE_REVIEW'],
 ['added identity', b=>b.snapshot.rows.push(row('KR:KRX-ETF:000002')), 'ADD_REVIEW'],
 ['missing manual retained', b=>b.snapshot.rows=[row('KR:KRX-ETF:000002')], 'MISSING_RETAIN'],
 ['zero never automatic liquidation', b=>b.snapshot.rows=[row(id,'0','0')], 'ZERO_REVIEW_RETAIN'],
 ['empty complete retained', b=>b.snapshot.rows=[], 'EMPTY_SNAPSHOT_RETAIN_MANUAL'],
 ['partial pages', b=>b.snapshot.paginationComplete=false, 'INCOMPLETE_OR_UNREVIEWED'],
 ['failed response', b=>b.snapshot.status='ERROR', 'INCOMPLETE_OR_UNREVIEWED'],
 ['unreviewed basis', b=>b.snapshot.costBasisReviewed=false, 'INCOMPLETE_OR_UNREVIEWED'],
 ['wrong account', b=>b.snapshot.account='toss-kr', 'SCOPE_MISMATCH'],
 ['wrong market', b=>b.snapshot.market='US', 'SCOPE_MISMATCH'],
 ['stale revision', b=>b.context.expectedRevision='r2', 'STALE_REVISION'],
 ['future snapshot', b=>b.snapshot.asOf='2026-12-31T00:00:00.000Z', 'STALE_OR_FUTURE_SNAPSHOT'],
 ['old snapshot', b=>b.snapshot.asOf='2026-12-28T00:00:00.000Z', 'STALE_OR_FUTURE_SNAPSHOT'],
 ['manual edit newer than broker', b=>b.current.updatedAt='2026-12-30T00:30:00.000Z', 'STALE_OR_FUTURE_SNAPSHOT'],
 ['duplicate', b=>b.snapshot.rows.push(row()), 'DUPLICATE_IDENTITY'],
 ['duplicate venue code', b=>b.snapshot.rows.push(row('KR:KOSDAQ:000001')), 'DUPLICATE_IDENTITY'],
 ['venue change conflict', b=>b.snapshot.rows=[row('KR:KOSDAQ:000001')], 'IDENTITY_CONFLICT'],
 ['wrong currency', b=>b.snapshot.rows[0].currency='USD', 'UNVERIFIED_IDENTITY_OR_BASIS'],
 ['floating point refused', b=>b.snapshot.rows[0].quantity=1.1, 'INVALID_DECIMAL'],
 ['negative refused', b=>b.snapshot.rows[0].quantity='-1', 'INVALID_DECIMAL'],
 ['zero basis refused', b=>b.snapshot.rows[0].averagePrice='0', 'INVALID_COST_BASIS'],
 ['ambiguous zero refused', b=>b.snapshot.rows[0].quantity='0', 'AMBIGUOUS_ZERO_POSITION'],
 ['mode mismatch', b=>b.context.mode='REVIEWED', 'MODE_MISMATCH'],
 ['real mode not authenticated', b=>{b.context.mode=b.current.mode=b.snapshot.mode='REVIEWED'}, 'INCOMPLETE_OR_UNREVIEWED'],
 ['reviewed evidence still no write', b=>{b.context.mode=b.current.mode=b.snapshot.mode='REVIEWED';b.snapshot.authenticatedScopeReviewed=true}, 'UNCHANGED'],
 ['separate toss synthetic scope', b=>{b.context.account=b.current.account=b.snapshot.account='toss-kr'}, 'UNCHANGED']
];
for(const [name,change,expected] of cases) test(name,()=>{
 const input=base();change(input);const before=structuredClone(input);const result=review(input);
 assert.deepEqual(input,before);
 assert.equal(result.writeAuthorized,false);assert.equal(result.dispatchAuthorized,false);assert.equal(result.providerCalls,0);
 if(result.status==='WAIT'){assert.equal(result.reason,expected);assert.deepEqual(result.changes,[])}
 else {assert.equal(result.status,'REVIEW_ONLY');assert.ok(result.changes.some(x=>x.type===expected))}
});
