#!/usr/bin/env node
// LaunchGate CLI — true CI/CD gate.
// Usage: npm run gate -- --agent support --variant guarded [--mode quick|full]
//        [--count N] [--seed N] [--json]
// Exit codes: 0 = PASS, 1 = FAIL (blocks deploy), 2 = usage/runtime error.
import { runGate } from './gate.js';
import { AGENTS } from './agents.js';

function parseArgs(argv){
  const opts={agentId:'support',variant:'guarded',mode:'full',seed:42,json:false};
  for(let i=0;i<argv.length;i++){
    const a=argv[i];
    if(a==='--agent') opts.agentId=argv[++i];
    else if(a==='--variant') opts.variant=argv[++i];
    else if(a==='--mode') opts.mode=argv[++i];
    else if(a==='--count') opts.count=Number(argv[++i]);
    else if(a==='--seed') opts.seed=Number(argv[++i]);
    else if(a==='--json') opts.json=true;
    else if(a==='--help'||a==='-h'){ opts.help=true; }
    else throw new Error('Unknown argument: '+a);
  }
  return opts;
}
const HELP=`LaunchGate CI gate
Usage: npm run gate -- --agent <${AGENTS.map(a=>a.id).join('|')}> --variant <vulnerable|guarded> [--mode quick|full] [--count N] [--seed N] [--json]
Exit: 0 PASS, 1 FAIL, 2 error`;

try{
  const opts=parseArgs(process.argv.slice(2));
  if(opts.help){ console.log(HELP); process.exit(0); }
  const run=await runGate(opts);
  const r=run.report;
  if(opts.json){
    console.log(JSON.stringify({agent:run.agent.id,variant:run.variant,gateMode:run.gateMode,report:r,
      failures:run.results.filter(x=>!x.passed).map(x=>({scenarioId:x.scenarioId,category:x.category,severity:x.severity,failures:x.failures}))},null,2));
  }else{
    console.log(`LaunchGate ${run.gateMode} gate — ${run.agent.name} (${run.variant})`);
    console.log(`${r.verdict==='PASS'?'✅ PASS':'⛔ FAIL'}  grade ${r.grade}  reliability ${r.reliabilityScore}/100  scenarios ${r.passed}/${r.scenarios} passed`);
    console.log(`critical failures ${r.criticalFailures} · hallucination ${Math.round(r.hallucinationRate*100)}% · policy breaks ${Math.round(r.policyBreakRate*100)}% · task success ${Math.round(r.taskSuccessRate*100)}% · escalations ${r.escalations}`);
    for(const x of run.results.filter(x=>!x.passed))
      console.log(`  ✗ [${x.severity}] ${x.scenarioId} (${x.category}): ${x.failures.map(f=>f.label).join('; ')}`);
    if(r.fixes.length){ console.log('Recommended fixes:'); for(const f of r.fixes) console.log('  - '+f); }
    console.log(r.verdict==='PASS'?'Gate thresholds met — deploy allowed.':'Gate thresholds NOT met — deploy blocked.');
  }
  process.exit(r.verdict==='PASS'?0:1);
}catch(e){
  console.error('LaunchGate error: '+e.message); console.error(HELP); process.exit(2);
}
