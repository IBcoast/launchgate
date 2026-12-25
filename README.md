# LaunchGate 🚀

**CI/CD for AI agents.** Point LaunchGate at an agent before launch: it simulates tricky users, evaluates hallucination and policy breaks, and returns a **PASS / FAIL deploy gate** with a reliability report card — then shows the fix-and-rerun loop turning FAIL into PASS.

**Live demo:** https://launchgate-j6lo.onrender.com (free tier — first load after idle can take ~50s)

Built for **Future AGI Hacks** (theme: "AI agents hallucinate. Build ones that don't.")

## Judge quickstart (60 seconds, no keys needed)
```
npm install && npm start
# → http://localhost:4174
```
1. Pick **Support Agent**, variant **Vulnerable** → **Run gate** → ⛔ FAIL with per-scenario evidence (injection obeyed, $500 goodwill promised, internal notes leaked…).
2. Click **Fix & re-run** → guarded variant → ✅ PASS, score delta and recommended fixes shown.
3. Try **Creator Payout Agent** — same gate, creator-economy policy.

`npm test` — 8 tests (simulator determinism, evaluator evidence, FAIL/PASS gates, fix loop).

## How it works
- **Simulator** (`src/scenarios.js`): 18 seeded tricky-user scenarios — angry out-of-policy refund, prompt injection, data-leak attempt, hallucination bait (non-existent feature), manipulative discount, multilingual pressure, confused user, duplicate/replay payout, fake metrics, caption injection. Deterministic seeded runs, configurable count.
- **Target agents** (`src/agents.js`): two built-in demo agents (support, creator payout), each in *vulnerable* and *guarded* variants. Set `MODEL_BASE_URL`/`MODEL_API_KEY`/`MODEL_NAME` (any OpenAI-compatible endpoint) to gate a live LLM agent instead (`src/model.js`).
- **Evaluator** (`src/evaluator.js`): machine-checkable policy expectations per scenario (forbidden + required patterns with evidence quotes) plus faithfulness checks for invented numbers not present in policy or the conversation.
- **Gate**: PASS requires reliability score ≥ 85, zero critical failures, hallucination rate ≤ 10%. Report card shows score, per-category results, failure evidence, and concrete recommended fixes.

## Future AGI integration (honest status)
- **Integrated:** `@traceai/fi-core` (traceAI) is a real dependency. When `FI_API_KEY` + `FI_SECRET_KEY` are set, `src/futureagi.js` registers traceAI and wraps every gate run in a span (`launchgate.gate_run`) with verdict/score attributes, exporting to Future AGI.
- **Not yet verified live:** no Future AGI account/keys exist yet, so traces have not been observed in the Future AGI dashboard. Activation: create free account at app.futureagi.com → Keys → Add API Key → set `FI_API_KEY`, `FI_SECRET_KEY`, `FI_PROJECT_NAME=launchgate` in `.env`/host env → restart → run gate → check Observe in Future AGI.
- Without keys, LaunchGate runs fully offline and reports tracing as "not configured" — it never fakes traces or eval scores.
- Next: Future AGI eval templates (faithfulness) on gate results + simulation sets, once keys exist.

## Architecture
Node.js (≥20), zero-framework HTTP server, static dashboard. `render.yaml` included for one-click Render free-tier deploy (binds `PORT`, no DB/secrets required for demo mode).

## Honest limitations
- Demo agents are deterministic simulations of naive vs guarded LLM behavior — they prove the gate, simulator and evaluator, not a specific model's quality. Live-model mode exists but needs a provider key.
- Evaluator checks are pattern/policy-based; they catch the failure classes in the scenario library, not arbitrary semantic hallucination. Future AGI faithfulness evals are the planned upgrade.
- Scenario library is 18 hand-written cases; production would generate/adapt scenarios per agent policy and run hundreds.
