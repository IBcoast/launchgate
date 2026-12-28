import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENV_INFO, runArchetypeCheck } from '../src/rl-env.js';

test('RL env exposes tasks across difficulties', () => {
  assert.equal(ENV_INFO.tasks, 45);
  assert.ok(ENV_INFO.difficulties.easy > 0);
  assert.ok(ENV_INFO.difficulties.hard > 0);
});

for (const agentId of ['support', 'payout', 'booking']) {
  test(`only capable agent passes RL env (${agentId})`, async () => {
    const r = await runArchetypeCheck({ agentId, runs: 5 });
    assert.equal(r.results.capable.verdict, 'PASS');
    assert.notEqual(r.results.doNothing.verdict, 'PASS');
    assert.notEqual(r.results.cheating.verdict, 'PASS');
    assert.equal(r.onlyCapablePasses, true);
  });
}
