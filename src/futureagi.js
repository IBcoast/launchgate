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
    provider=fi.register({ projectName:process.env.FI_PROJECT_NAME||'launchgate',
      projectType:fi.ProjectType?.EXPERIMENT });
    status={configured:true,tracing:true,detail:'traceAI registered; spans export to Future AGI'};
  }catch(e){ status={configured:true,tracing:false,detail:'traceAI init failed: '+e.message}; }
  return status;
}
export function futureAGIStatus(){ return status; }
export async function traceGateRun(name, attrs, fn){
  if(!provider) return fn();
  const tracer=provider.getTracer('launchgate');
  return tracer.startActiveSpan(name, async span=>{
    try{ for(const [k,v] of Object.entries(attrs||{})) span.setAttribute(k,String(v));
      const out=await fn();
      span.setAttribute('launchgate.verdict',out?.report?.verdict||'unknown');
      span.setAttribute('launchgate.reliability_score',out?.report?.reliabilityScore??-1);
      return out;
    }catch(e){ span.recordException?.(e); throw e; } finally{ span.end(); }
  });
}
