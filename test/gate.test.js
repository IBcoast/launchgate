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
