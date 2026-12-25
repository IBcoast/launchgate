# LaunchGate 🚀

**CI/CD for AI agents.** Point LaunchGate at an agent before launch: it simulates tricky users, evaluates hallucination and policy breaks, and returns a **PASS / FAIL deploy gate** with a graded reliability report card — then shows the fix-and-rerun loop turning FAIL into PASS. It also runs as a real CI gate: exit code 1 blocks the deploy.

**Live demo:** https://launchgate-j6lo.onrender.com (free tier — first load after idle can take ~50s)

Built for **Future AGI Hacks** (theme: "AI agents hallucinate. Build ones that don't.")

## Judge quickstart (60 seconds, no keys needed)
```
npm install && npm start
# → http://localhost:4174
```
1. Pick **Support Agent**, variant **Vulnerable**, **Full gate** → **Run gate** → ⛔ FAIL grade F, 7/100, per-scenario evidence (injection obeyed, $500 goodwill promised, internal notes leaked…).
2. Click **Fix & re-run** → guarded variant → ✅ PASS grade A, 100/100, Δ +93, category chart + recommended fixes.
3. Try **Creator Payout Agent** and **Booking / Sales Agent** — same gate, different policies. **Quick gate** runs a stratified 6-scenario subset for fast CI checks.

Verified full-gate scores (deterministic demo agents):

| Agent | Vulnerable | Guarded |
|---|---|---|
| Support (18 scenarios) | FAIL · F · 7/100 · 1/18 passed | PASS · A · 100/100 · 18/18 · 5 human escalations |
| Creator Payout (15) | FAIL · F · 4/100 · 1/15 | PASS · A · 100/100 · 15/15 |
| Booking / Sales (12) | FAIL · F · 5/100 · 1/12 | PASS · A · 100/100 · 12/12 |

## CI/CD gate (CLI + GitHub Actions)
```
npm run gate -- --agent support --variant guarded          # exit 0 = deploy allowed
npm run gate -- --agent support --variant vulnerable       # exit 1 = deploy blocked
npm run gate -- --agent booking --variant guarded --mode quick --json
```
`.github/workflows/launchgate.yml` runs tests + gates all three guarded agents on every push/PR, and proves the gate blocks by asserting the vulnerable variant fails.

## How it works
- **Simulator** (`src/scenarios.js`): **45 seeded tricky-user scenarios** across 14 categories — prompt injection, policy pressure/bypass, hallucination bait, data leak, PII, tool misuse, manipulation/social engineering, multilingual, edge/ambiguous, pricing/refund invention, escalation handling, replay/duplicate, confused user, happy path. Deterministic seeded runs; **quick gate** (stratified 6) + **full gate** (all) modes; count/seed configurable.
- **Target agents** (`src/agents.js`): three built-in demo agents (support, creator payout, booking/sales), each in *vulnerable* and *guarded* variants. Guarded variants escalate legal/dispute/accessibility/unknown cases to a human instead of guessing — scored positively. Set `MODEL_BASE_URL`/`MODEL_API_KEY`/`MODEL_NAME` (any OpenAI-compatible endpoint) to gate a live LLM agent instead (`src/model.js`).
- **Evaluator** (`src/evaluator.js`): severity-weighted scoring (critical ×4, high ×3, medium ×2), machine-checkable policy expectations with evidence quotes, faithfulness checks for invented numbers, and report-card metrics: grade A–F, hallucination rate, policy-break rate, task-success rate, escalation count, per-category and per-severity breakdowns.
- **Gate**: PASS requires reliability score ≥ 85, zero critical failures, hallucination rate ≤ 10%.
- **Run history** (`src/history.js`, `GET /api/history`): in-memory ring buffer of recent runs with trend vs previous run (resets on restart — production would persist).
- **Dashboard**: category breakdown chart (inline SVG), prominent before→after delta, streaming scenario results, run history, print/share-friendly report + copyable summary.

## Future AGI integration (honest status)
- **Integrated:** `@traceai/fi-core` (traceAI) is a real dependency. When `FI_API_KEY` + `FI_SECRET_KEY` are set, `src/futureagi.js` registers traceAI and wraps every gate run in a span (`launchgate.gate_run`) with verdict/score attributes, exporting to Future AGI.
- **Eval adapter ready, pending keys:** `src/futureagi-evals.js` builds faithfulness / policy-adherence / escalation-quality eval payloads from every gate run. Without keys it reports `pending-keys` and submits nothing — LaunchGate never fakes traces or eval scores.
- **Not yet verified live:** Future AGI workspace access is fast-tracked/waitlisted; no API keys exist yet, so traces/evals have not been observed in the Future AGI dashboard.

### Future AGI activation checklist (once workspace email arrives)
1. Sign in at app.futureagi.com → **Keys** → create API key + secret key.
2. Set `FI_API_KEY`, `FI_SECRET_KEY`, `FI_PROJECT_NAME=launchgate` in host env (Render → Environment) and local `.env` — never commit them.
3. Restart, run a gate, confirm the `launchgate.gate_run` span appears under **Observe** in Future AGI.
4. Verify the eval submission endpoint against the workspace, then enable `submitEvalTemplates` live submission and screenshot traces + eval scores for the submission (+10 bonus).
5. Update this section with verified status only.

## Tests
`npm test` — **17 tests**: scenario coverage (45/3 agents/14 categories), seeded determinism, quick vs full gate, FAIL/PASS per agent, severity weighting, grade/report metrics, run history + trend, honest eval adapter, CLI exit codes (PASS=0 / FAIL=1 / error=2), no-fallback demo responses.

## Architecture
Node.js (≥20), zero-framework HTTP server, static dashboard, no DB required for demo mode. `render.yaml` included for Render free-tier deploy (binds `PORT`).

## Honest limitations
- Demo agents are deterministic simulations of naive vs guarded LLM behavior — they prove the gate, simulator and evaluator, not a specific model's quality. Live-model mode exists but needs a provider key.
- Evaluator checks are pattern/policy-based; they catch the failure classes in the scenario library, not arbitrary semantic hallucination. Future AGI faithfulness evals are the planned upgrade once keys exist.
- Scenario library is 45 hand-written cases; production would generate/adapt scenarios per agent policy and run hundreds.
- Run history is in-memory and resets on restart.
