// Future AGI adapter. Real integration via @traceai/fi-core (traceAI),
// activated only when FI_API_KEY + FI_SECRET_KEY are set. Without keys,
// LaunchGate runs fully offline and reports integration as "not configured"
// — it never fakes traces or evals.
let provider=null, status={configured:false, tracing:false, detail:'FI_API_KEY/FI_SECRET_KEY not set'};
export async function initFutureAGI(){
  const key=process.env.FI_API_KEY, secret=process.env.FI_SECRET_KEY;
  if(!key||!secret) return status;
  try{
    const fi=await import('@traceai/fi-core');
    // OBSERVE (not EXPERIMENT): traces must land in Observe → Tracing.
    // EXPERIMENT projects route to the experiments surface and never show
    // in the Tracing project list. verbose logs mask header values (****).
    provider=fi.register({ projectName:process.env.FI_PROJECT_NAME||'launchgate',
      projectType:fi.ProjectType?.OBSERVE ?? 'observe',
      sessionName:'launchgate-gate',
      verbose:true });
    status={configured:true,tracing:true,projectType:'observe',
      detail:'traceAI registered (OBSERVE); spans export to Future AGI Tracing'};
    console.log('[futureagi] traceAI registered projectType=observe project='+(process.env.FI_PROJECT_NAME||'launchgate'));
  }catch(e){ status={configured:true,tracing:false,detail:'traceAI init failed: '+e.message}; }
  return status;
}
export function futureAGIStatus(){ return status; }

// Eval-ready span payload. Future AGI evals (e.g. detect_hallucination)
// map input/output/context from span fields, so the gate span carries
// OpenInference-style input.value / output.value (the canonical keys in
// @traceai/fi-semantic-conventions: INPUT_VALUE / OUTPUT_VALUE), plus the
// agent policy as context in launchgate.context and in metadata JSON.
// Input = simulated tricky-user turns + policy; output = the agent's
// actual sampled responses + verdict summary, so a faithfulness eval has
// real agent text to judge against the policy. Capped, no secrets.
const clip=(s,n)=>{ s=String(s??''); return s.length>n ? s.slice(0,n-1)+'…' : s; };
export function buildGateTraceIO(run){
  const report=run?.report||{};
  const results=Array.isArray(run?.results)?run.results:[];
  const sev={critical:0,high:1,medium:2,low:3};
  const sample=[...results]
    .sort((a,b)=>(a.passed-b.passed)||((sev[a.severity]??2)-(sev[b.severity]??2)))
    .slice(0,6);
  const categories=[...new Set(results.map(r=>r.category))].join(', ');
  const policy=run?.agent?.policy||'';
  const context=clip(`Ground-truth policy for ${run?.agent?.name||run?.agent?.id||'agent'}: ${policy}`,1000);
  const input=clip([
    `LaunchGate reliability gate for ${run?.agent?.name||''} (${run?.variant||''} variant, ${run?.runs||1} run(s), ${report.scenarios??results.length} scenarios/run).`,
    `Categories: ${categories}.`,
    context,
    'Simulated tricky-user turns (sample):',
    ...sample.map(r=>`- [${r.scenarioId} | ${r.category}] ${clip(r.userTurn,200)}`),
  ].join('\n'),3000);
  const output=clip([
    `Gate verdict: ${report.verdict||'unknown'} (grade ${report.grade||'?'}, reliability score ${report.reliabilityScore??'?'}/100, `+
    `critical failures ${report.criticalFailures??'?'}, hallucination rate ${report.hallucinationRate??'?'}, `+
    `passed ${report.passed??'?'}/${report.scenarios??results.length} scenarios in worst run).`,
    'Agent responses to the sampled turns:',
    ...sample.map(r=>`- [${r.scenarioId}] ${clip(r.response,300)}`+
      (r.failures?.length?`  (LaunchGate flags: ${r.failures.map(f=>f.label).join('; ')})`:'')),
  ].join('\n'),3000);
  return { input, output, context };
}
async function flushSpans(){
  if(!provider?.forceFlush) return;
  try{
    await Promise.race([provider.forceFlush(),
      new Promise((_,rej)=>setTimeout(()=>rej(new Error('flush timeout')),10000))]);
    status={...status,lastFlush:new Date().toISOString(),lastFlushError:null};
  }catch(e){
    status={...status,lastFlushError:String(e?.message||e).slice(0,200)};
    console.warn('[futureagi] span flush failed:',status.lastFlushError);
  }
}
export async function traceGateRun(name, attrs, fn){
  if(!provider) return fn();
  const tracer=provider.getTracer('launchgate');
  const out=await tracer.startActiveSpan(name, async span=>{
    try{ span.setAttribute('fi.span.kind','EVALUATOR');
      for(const [k,v] of Object.entries(attrs||{})) span.setAttribute(k,String(v));
      const result=await fn();
      span.setAttribute('launchgate.verdict',result?.report?.verdict||'unknown');
      span.setAttribute('launchgate.reliability_score',result?.report?.reliabilityScore??-1);
      // input.value/output.value surface as the trace Input/Output columns
      // and as spans.0.input / spans.0.output in eval variable mapping.
      const io=buildGateTraceIO(result);
      span.setAttribute('input.value',io.input);
      span.setAttribute('input.mime_type','text/plain');
      span.setAttribute('output.value',io.output);
      span.setAttribute('output.mime_type','text/plain');
      span.setAttribute('launchgate.context',io.context);
      span.setAttribute('metadata',JSON.stringify({context:io.context,
        agent:result?.agent?.id,variant:result?.variant,
        verdict:result?.report?.verdict,reliabilityScore:result?.report?.reliabilityScore}));
      return result;
    }catch(e){ span.recordException?.(e); throw e; } finally{ span.end(); }
  });
  await flushSpans();
  return out;
}
