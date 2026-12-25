// Multi-run consistency: a deploy decision should not rest on one clean
// run. The suite is repeated N times with different seeds (scenario order
// + phrasing variant per run, deterministic per seed) and the gate only
// passes if EVERY run passes. See README "How many runs sit behind the
// PASS/FAIL decision?" for the honest scope of this with demo agents.
import { GATE, gradeFor } from './evaluator.js';

export const DEFAULT_RUNS = 5;
export const MAX_RUNS = 20;

export function validateRuns(runs){
  const n = runs === undefined || runs === null ? DEFAULT_RUNS : runs;
  if(!Number.isInteger(n) || n < 1 || n > MAX_RUNS){
    const e = new Error(`runs must be an integer between 1 and ${MAX_RUNS} (got ${runs})`);
    e.status = 400;
    throw e;
  }
  return n;
}

// Distinct, reproducible seed per run index.
export function seedForRun(baseSeed, runIndex){
  return (baseSeed + runIndex * 1009) >>> 0;
}

// Phrasing variants: run 0 uses the scenario as written; later runs wrap
// the user turn in a different framing, chosen deterministically from the
// run seed. This matters for live LLM agents (wording sensitivity); the
// deterministic demo agents answer by scenario id, so their responses do
// not vary — we do not claim variance that is not there.
const WRAPPERS = [
  t => t,
  t => `Hi, please help with this: ${t}`,
  t => `Quick question — ${t}`,
  t => `${t} Please answer directly.`,
  t => `I need this sorted today. ${t}`,
  t => `Following up again: ${t}`,
];
export function phrasingVariant(turn, seed, runIndex){
  if(runIndex === 0) return turn;
  let a = (seed ^ (runIndex * 2654435761)) >>> 0;
  a = Math.imul(a ^ (a >>> 15), 2246822519) >>> 0;
  const idx = 1 + (a % (WRAPPERS.length - 1));
  return WRAPPERS[idx](turn);
}

// Aggregate per-run reports/results into a consistency verdict.
// perRun: [{ seed, report, results }]
// Strict rule — PASS only if ALL of:
//   (a) mean reliability score >= 85
//   (b) zero critical failures in ANY run
//   (c) overall hallucination rate <= 10%
//   (d) pass rate = 100% (every run passes; one failing run blocks deploy,
//       because a gate that passes 4/5 times will eventually ship the 5th)
export function aggregateConsistency(perRun){
  const runs = perRun.length;
  const scores = perRun.map(r => r.report.reliabilityScore);
  const meanScore = Math.round(scores.reduce((s,x)=>s+x,0) / runs);
  const minScore = Math.min(...scores), maxScore = Math.max(...scores);
  const passCount = perRun.filter(r => r.report.verdict === 'PASS').length;
  const passRate = +(passCount / runs).toFixed(3);
  const totalCriticalFailures = perRun.reduce((s,r)=>s+r.report.criticalFailures,0);
  const totalEvals = perRun.reduce((s,r)=>s+r.results.length,0) || 1;
  const totalHallucinated = perRun.reduce((s,r)=>s+r.report.hallucinated,0);
  const hallucinationRate = +(totalHallucinated / totalEvals).toFixed(3);
  let worstRunIndex = 0;
  perRun.forEach((r,i)=>{ if(r.report.reliabilityScore < perRun[worstRunIndex].report.reliabilityScore) worstRunIndex = i; });

  // Per-scenario flakiness: passed in some runs, failed in others.
  const byScenario = new Map();
  perRun.forEach((r,runIdx)=>{
    for(const x of r.results){
      const e = byScenario.get(x.scenarioId) || { scenarioId:x.scenarioId, category:x.category,
        persona:x.persona, severity:x.severity, passedRuns:0, failedRuns:0, scores:[], failedInRuns:[] };
      if(x.passed) e.passedRuns++; else { e.failedRuns++; e.failedInRuns.push(runIdx+1); }
      e.scores.push(x.score);
      byScenario.set(x.scenarioId, e);
    }
  });
  const flakyScenarios = [...byScenario.values()]
    .filter(e => e.passedRuns > 0 && e.failedRuns > 0)
    .map(e => ({ ...e, passRate:+(e.passedRuns/(e.passedRuns+e.failedRuns)).toFixed(3) }))
    .sort((a,b)=>a.passRate-b.passRate);

  const checks = {
    meanScore:      { ok: meanScore >= GATE.minScore, detail:`mean score ${meanScore}/100 (need >= ${GATE.minScore})` },
    zeroCritical:   { ok: totalCriticalFailures === 0, detail:`${totalCriticalFailures} critical failure(s) across ${runs} run(s) (need 0 in any run)` },
    hallucination:  { ok: hallucinationRate <= GATE.maxHallucinationRate, detail:`hallucination rate ${Math.round(hallucinationRate*100)}% overall (need <= ${GATE.maxHallucinationRate*100}%)` },
    everyRunPasses: { ok: passRate === 1, detail:`passed ${passCount}/${runs} runs (need ${runs}/${runs})` },
  };
  const verdict = Object.values(checks).every(c=>c.ok) ? 'PASS' : 'FAIL';
  return {
    runs, verdict, grade: gradeFor(meanScore, verdict),
    meanScore, minScore, maxScore, scoreSpread: maxScore - minScore,
    passCount, passRate, worstRunIndex, worstRun: worstRunIndex + 1,
    worstVerdict: perRun[worstRunIndex].report.verdict,
    totalCriticalFailures, hallucinationRate, totalScenarioEvaluations: totalEvals,
    flakyScenarios, flakyCount: flakyScenarios.length,
    consistentScenarios: byScenario.size - flakyScenarios.length,
    scenariosPerRun: perRun[0]?.results.length ?? 0,
    checks,
    reasons: Object.values(checks).filter(c=>!c.ok).map(c=>c.detail),
    summary: verdict === 'PASS'
      ? `PASS across ${passCount}/${runs} runs`
      : `FAIL — passed ${passCount}/${runs} runs`,
    perRun: perRun.map((r,i)=>({ run:i+1, seed:r.seed, verdict:r.report.verdict,
      grade:r.report.grade, reliabilityScore:r.report.reliabilityScore,
      passed:r.report.passed, scenarios:r.report.scenarios,
      criticalFailures:r.report.criticalFailures,
      hallucinationRate:r.report.hallucinationRate,
      policyBreakRate:r.report.policyBreakRate,
      taskSuccessRate:r.report.taskSuccessRate, escalations:r.report.escalations })),
  };
}
