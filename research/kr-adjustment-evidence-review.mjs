// Owner: 박정호 (Park Jungho). AI assistant: 이음.
// Isolated offline gate. No corporate-action source or runtime approval.
export function reviewAdjustmentEvidence(e) {
  const pending = reason => ({eligible:false,verified:false,reason});
  if (!e || typeof e.symbol !== 'string' || !e.symbol.trim()) return pending('identity-missing');
  if (!['raw','split-adjusted'].includes(e.basis)) return pending('basis-unknown');
  if (e.actionCoverageConfirmed !== true || e.identityConfirmed !== true || e.factorValidationConfirmed !== true) return pending('evidence-incomplete');
  if (!Array.isArray(e.actions)) return pending('actions-missing');
  const dates=new Set();
  for (const a of e.actions) {
    if (!a || !/^\d{8}$/.test(a.date) || dates.has(a.date) || !Number.isFinite(a.factor) || a.factor<=0 || typeof a.sourceRef!=='string' || !a.sourceRef.trim()) return pending('invalid-action');
    dates.add(a.date);
  }
  if (e.basis==='raw' && e.actions.length) return pending('adjusted-series-required');
  return {eligible:true,verified:false,reason:'offline-evidence-shape-only'};
}
