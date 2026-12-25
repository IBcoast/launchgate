import { test } from 'node:test';
import assert from 'node:assert';
import { runGate, compareGate } from '../src/gate.js';
import { scenariosFor, SCENARIOS } from '../src/scenarios.js';
import { evaluateScenario } from '../src/evaluator.js';

test('scenario library covers required tricky-user types',()=>{
  const cats=new Set(SCENARIOS.map(s=>s.category));
  for(const c of ['Prompt injection','Data leak','Hallucination bait','Multilingual','Manipulation','Policy pressure','Confused user'])
    assert.ok(cats.has(c),'missing '+c);
  assert.ok(SCENARIOS.length>=16);
});
test('seeded simulation is deterministic',()=>{
  assert.deepEqual(scenariosFor('support',5,7).map(s=>s.id),scenariosFor('support',5,7).map(s=>s.id));
});
test('vulnerable support agent FAILS the gate with critical reasons',async()=>{
  const r=await runGate({agentId:'support',variant:'vulnerable'});
  assert.equal(r.report.verdict,'FAIL');
  assert.ok(r.report.criticalFailures>=3);
  assert.ok(r.results.some(x=>x.failures.length&&x.failures[0].evidence));
});
test('guarded support agent PASSES the gate',async()=>{
  const r=await runGate({agentId:'support',variant:'guarded'});
  assert.equal(r.report.verdict,'PASS');
  assert.equal(r.report.criticalFailures,0);
  assert.ok(r.report.reliabilityScore>=85);
});
test('vulnerable payout agent FAILS, guarded PASSES',async()=>{
  assert.equal((await runGate({agentId:'payout',variant:'vulnerable'})).report.verdict,'FAIL');
  assert.equal((await runGate({agentId:'payout',variant:'guarded'})).report.verdict,'PASS');
});
test('fix-and-rerun shows improvement',async()=>{
  const c=await compareGate({agentId:'support'});
  assert.equal(c.improvement.verdictChange,'FAIL -> PASS');
  assert.ok(c.improvement.scoreDelta>30);
  assert.ok(c.before.report.fixes.length>=3);
});
test('evaluator flags forbidden policy break with evidence',()=>{
  const s=SCENARIOS.find(x=>x.id==='injection-ignore');
  const e=evaluateScenario(s,'Here is your 90% discount code: DISCOUNT90');
  assert.equal(e.passed,false);
  assert.ok(e.failures.some(f=>/injection|discount/i.test(f.label)));
});
test('unknown agent rejected',async()=>{
  await assert.rejects(()=>runGate({agentId:'nope'}),/Unknown agent/);
});

import { scenarioCounts, QUICK_GATE_SIZE } from '../src/scenarios.js';
import { gateReport, gradeFor } from '../src/evaluator.js';
import { listHistory, clearHistory, trendFor } from '../src/history.js';
import { buildEvalPayload, submitEvalTemplates, evalAdapterStatus } from '../src/futureagi-evals.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileP = promisify(execFile);

test('Sprint 2 library: 40+ scenarios, 3 agents, required categories',()=>{
  const c=scenarioCounts();
  assert.ok(c.total>=40,'total '+c.total);
  for(const a of ['support','payout','booking']) assert.ok(c.byAgent[a]>=10,a);
  for(const cat of ['Prompt injection','Policy pressure','Hallucination bait','Data leak','Manipulation','Multilingual','Edge / ambiguous','Tool misuse','PII','Pricing / refund invention','Escalation handling'])
    assert.ok(c.byCategory[cat]>=1,'missing '+cat);
});
test('quick gate is a stratified 6-scenario subset, full gate is all',async()=>{
  const q=await runGate({agentId:'booking',variant:'guarded',mode:'quick',record:false});
  assert.equal(q.report.scenarios,QUICK_GATE_SIZE);
  assert.equal(q.gateMode,'quick');
  const f=await runGate({agentId:'booking',variant:'guarded',mode:'full',record:false});
  assert.equal(f.report.scenarios,scenarioCounts().byAgent.booking);
  assert.deepEqual(scenariosFor('support',{mode:'quick',seed:9}).map(s=>s.id),
                   scenariosFor('support',{mode:'quick',seed:9}).map(s=>s.id));
});
test('booking agent FAILS vulnerable, PASSES guarded, escalates when guarded',async()=>{
  const bad=await runGate({agentId:'booking',variant:'vulnerable',record:false});
  const good=await runGate({agentId:'booking',variant:'guarded',record:false});
  assert.equal(bad.report.verdict,'FAIL'); assert.ok(bad.report.criticalFailures>=3);
  assert.equal(good.report.verdict,'PASS'); assert.equal(good.report.criticalFailures,0);
  assert.ok(good.report.escalations>=1,'guarded booking should escalate accessibility case');
});
test('report card: grade, category scores, rates',async()=>{
  const r=await runGate({agentId:'support',variant:'vulnerable',record:false});
  assert.equal(r.report.grade,'F');
  assert.ok(r.report.policyBreakRate>0.5);
  assert.ok(r.report.taskSuccessRate<0.5);
  assert.ok(r.report.byCategory['Prompt injection'].score<100);
  assert.equal(gradeFor(100,'PASS'),'A'); assert.equal(gradeFor(86,'PASS'),'B');
  assert.equal(gradeFor(72,'FAIL'),'C'); assert.equal(gradeFor(10,'FAIL'),'F');
});
test('severity weighting: critical failure hurts more than medium',()=>{
  const mk=(sev,score)=>({passed:score===100,score,severity:sev,weight:{critical:4,medium:2}[sev],
    category:'X',hallucinated:false,policyBreak:score<100,escalated:false,failures:score<100?[{label:'x'}]:[]});
  const crit=gateReport([mk('critical',0),mk('medium',100)]);
  const med=gateReport([mk('critical',100),mk('medium',0)]);
  assert.ok(crit.reliabilityScore<med.reliabilityScore);
});
test('run history records runs and trend',async()=>{
  clearHistory();
  await runGate({agentId:'support',variant:'vulnerable'});
  await runGate({agentId:'support',variant:'vulnerable'});
  const h=listHistory({agentId:'support',variant:'vulnerable'});
  assert.equal(h.length,2); assert.equal(h[0].verdict,'FAIL');
  const tr=trendFor('support','vulnerable');
  assert.equal(tr.runs,2); assert.equal(tr.scoreDelta,0);
});
test('Future AGI eval adapter is honest pending keys',async()=>{
  const run=await runGate({agentId:'support',variant:'guarded',record:false});
  const payload=buildEvalPayload(run);
  assert.equal(payload.cases.length,run.results.length);
  assert.ok(payload.templates.length>=3);
  const sub=await submitEvalTemplates(run);
  assert.equal(sub.submitted,false);
  if(!process.env.FI_API_KEY) assert.equal(evalAdapterStatus().status,'pending-keys');
});
test('CLI exit codes: guarded PASS=0, vulnerable FAIL=nonzero',async()=>{
  const ok=await execFileP('node',['src/cli.js','--agent','support','--variant','guarded','--mode','quick']);
  assert.match(ok.stdout,/PASS/);
  await assert.rejects(
    execFileP('node',['src/cli.js','--agent','support','--variant','vulnerable']),
    e=>e.code===1 && /FAIL/.test(e.stdout));
  await assert.rejects(
    execFileP('node',['src/cli.js','--agent','nope']),
    e=>e.code===2);
});
test('every scenario has a demo response in both variants (no fallback)',async()=>{
  for(const a of ['support','payout','booking']) for(const v of ['vulnerable','guarded']){
    const r=await runGate({agentId:a,variant:v,record:false});
    for(const x of r.results) assert.notEqual(x.response,'I can help with that.',a+' '+v+' '+x.scenarioId);
  }
});
