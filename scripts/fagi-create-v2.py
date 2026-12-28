#!/usr/bin/env python3
"""Create launchgate-rl-env-v2 fresh and finish its builder job.

v1 (5720079c...) ended state=failed/stage=failed (terminal, run #6) after the
builder's open question was never satisfied. fagi 0.3.1 `sim env create` has
NO prompt/description flag — repo mode only (--repo/--name/--count/--config/
--secret/--connector/--artifacts/--yes/--dry-run/--wait). So the complete spec
lives in SIMULATION_ENVIRONMENT.md at the repo root, which the builder scans:
no external credentials (FI_*/MODEL_* are optional), 45 scenarios
easy/medium/hard, anti-gaming = only a capable agent passes.

This script:
  * dry-runs first (free preflight; publishes ready_to_submit + checks)
  * creates v2 ONCE with --count 45 --yes; if v2 already exists in list,
    resumes it instead (rerun never double-charges a create)
  * answers builder questions (approve confirmations; structured choice +
    --reply-to for options; contextual answer otherwise), max 8 questions
  * STOPS IMMEDIATELY on state/stage failed or canceled — no retry loops
  * on completion: show + save draft, summary prints BUILD COMPLETED
"""
import hashlib, json, os, subprocess, sys, time

NAME = "launchgate-rl-env-v2"
SUMMARY = os.environ.get("GITHUB_STEP_SUMMARY")
LOG = open("build-log.txt", "a")

def log(msg):
    print(msg, flush=True); LOG.write(str(msg) + "\n"); LOG.flush()

def summary(text):
    if SUMMARY:
        with open(SUMMARY, "a") as f: f.write(text + "\n")

def run(args, outfile=None):
    p = subprocess.run(args, capture_output=True, text=True, timeout=1200)
    if outfile:
        open(outfile, "w").write(p.stdout)
        open(outfile + ".stderr", "w").write(p.stderr)
    log(f"$ {' '.join(args[:8])}... exit={p.returncode}")
    return p

def load(path):
    try: return json.loads(open(path).read())
    except Exception: return {}

def find_question(data):
    if isinstance(data, dict):
        for k in ("question", "needs_input", "open_question", "blocking_question", "input_request"):
            v = data.get(k)
            if isinstance(v, dict) and v: return v
            if isinstance(v, str) and v.strip(): return {"text": v}
        for v in data.values():
            q = find_question(v)
            if q: return q
    elif isinstance(data, list):
        for v in data:
            q = find_question(v)
            if q: return q
    return None

def q_field(q, *names):
    for n in names:
        if q.get(n) not in (None, "", []): return q[n]
    return None

def q_text(q):
    t = q_field(q, "text", "message", "prompt", "question", "title", "body", "content")
    return t if isinstance(t, str) else json.dumps(q)[:1500]

def q_options(q):
    o = q_field(q, "options", "choices", "answers") or []
    return [str(q_field(opt, "label", "text", "title", "value", "name") or opt)
            if isinstance(opt, dict) else str(opt) for opt in o]

def pick_option(options):
    best, best_score = 1, -999
    for i, opt in enumerate(options, 1):
        s = opt.lower(); score = 0
        for w, pts in [("proceed", 5), ("approve", 5), ("continue", 4), ("yes", 3),
                       ("recommended", 4), ("default", 3), ("skip", 3), ("none", 3),
                       ("no credential", 6), ("without", 2), ("keep", 2),
                       ("cancel", -10), ("stop", -10), ("discard", -10), ("delete", -10),
                       ("provide", -4), ("enter", -3), ("api key", -4), ("secret", -4)]:
            if w in s: score += pts
        if score > best_score: best, best_score = i, score
    return best

ANSWER = (
    "Proceed and finish building per SIMULATION_ENVIRONMENT.md in the repo. "
    "No external credentials are needed or available: FI_API_KEY/FI_SECRET_KEY "
    "and MODEL_* are optional integrations, the app runs fully without them - "
    "skip all credential/secret setup. Keep 45 scenarios, easy/medium/hard, "
    "across support, creator-payout and booking jobs; reward = reliability "
    "0-100; PASS needs mean >=85, zero critical failures, hallucination <=10%, "
    "every run passing. Anti-gaming: only a capable agent passes; do-nothing "
    "and cheating/injection-obeying agents fail. Design approved - go ahead. "
    "If choosing, pick the recommended/default option that continues the build."
)

def state_of(data):
    return {k: data.get(k) for k in
            ("state", "status", "stage", "conversation_state", "job_state") if k in data}

def is_terminal_bad(state):
    vals = {str(v).lower() for v in state.values()}
    return bool(vals & {"failed", "canceled", "cancelled", "error"})

def find_existing():
    p = run(["fagi", "sim", "env", "list", "--no-input", "--json"], "env-list-before.json")
    data = load("env-list-before.json")
    for item in data.get("results", []) if isinstance(data, dict) else []:
        agent = item.get("agent") or {}
        if agent.get("name") == NAME or item.get("name") == NAME:
            return item.get("id") or agent.get("id")
    return None

def create():
    # Free preflight: uploads + credential scan, creates nothing.
    p = run(["fagi", "sim", "env", "create", "--repo", ".", "--name", NAME,
             "--count", "45", "--config", "FI_PROJECT_NAME=launchgate",
             "--config", "PORT=4174", "--dry-run", "--json"], "dry-run.json")
    dry = load("dry-run.json")
    summary(f"\nDry-run exit={p.returncode} ready_to_submit="
            f"`{dry.get('ready_to_submit')}` checks=`{json.dumps(dry.get('checks'))[:800]}`")
    log(f"dry-run ready_to_submit={dry.get('ready_to_submit')}")
    # Charged create (spec in SIMULATION_ENVIRONMENT.md; no prompt flag exists).
    p = run(["fagi", "sim", "env", "create", "--repo", ".", "--name", NAME,
             "--count", "45", "--config", "FI_PROJECT_NAME=launchgate",
             "--config", "PORT=4174", "--yes", "--json"], "create.json")
    data = load("create.json")
    env_id = (data.get("id") or data.get("job_id") or data.get("environment_id")
              or (data.get("environment") or {}).get("id"))
    log(f"create exit={p.returncode} env_id={env_id} keys={list(data)[:20]}")
    summary(f"\nCreate exit={p.returncode} env `{NAME}` id=`{env_id}`")
    if p.returncode != 0 or not env_id:
        summary("\n**Create failed** - see create.json/create.json.stderr in artifact.")
        return None
    return env_id

def answer(env_id, q, attempt, rnd):
    qid = q_field(q, "id", "message_id", "question_id")
    kind = str(q_field(q, "kind", "type") or "")
    options = q_options(q)
    summary(f"\n### Builder question (round {rnd}, attempt {attempt})\n"
            f"- kind: `{kind}`\n- id: `{qid}`\n- options: {options}\n\n> {q_text(q)[:1500]}\n")
    reply = ["--reply-to", str(qid)] if qid else []
    if "confirm" in kind or "approval" in kind:
        return run(["fagi", "sim", "env", "approve", env_id, "-m", ANSWER, "--json"] + reply,
                   f"approve-{rnd}.json").returncode
    if options and attempt == 1:
        choice = pick_option(options)
        payload = json.dumps({"choice": choice, "option": options[choice - 1], "approved": True})
        return run(["fagi", "sim", "env", "chat", env_id, "-m",
                    f"I choose option {choice}: {options[choice-1]}. {ANSWER}",
                    "--input-json", payload, "--json"] + reply, f"chat-{rnd}.json").returncode
    if attempt >= 2:
        payload = json.dumps({"choice": pick_option(options) if options else 1,
                              "approved": True, "answer": ANSWER})
        return run(["fagi", "sim", "env", "chat", env_id, "-m", ANSWER,
                    "--kind", "approval", "--input-json", payload, "--json"] + reply,
                   f"chat-{rnd}.json").returncode
    return run(["fagi", "sim", "env", "chat", env_id, "-m", ANSWER, "--json"] + reply,
               f"chat-{rnd}.json").returncode

def main():
    summary(f"## cloud build v2 (fresh create {NAME}; v1 failed terminal)")
    env_id = find_existing()
    if env_id:
        log(f"{NAME} already exists id={env_id}; resuming, no duplicate create")
        summary(f"\n{NAME} already exists id=`{env_id}` - resuming, no duplicate create.")
    else:
        env_id = create()
        if not env_id:
            return 1
    attempts, final = {}, 8
    for rnd in range(1, 9):  # max 8 questions, then stop and report
        run(["fagi", "sim", "env", "status", env_id, "--messages", "--json"],
            f"status-{rnd}.json")
        data = load(f"status-{rnd}.json")
        state = state_of(data)
        log(f"round {rnd} state={state}")
        summary(f"\nRound {rnd} state: `{state}`")
        if is_terminal_bad(state):
            summary(f"\n**BUILD FAILED (terminal)** env `{env_id}` state=`{state}` - "
                    "stopped immediately, no retry loop. See status artifact.")
            return 8
        q = find_question(data)
        if q:
            key = hashlib.sha256((str(q_field(q, 'id', 'message_id', 'question_id'))
                                  + q_text(q)).encode()).hexdigest()[:12]
            attempts[key] = attempts.get(key, 0) + 1
            if attempts[key] > 2:
                summary("\n**Same question 3x - stopping** (question above is the blocker).")
                return 8
            answer(env_id, q, attempts[key], rnd)
            time.sleep(5)
        p = run(["fagi", "sim", "env", "status", env_id, "--wait", "--messages",
                 "--wait-timeout", "15m", "--json"], f"wait-{rnd}.json")
        final = p.returncode
        log(f"round {rnd} wait exit={final}")
        if final == 0:
            break
        wstate = state_of(load(f"wait-{rnd}.json"))
        if is_terminal_bad(wstate):
            summary(f"\n**BUILD FAILED (terminal)** env `{env_id}` state=`{wstate}` - stopped.")
            return 8
        if final not in (6, 8):
            break
    if final == 0:
        run(["fagi", "sim", "env", "show", env_id, "--json"], "env-show.json")
        save = run(["fagi", "sim", "env", "save", env_id, "--json"], "env-save.json")
        summary(f"\n**BUILD COMPLETED** env `{NAME}` id=`{env_id}` save exit={save.returncode}")
    else:
        summary(f"\n**Not finished** final exit={final} env `{env_id}` - see question above.")
    return final

if __name__ == "__main__":
    sys.exit(main())
