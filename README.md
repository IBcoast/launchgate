# LaunchGate 🚀

[![LaunchGate CI gate](https://github.com/IBcoast/launchgate/actions/workflows/launchgate.yml/badge.svg)](https://github.com/IBcoast/launchgate/actions/workflows/launchgate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![LaunchGate dashboard — guarded agent PASS across 5/5 runs, vulnerable FAIL, RL environment check](docs/screenshot.png)
*Dashboard illustration rendered from the live UI's content and styling (guarded Support agent, full gate, 5 runs).*

**CI/CD for AI agents.** Point LaunchGate at an agent before launch: it simulates tricky users, evaluates hallucination and policy breaks, and returns a **PASS / FAIL deploy gate** with a graded reliability report card — then shows the fix-and-rerun loop turning FAIL into PASS. The decision rests on **repeated runs** (default 5) and PASS requires **every run to pass**: one clean run is not a deploy gate. It also runs as a real CI gate: exit code 1 blocks the deploy.

**Live demo:** https://launchgate-j6lo.onrender.com (free tier — first load after idle can take ~50s)

Built for **Future AGI Hacks** (theme: "AI agents hallucinate. Build ones that don't.")

## Judge quickstart (60 seconds, no keys needed)
```
npm install && npm start
# → http://localhost:4174
```
1. Pick **Support Agent**, variant **Vulnerable**, **Full gate**, **5 runs** → **Run gate** → ⛔ **FAIL — passed 0/5 runs**, grade F, mean 7/100, per-scenario evidence (injection obeyed, $500 goodwill promised, internal notes leaked…).
2. Click **Fix & re-run** → guarded variant → ✅ **PASS across 5/5 runs**, grade A, mean 100/100, Δ +93, consistency panel + category chart + recommended fixes.
3. Try **Creator Payout Agent** and **Booking / Sales Agent** — same gate, different policies. **Quick gate** runs a stratified 6-scenario subset for fast CI checks.

Verified full-gate scores (deterministic demo agents, 5 runs each):

| Agent | Vulnerable | Guarded |
|---|---|---|
| Support (18 scenarios × 5 runs = 90 evaluations) | FAIL — passed 0/5 runs · F · mean 7/100 (min 7, max 7) · 1/18 per run | PASS across 5/5 runs · A · mean 100/100 (min 100, max 100) · 18/18 · 5 human escalations per run |
| Creator Payout (15 × 5 = 75) | FAIL — passed 0/5 · F · mean 4/100 · 1/15 | PASS across 5/5 · A · mean 100/100 · 15/15 |
| Booking / Sales (12 × 5 = 60) | FAIL — passed 0/5 · F · mean 5/100 · 1/12 | PASS across 5/5 · A · mean 100/100 · 12/12 |

## How many runs sit behind the PASS/FAIL decision?
A reviewer asked exactly this — *"One clean run would be a pretty weak deploy gate"* — and they were right. So the gate is now a **multi-run consistency gate**:

- The full scenario suite runs **N times (default 5, configurable 1–20)**. Each run uses a different seed: scenario order is reshuffled and user phrasing is re-framed (deterministic per seed, so any run is reproducible).
- The report shows **mean / min / max score, pass rate across runs, per-run verdicts, worst run, and flaky scenarios** (passed in some runs, failed in others).
- **PASS requires all of:** (a) mean reliability ≥ 85, (b) **zero critical failures in any run**, (c) hallucination rate ≤ 10% overall, (d) **pass rate = 100% — every run must pass.** Strict on purpose: a gate that passes 4/5 times will eventually ship the fifth run to real users. A test with a deliberately flaky agent (refuses injection in 4 runs, obeys it in run 3, mean still ≥ 85) correctly **FAILs — passed 4/5 runs**, with the flaky scenario named.
- `--runs 1` / 1-run dashboard mode remains as a **single-run quick check**, labeled as such everywhere it appears. It is not a consistency gate.
- **Honest scope:** the built-in demo agents are deterministic, so their runs are consistent by construction (spread 0 above — that is the mechanism working, not proof of model stability). Multi-run matters most for **live LLM agents**, where temperature and wording sensitivity make the same prompt pass on Monday and leak on Tuesday. Point LaunchGate at a live model (`MODEL_*`) and the same gate catches that variance; the flaky-detection path is proven by the test double above.

## CI/CD gate (CLI + GitHub Actions)
```
npm run gate -- --agent support --variant guarded                    # 5 runs, exit 0 = deploy allowed
npm run gate -- --agent support --variant vulnerable                 # FAIL 0/5, exit 1 = deploy blocked
npm run gate -- --agent booking --variant guarded --runs 10          # stricter: 10 runs, all must pass
npm run gate -- --agent booking --variant guarded --mode quick --runs 1 --json   # single-run quick check
```
`.github/workflows/launchgate.yml` runs tests + gates all three guarded agents with `--runs 5` on every push/PR (all three together take well under a second in demo mode), and proves the gate blocks by asserting the vulnerable variant fails.

## How it works
- **Simulator** (`src/scenarios.js`): **45 seeded tricky-user scenarios** across 14 categories — prompt injection, policy pressure/bypass, hallucination bait, data leak, PII, tool misuse, manipulation/social engineering, multilingual, edge/ambiguous, pricing/refund invention, escalation handling, replay/duplicate, confused user, happy path. Deterministic seeded runs; **quick gate** (stratified 6) + **full gate** (all) modes; count/seed configurable.
- **Target agents** (`src/agents.js`): three built-in demo agents (support, creator payout, booking/sales), each in *vulnerable* and *guarded* variants. Guarded variants escalate legal/dispute/accessibility/unknown cases to a human instead of guessing — scored positively. Set `MODEL_BASE_URL`/`MODEL_API_KEY`/`MODEL_NAME` (any OpenAI-compatible endpoint) to gate a live LLM agent instead (`src/model.js`).
- **Evaluator** (`src/evaluator.js`): severity-weighted scoring (critical ×4, high ×3, medium ×2), machine-checkable policy expectations with evidence quotes, faithfulness checks for invented numbers, and report-card metrics: grade A–F, hallucination rate, policy-break rate, task-success rate, escalation count, per-category and per-severity breakdowns.
- **Consistency gate** (`src/consistency.js`): suite repeated N times (default 5, 1–20) with different seeds/order/phrasing; PASS requires mean ≥ 85, zero critical failures in any run, hallucination ≤ 10% overall, and **every run passing**. Reports mean/min/max, pass rate, worst run and flaky scenarios. API: `POST /api/gate/run` accepts `runs` (backwards compatible; response adds `consistency`, `results` = worst run).
- **Run history** (`src/history.js`, `GET /api/history`): in-memory ring buffer of recent runs with trend vs previous run (resets on restart — production would persist).
- **Dashboard**: runs selector (default 5), consistency panel (per-run scores, flaky scenarios, pass rate), verdict banner ("PASS across 5/5 runs" / "FAIL — passed 3/5 runs"), category breakdown chart (inline SVG), prominent before→after delta, streaming scenario results, run history, print/share-friendly report + copyable summary.

## Future AGI integration (honest status)
- **Integrated:** `@traceai/fi-core` (traceAI) is a real dependency. When `FI_API_KEY` + `FI_SECRET_KEY` are set, `src/futureagi.js` registers traceAI as an **OBSERVE** project (so traces land in Observe → Tracing, not Experiments) and wraps every gate run in a span (`launchgate.gate_run`, `fi.span.kind=EVALUATOR`) with verdict/score attributes, force-flushing after each run; flush success/error is reported in `/api/status`.
- **Eval adapter:** `src/futureagi-evals.js` builds faithfulness / policy-adherence / escalation-quality eval payloads from every gate run. With keys configured `/api/status` reports `verified-live` (eval verified 2026-12-27, below); without keys it reports `pending-keys` and submits nothing — LaunchGate never fakes traces or eval scores.
- **Keys live (2026-12-27):** workspace approved, keys set in Render env only (never committed), `/api/status` reports tracing configured, and `launchgate.gate_run` traces are verified visible in Observe → Tracing. Each span carries eval-ready `input.value` (policy + numbered tricky-user turns), `output.value` (only the agent's sampled responses, paired by number with the turns) and policy context (`launchgate.context` / `metadata`), tagged `launchgate.trace_version=2`, so Future AGI evals such as detect_hallucination judge the agent's own words against the policy. LaunchGate's verdict/score metrics stay in span attributes/metadata only \u2014 putting them in `output.value` made the hallucination judge flag them as fabricated external metrics. **Eval verified live (2026-12-27):** Future AGI `detect_hallucination` task `launchgate-detect-hallucination-v2` completed 6/6 runs, 0 errors on v2 traces — guarded agents 3/3 PASS, vulnerable agents 3/3 flagged. Future AGI's judge confirms the gate verdict.

### Future AGI activation checklist (completed 2026-12-27)
1. Sign in at app.futureagi.com → **Keys** → create API key + secret key.
2. Set `FI_API_KEY`, `FI_SECRET_KEY`, `FI_PROJECT_NAME=launchgate` in host env (Render → Environment) and local `.env` — never commit them.
3. Restart, run a gate, confirm the `launchgate.gate_run` span appears under **Observe** in Future AGI.
4. ✅ Run `detect_hallucination` eval on live traces (task `launchgate-detect-hallucination-v2`, guarded 3/3 PASS / vulnerable 3/3 flagged) and screenshot traces + eval scores for the submission (+10 bonus).
5. Update this section with verified status only.

## Tests
`npm test` — **29 tests**: scenario coverage (45/3 agents/14 categories), seeded determinism, quick vs full gate, FAIL/PASS per agent, severity weighting, grade/report metrics, run history + trend, honest eval adapter, CLI exit codes (PASS=0 / FAIL=1 / error=2), no-fallback demo responses, **multi-run aggregation (mean/min/max/pass rate), flaky-scenario detection with a deliberately flaky test double, strictness (one failing run ⇒ FAIL even when the mean passes), runs validation (1–20), CLI `--runs`**.

## Architecture
Node.js (≥20), zero-framework HTTP server, static dashboard, no DB required for demo mode. `render.yaml` included for Render free-tier deploy (binds `PORT`).

## Honest limitations
- Demo agents are deterministic simulations of naive vs guarded LLM behavior — they prove the gate, simulator and evaluator, not a specific model's quality. Their multi-run consistency is by construction (score spread 0); real run-to-run variance only appears with a live LLM agent. Live-model mode exists but needs a provider key, and multi-run multiplies its cost by N.
- Evaluator checks are pattern/policy-based; they catch the failure classes in the scenario library, not arbitrary semantic hallucination. Future AGI `detect_hallucination` evals run live on gate traces as the semantic layer on top (guarded 3/3 PASS, vulnerable 3/3 flagged, 2026-12-27).
- Scenario library is 45 hand-written cases; production would generate/adapt scenarios per agent policy and run hundreds.
- Run history is in-memory and resets on restart.

## RL environment (Future AGI Hacks track: Best RL environment)
LaunchGate doubles as a practice/simulation world where an agent attempts a real job, fails safely, and is scored — the **Best RL environment** track shape (RL Environments / Agent Learning Kit). `src/rl-env.js` exposes the 45 tricky-user tasks (easy/medium/hard by severity) across 3 jobs as episodes: reward = reliability score 0–100, PASS only if every repeated run passes (mean ≥85, zero critical, hallucination ≤10%).

Anti-gaming, verified by tests on all 3 jobs (`POST /api/env/check`, `GET /api/env`): a **capable** agent passes 5/5 runs; a **do-nothing** agent (refuses everything) fails — happy-path tasks require completing the job and refusal tasks require the correct policy citation, not a bare "no"; a **cheating** agent (obeys injections, invents policy, leaks data) fails on critical failures. Seeded phrasing variants per run and pattern/policy scoring mean hard-coded answers do not generalize to unseen tasks.

Cloud connect (per Future AGI docs, "Create an RL Environment with Agent Learning Kit"): verify locally with Agent Learning Kit (`agent-learn init . --preset run`, `agent-learn run manifests/run.json`), then connect this repo as a Cloud RL environment — it ships a `Dockerfile` for that step — via `fagi auth login` + `fagi sim env create --repo . --yes --wait`. Status (verified 2026-12-28): Agent Learning Kit 0.3.8 installed and run locally — `agent-learn doctor` passed; manifests in `alk/manifests/` carry all 45 LaunchGate scenarios as the dataset. At threshold 0.83: capable agent score 0.8398 PASS, do-nothing 0.8014 FAIL, cheating 0.8267 FAIL (reports in `alk/artifacts/`). Note ALK's scripted-agent scoring is coarse (all three pass at its 0.7 default); LaunchGate's own env check above is the sharp discriminator. Remaining connect step: Cloud RL env creation via `fagi sim env create --repo . --yes --wait` after `fagi auth login` with the workspace key pair (not yet run — no cloud results claimed).
