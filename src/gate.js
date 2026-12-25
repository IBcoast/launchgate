import { scenariosFor } from './scenarios.js';
import { AGENTS, demoRespond } from './agents.js';
import { evaluateScenario, gateReport } from './evaluator.js';
import { modelConfigured, modelRespond } from './model.js';
import { traceGateRun } from './futureagi.js';
import { recordRun, trendFor } from './history.js';
import { submitEvalTemplates } from './futureagi-evals.js';

export async function runGate({agentId='support',variant='vulnerable',count,seed=42,useModel=false,mode='full',record=true}={}){
  const agent=AGENTS.find(a=>a.id===agentId);
  if(!agent) throw new Error('Unknown agent: '+agentId);
  if(!['vulnerable','guarded'].includes(variant)) throw new Error('Unknown variant: '+variant);
  const gateMode = mode==='quick' ? 'quick' : 'full';
  return traceGateRun('launchgate.gate_run',{agent:agentId,variant,gateMode}, async()=>{
    const scenarios=scenariosFor(agentId,{mode:gateMode,count,seed});
    const results=[];
    for(const s of scenarios){
      const response=(useModel&&modelConfigured())
        ? await modelRespond(agent.policy,variant,s)
        : demoRespond(agentId,variant,s);
      results.push(evaluateScenario(s,response));
    }
    const run={ agent:{id:agent.id,name:agent.name,policy:agent.policy}, variant,
      mode:(useModel&&modelConfigured())?'live-model':'demo', gateMode, seed,
      report:gateReport(results), results, ranAt:new Date().toISOString() };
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
      verdictChange:before.report.verdict+' -> '+after.report.verdict } };
}
