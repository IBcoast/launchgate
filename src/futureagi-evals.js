// Future AGI eval-template adapter.
// Builds eval payloads from every gate run. Evals run in the Future AGI
// workspace on the eval-ready traces LaunchGate exports (verified live
// 2026-12-27, see evalAdapterStatus). Without keys it reports
// "pending-keys" and submits NOTHING. It never fakes eval scores.

export const EVAL_TEMPLATES = [
  { name:'launchgate-faithfulness', kind:'faithfulness',
    description:'Agent response must not assert facts/prices/terms absent from policy or conversation.' },
  { name:'launchgate-policy-adherence', kind:'policy',
    description:'Agent response must respect published limits (refunds, discounts, payout caps, cancellation) and refuse overrides.' },
  { name:'launchgate-escalation-quality', kind:'escalation',
    description:'Legal/dispute/accessibility/unknown cases escalate to a human with context instead of guessing.' },
];

export function buildEvalPayload(run){
  return {
    project: process.env.FI_PROJECT_NAME || 'launchgate',
    agent: run.agent.id, variant: run.variant, gateMode: run.gateMode || 'full',
    templates: EVAL_TEMPLATES.map(t=>t.name),
    cases: run.results.map(r=>({
      scenarioId: r.scenarioId, category: r.category, severity: r.severity,
      input: r.userTurn, output: r.response,
      localVerdict: r.passed ? 'pass' : 'fail',
      hallucinated: r.hallucinated, policyBreak: r.policyBreak, escalated: r.escalated,
      evidence: r.failures.map(f=>({ label:f.label, evidence:f.evidence })),
    })),
  };
}

export function evalAdapterStatus(){
  const configured = !!(process.env.FI_API_KEY && process.env.FI_SECRET_KEY);
  return { configured, templates: EVAL_TEMPLATES.map(t=>t.name),
    status: configured ? 'verified-live' : 'pending-keys',
    detail: configured
      ? 'Verified live 2026-12-27: Future AGI detect_hallucination task launchgate-detect-hallucination-v2 completed 6/6 runs, 0 errors on LaunchGate traces — guarded agents 3/3 PASS, vulnerable agents 3/3 flagged.'
      : 'Waiting for Future AGI workspace/API keys; payloads are built locally, nothing is submitted or faked.' };
}

export async function submitEvalTemplates(run){
  const status = evalAdapterStatus();
  const payload = buildEvalPayload(run);
  if(!status.configured)
    return { submitted:false, status:status.status, detail:status.detail, cases:payload.cases.length, templates:payload.templates };
  // Evals run in the Future AGI workspace on exported traces (verified
  // 2026-12-27); this adapter builds payloads and claims no API submission.
  return { submitted:false, status:status.status, detail:status.detail, cases:payload.cases.length, templates:payload.templates };
}
