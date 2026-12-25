import { scenariosFor } from './scenarios.js';
import { AGENTS, demoRespond } from './agents.js';
import { evaluateScenario, gateReport } from './evaluator.js';
import { modelConfigured, modelRespond } from './model.js';
import { traceGateRun } from './futureagi.js';
import { recordRun, trendFor } from './history.js';
import { submitEvalTemplates } from './futureagi-evals.js';
import { validateRuns, seedForRun, phrasingVariant, aggregateConsistency } from './consistency.js';

function badRequest(msg){ const e=new Error(msg); e.status=400; return e; }

// One suite run. Exported for tests / single-run quick checks.
export async function runSuiteOnce({agent,agentId,variant,count,seed,gateMode,useModel,runIndex=0,respondFn}){
  const scenarios=scenariosFor(agentId,{mode:gateMode,count,seed});
  const results=[];
  for(const s of scenarios){
    // Phrasing variant per run (run 0 = as written). The evaluated
    // scenario carries the variant turn so evidence/numbers line up.
    const variantScenario={...s,turns:[phrasingVariant(s.turns[0],seed,runIndex),...s.turns.slice(1)]};
    const response=respondFn
      ? await respondFn(variantScenario,{runIndex,seed,variant,agentId})
      : (useModel&&modelConfigured())
        ? await modelRespond(agent.policy,variant,variantScenario)
        : demoRespond(agentId,variant,variantScenario);
    results.push(evaluateScenario(variantScenario,response));
  }
  return { seed, report:gateReport(results), results };
}

// Gate decision. By default this is a multi-run consistency gate: the
// suite runs `runs` times (default 5, 1-20) with different seeds and
// PASS requires every run to pass (see src/consistency.js). runs=1 is a
// single-run quick check and is labeled as such — it is not a
// consistency gate. Top-level report/results stay backwards compatible:
// report is the aggregate, results are the worst run's scenario results.
export async function runGate({agentId='support',variant='vulnerable',count,seed=42,useModel=false,mode='full',record=true,runs,respondFn}={}){
  const agent=AGENTS.find(a=>a.id===agentId);
  if(!agent) throw badRequest('Unknown agent: '+agentId);
  if(!['vulnerable','guarded'].includes(variant)) throw badRequest('Unknown variant: '+variant);
  const runCount=validateRuns(runs);
  const gateMode = mode==='quick' ? 'quick' : 'full';
  return traceGateRun('launchgate.gate_run',{agent:agentId,variant,gateMode,runs:runCount}, async()=>{
    const perRun=[];
    for(let i=0;i<runCount;i++){
      perRun.push(await runSuiteOnce({agent,agentId,variant,count,
        seed:seedForRun(seed,i),gateMode,useModel,runIndex:i,respondFn}));
    }
    const consistency=aggregateConsistency(perRun);
    const worst=perRun[consistency.worstRunIndex];
    // Aggregate report: metrics over all scenario evaluations, verdict
    // and headline score from the strict consistency rule.
    const allResults=perRun.flatMap(r=>r.results);
    const pooled=gateReport(allResults);
    const report={ ...pooled,
      verdict:consistency.verdict, grade:consistency.grade,
      reliabilityScore:consistency.meanScore,
      scenarios:consistency.scenariosPerRun,
      passed:worst.report.passed, failed:worst.report.failed,
      criticalFailures:consistency.totalCriticalFailures,
      hallucinationRate:consistency.hallucinationRate,
      runs:runCount, passRate:consistency.passRate,
      meanScore:consistency.meanScore, minScore:consistency.minScore, maxScore:consistency.maxScore,
      flakyCount:consistency.flakyCount,
      consistencySummary:consistency.summary };
    const run={ agent:{id:agent.id,name:agent.name,policy:agent.policy}, variant,
      mode:(useModel&&modelConfigured())?'live-model':'demo', gateMode, seed,
      runs:runCount, singleRun:runCount===1,
      report, consistency, results:worst.results, resultsRun:consistency.worstRun,
      ranAt:new Date().toISOString() };
    if(record){
      run.historyEntry=recordRun(run);
      run.trend=trendFor(agentId,variant);
    }
    run.futureAGIEvals=await submitEvalTemplates(run);
    return run;
  });
}
export async function compareGate(opts={}){
  const before=await runGate({...opts,variant:'vulnerable'});
  const after=await runGate({...opts,variant:'guarded'});
  return { before, after,
    improvement:{ scoreDelta:after.report.reliabilityScore-before.report.reliabilityScore,
      gradeChange:before.report.grade+' -> '+after.report.grade,
      verdictChange:before.report.verdict+' -> '+after.report.verdict,
      consistencyChange:before.consistency.summary+' -> '+after.consistency.summary } };
}
