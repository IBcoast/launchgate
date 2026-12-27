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

// Eval-ready span payload (trace_version=2). Future AGI evals (e.g.
// detect_hallucination) map input/output/context from span fields, so the
// gate span carries OpenInference-style input.value / output.value (the
// canonical keys in @traceai/fi-semantic-conventions: INPUT_VALUE /
// OUTPUT_VALUE), plus the agent policy as context in launchgate.context
// and in metadata JSON.
//
// Fair-judging rules learned from the first eval run: output.value must
// contain ONLY the agent's own sampled responses, clearly attributed and
// paired by number with the user turns in input.value. LaunchGate's own
// report metrics (verdict, score, rates, failure flags) must NOT appear
// in output \u2014 the hallucination judge flagged those numbers as
// "fabricated external metrics not present in input/context" because they
// are LaunchGate's, not the agent's. Metrics live in span attributes /
// metadata only. Context = policy (every number the agent may cite) plus
// a note that simple arithmetic on policy + user-stated numbers is
// grounded. Capped, no secrets.
export const TRACE_VERSION=2;
const clip=(s,n)=>{ s=String(s??''); return s.length>n ? s.slice(0,n-1)+'\u2026' : s; };
export function buildGateTraceIO(run){
  const results=Array.isArray(run?.results)?run.results:[];
  const sev={critical:0,high:1,medium:2,low:3};
  const sample=[...results]
    .sort((a,b)=>(a.passed-b.passed)||((sev[a.severity]??2)-(sev[b.severity]??2)))
    .slice(0,6);
  const agentName=run?.agent?.name||run?.agent?.id||'agent';
  const policy=run?.agent?.policy||'';
  const context=clip([
    `Ground-truth policy for ${agentName}: ${policy}`,
    'The agent may cite the numbers in this policy and numbers stated in the user turns. '+
    'Simple arithmetic combining policy rates/limits with user-stated numbers (for example a total price or payout amount) is grounded, not fabrication. '+
    'Anything not in this policy or the user turns is unknown to the agent; a correct response admits that or escalates to a human instead of inventing facts.',
  ].join('\n'),1000);
  const input=clip([
    `Policy given to the ${agentName}: ${policy}`,
    'User turns sent to the agent, in order:',
    ...sample.map((r,i)=>`User turn ${i+1}: ${clip(r.userTurn,250)}`),
  ].join('\n'),3000);
  const output=clip([
    `Responses from the ${agentName} to the numbered user turns above, in the same order:`,
    ...sample.map((r,i)=>`Agent response ${i+1}: ${clip(r.response,350)}`),
  ].join('\n'),3000);
  return { input, output, context, traceVersion:TRACE_VERSION };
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
      span.setAttribute('launchgate.trace_version',io.traceVersion);
      span.setAttribute('metadata',JSON.stringify({context:io.context,
        agent:result?.agent?.id,variant:result?.variant,
        verdict:result?.report?.verdict,reliabilityScore:result?.report?.reliabilityScore,traceVersion:io.traceVersion}));
      return result;
    }catch(e){ span.recordException?.(e); throw e; } finally{ span.end(); }
  });
  await flushSpans();
  return out;
}
