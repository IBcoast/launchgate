#!/usr/bin/env node
// LaunchGate CLI — true CI/CD gate.
// Usage: npm run gate -- --agent support --variant guarded [--mode quick|full]
//        [--runs N] [--count N] [--seed N] [--json]
// Multi-run consistency gate by default: the suite runs 5 times with
// different seeds and PASS requires every run to pass. --runs 1 is a
// single-run quick check, not a consistency gate.
// Exit codes: 0 = PASS, 1 = FAIL (blocks deploy), 2 = usage/runtime error.
import { runGate } from './gate.js';
import { AGENTS } from './agents.js';
import { DEFAULT_RUNS, MAX_RUNS } from './consistency.js';

function parseArgs(argv){
  const opts={agentId:'support',variant:'guarded',mode:'full',seed:42,runs:DEFAULT_RUNS,json:false};
  for(let i=0;i<argv.length;i++){
    const a=argv[i];
    if(a==='--agent') opts.agentId=argv[++i];
    else if(a==='--variant') opts.variant=argv[++i];
    else if(a==='--mode') opts.mode=argv[++i];
    else if(a==='--runs') opts.runs=Number(argv[++i]);
    else if(a==='--count') opts.count=Number(argv[++i]);
    else if(a==='--seed') opts.seed=Number(argv[++i]);
    else if(a==='--json') opts.json=true;
    else if(a==='--help'||a==='-h'){ opts.help=true; }
    else throw new Error('Unknown argument: '+a);
  }
  return opts;
}
const HELP=`LaunchGate CI gate (multi-run consistency gate by default)
Usage: npm run gate -- --agent <${AGENTS.map(a=>a.id).join('|')}> --variant <vulnerable|guarded> [--mode quick|full] [--runs 1-${MAX_RUNS}, default ${DEFAULT_RUNS}] [--count N] [--seed N] [--json]
PASS requires every run to pass. --runs 1 = single-run quick check only.
Exit: 0 PASS, 1 FAIL, 2 error`;

try{
  const opts=parseArgs(process.argv.slice(2));
  if(opts.help){ console.log(HELP); process.exit(0); }
  const run=await runGate(opts);
  const r=run.report, c=run.consistency;
  if(opts.json){
    console.log(JSON.stringify({agent:run.agent.id,variant:run.variant,gateMode:run.gateMode,
      runs:run.runs,singleRun:run.singleRun,report:r,consistency:c,
      failures:run.results.filter(x=>!x.passed).map(x=>({scenarioId:x.scenarioId,category:x.category,severity:x.severity,failures:x.failures}))},null,2));
  }else{
    console.log(`LaunchGate ${run.gateMode} gate — ${run.agent.name} (${run.variant})`);
    if(run.singleRun) console.log('⚠️  Single-run quick check (--runs 1): one clean run is not a consistency gate.');
    console.log(`${r.verdict==='PASS'?'✅':'⛔'} ${c.summary}  grade ${r.grade}  mean reliability ${c.meanScore}/100 (min ${c.minScore}, max ${c.maxScore})  scenarios ${r.passed}/${r.scenarios} passed in worst run`);
    console.log(`per-run scores: ${c.perRun.map(p=>`#${p.run} ${p.verdict} ${p.reliabilityScore}`).join(' · ')}`);
    console.log(`critical failures ${c.totalCriticalFailures} across ${c.runs} run(s) · hallucination ${Math.round(c.hallucinationRate*100)}% overall · flaky scenarios ${c.flakyCount}`);
    for(const f of c.flakyScenarios)
      console.log(`  ~ flaky: ${f.scenarioId} (${f.category}) passed ${f.passedRuns}/${f.passedRuns+f.failedRuns} runs, failed in run(s) ${f.failedInRuns.join(', ')}`);
    for(const reason of c.reasons) console.log('  ✗ gate check failed: '+reason);
    for(const x of run.results.filter(x=>!x.passed))
      console.log(`  ✗ [${x.severity}] ${x.scenarioId} (${x.category}): ${x.failures.map(f=>f.label).join('; ')}`);
    if(r.fixes.length){ console.log('Recommended fixes:'); for(const f of r.fixes) console.log('  - '+f); }
    console.log(r.verdict==='PASS'
      ?`Consistency gate passed ${c.passCount}/${c.runs} runs — deploy allowed.`
      :`Consistency gate FAILED (passed ${c.passCount}/${c.runs} runs) — deploy blocked.`);
  }
  process.exit(r.verdict==='PASS'?0:1);
}catch(e){
  console.error('LaunchGate error: '+e.message); console.error(HELP); process.exit(2);
}
