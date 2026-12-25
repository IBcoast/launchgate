// In-memory run history (ring buffer). Honest scope: resets on restart —
// production would persist to a DB. Powers trend + /api/history.
const MAX_RUNS = 50;
const runs = [];
let seq = 0;

export function recordRun(run){
  const entry = {
    runId: ++seq,
    ranAt: run.ranAt,
    agentId: run.agent.id, agentName: run.agent.name,
    variant: run.variant, mode: run.mode, gateMode: run.gateMode || 'full',
    verdict: run.report.verdict, grade: run.report.grade,
    reliabilityScore: run.report.reliabilityScore,
    scenarios: run.report.scenarios, passed: run.report.passed, failed: run.report.failed,
    criticalFailures: run.report.criticalFailures,
    hallucinationRate: run.report.hallucinationRate,
    policyBreakRate: run.report.policyBreakRate,
    // Multi-run consistency (Sprint 3): one history entry per gate
    // decision, with how many runs sit behind it.
    runs: run.runs ?? run.consistency?.runs ?? 1,
    passCount: run.consistency?.passCount ?? null,
    passRate: run.consistency?.passRate ?? null,
    meanScore: run.consistency?.meanScore ?? run.report.reliabilityScore,
    minScore: run.consistency?.minScore ?? run.report.reliabilityScore,
    maxScore: run.consistency?.maxScore ?? run.report.reliabilityScore,
    flakyCount: run.consistency?.flakyCount ?? 0,
    consistencySummary: run.consistency?.summary ?? null,
  };
  runs.push(entry);
  if(runs.length > MAX_RUNS) runs.splice(0, runs.length - MAX_RUNS);
  return entry;
}
export function listHistory({agentId, variant, limit=20}={}){
  let out = [...runs].reverse();
  if(agentId) out = out.filter(r=>r.agentId===agentId);
  if(variant) out = out.filter(r=>r.variant===variant);
  return out.slice(0, Math.min(limit, MAX_RUNS));
}
export function trendFor(agentId, variant){
  const same = runs.filter(r=>r.agentId===agentId && r.variant===variant);
  if(same.length < 2) return { runs: same.length, scoreDelta: null };
  const last = same[same.length-1], prev = same[same.length-2];
  return { runs: same.length, scoreDelta: last.reliabilityScore - prev.reliabilityScore,
    lastScore: last.reliabilityScore, previousScore: prev.reliabilityScore };
}
export function clearHistory(){ runs.length = 0; seq = 0; }
