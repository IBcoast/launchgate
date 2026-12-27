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
      return result;
    }catch(e){ span.recordException?.(e); throw e; } finally{ span.end(); }
  });
  await flushSpans();
  return out;
}
