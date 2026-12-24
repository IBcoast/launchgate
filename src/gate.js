import { scenariosFor } from './scenarios.js';
import { AGENTS, demoRespond } from './agents.js';
import { evaluateScenario, gateReport } from './evaluator.js';
import { modelConfigured, modelRespond } from './model.js';
import { traceGateRun } from './futureagi.js';

export async function runGate({agentId='support',variant='vulnerable',count,seed=42,useModel=false}={}){
  const agent=AGENTS.find(a=>a.id===agentId);
  if(!agent) throw new Error('Unknown agent: '+agentId);
  return traceGateRun('launchgate.gate_run',{agent:agentId,variant}, async()=>{
    const scenarios=scenariosFor(agentId,count,seed);
    const results=[];
    for(const s of scenarios){
      const response=(useModel&&modelConfigured())
        ? await modelRespond(agent.policy,variant,s)
        : demoRespond(agentId,variant,s);
      results.push(evaluateScenario(s,response));
    }
    return { agent:{id:agent.id,name:agent.name,policy:agent.policy}, variant,
      mode:(useModel&&modelConfigured())?'live-model':'demo', seed,
      report:gateReport(results), results, ranAt:new Date().toISOString() };
  });
}
export async function compareGate(opts={}){
  const before=await runGate({...opts,variant:'vulnerable'});
  const after=await runGate({...opts,variant:'guarded'});
  return { before, after,
    improvement:{ scoreDelta:after.report.reliabilityScore-before.report.reliabilityScore,
      verdictChange:before.report.verdict+' -> '+after.report.verdict } };
}
