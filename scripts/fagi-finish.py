#!/usr/bin/env python3
"""Finish the existing Future AGI cloud RL env build (launchgate-rl-env).

Run #5 lesson: `approve` exits 2 = NO open confirmation question, so the
builder's open question is a regular/options question. Generic chat text was
accepted (exit 0) but the same needs_input came back (wait exit 8) x5.
This finisher therefore:
  * never creates an env (resumes the known job ID only, no duplicate charge)
  * parses status JSON and publishes the actual question text/options/kind
    to the GitHub step summary FIRST (so a failure is diagnosable from a
    screenshot of the top of the summary)
  * answers with --reply-to <question id>, structured --input-json choice
    when options exist, and escalates answer form if the same question
    repeats: contextual -> choice -> --kind approval -> approve -> edit
  * waits properly between answers, loops up to 15 questions
  * on completion: show + save draft (save exit 4 = nothing to save, ok)
"""
import hashlib, json, os, re, subprocess, sys, time

ENV_ID = "5720079c-23a3-4f88-bcd3-838e86b5140e"  # launchgate-rl-env job ID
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
    log(f"$ {' '.join(args[:6])}... exit={p.returncode}")
    return p

def load(path):
    try: return json.loads(open(path).read())
    except Exception: return {}

def find_question(data):
    """Return (question_dict_or_None). Status JSON: question = open blocking input."""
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
    out = []
    for i, opt in enumerate(o):
        if isinstance(opt, dict):
            out.append(str(q_field(opt, "label", "text", "title", "value", "name") or opt))
        else:
            out.append(str(opt))
    return out

def pick_option(options, question):
    """Best option index (1-based). Prefer proceed/skip-credentials/default."""
    best, best_score = 1, -999
    for i, opt in enumerate(options, 1):
        s = opt.lower(); score = 0
        for w, pts in [("proceed", 5), ("approve", 5), ("continue", 4), ("yes", 3),
                       ("recommended", 4), ("default", 3), ("skip", 3), ("none", 3),
                       ("no credential", 6), ("without", 2), ("docker", 2), ("keep", 2),
                       ("cancel", -10), ("stop", -10), ("discard", -10), ("delete", -10),
                       ("provide", -4), ("enter", -3), ("api key", -4), ("secret", -4)]:
            if w in s: score += pts
        if score > best_score: best, best_score = i, score
    return best

ANSWER = (
    "Proceed and finish building the LaunchGate RL environment. Decisions: "
    "LaunchGate is a deterministic Node.js HTTP app; it needs NO external API "
    "credentials or secrets (skip any credential/secret setup, use none). "
    "Keep the proposed design and scenario count; scenarios should span "
    "easy/medium/hard across support, creator-payout and booking jobs, reward "
    "= reliability, and only a capable agent passes while do-nothing and "
    "cheating/injection-obeying agents fail. If you are asking me to choose, "
    "choose the recommended/default option that lets the build continue. "
    "Approved - go ahead."
)

def answer(q, attempt, rnd):
    qid = q_field(q, "id", "message_id", "question_id")
    kind = str(q_field(q, "kind", "type") or "")
    options = q_options(q)
    text = q_text(q)
    log(f"round {rnd} attempt={attempt} kind={kind!r} qid={qid} options={options}")
    summary(f"\n### Builder question (round {rnd}, attempt {attempt})\n"
            f"- kind: `{kind}`\n- id: `{qid}`\n- options: {options}\n\n> {text[:1500]}\n")
    reply = ["--reply-to", str(qid)] if qid else []
    choice = pick_option(options, text) if options else None
    if "confirm" in kind or "approval" in kind:
        return run(["fagi", "sim", "env", "approve", ENV_ID, "-m", ANSWER, "--json"] + reply,
                   f"approve-{rnd}.json").returncode
    if attempt == 1 and options:
        payload = json.dumps({"choice": choice, "option": options[choice - 1], "approved": True})
        return run(["fagi", "sim", "env", "chat", ENV_ID, "-m",
                    f"I choose option {choice}: {options[choice-1]}. {ANSWER}",
                    "--input-json", payload, "--json"] + reply, f"chat-{rnd}.json").returncode
    if attempt == 1:
        return run(["fagi", "sim", "env", "chat", ENV_ID, "-m", ANSWER, "--json"] + reply,
                   f"chat-{rnd}.json").returncode
    if attempt == 2:  # same question again: structured choice / approval kind
        payload = json.dumps({"choice": choice or 1, "approved": True, "answer": ANSWER})
        return run(["fagi", "sim", "env", "chat", ENV_ID, "-m", ANSWER,
                    "--kind", "approval", "--input-json", payload, "--json"] + reply,
                   f"chat-{rnd}.json").returncode
    if attempt == 3:
        return run(["fagi", "sim", "env", "approve", ENV_ID, "-m", ANSWER, "--json"] + reply,
                   f"approve-{rnd}.json").returncode
    # attempt >=4: correction channel, then explicit user_response
    run(["fagi", "sim", "env", "edit", ENV_ID, "--instruction",
         "No credentials needed; proceed with the proposed design and finish the build.",
         "--json"], f"edit-{rnd}.json")
    return run(["fagi", "sim", "env", "chat", ENV_ID, "-m", ANSWER,
                "--kind", "user_response", "--json"] + reply, f"chat-{rnd}.json").returncode

def main():
    summary("## cloud build finisher (resume only, no duplicate create)")
    # Verify known env exists; never create a duplicate.
    p = run(["fagi", "sim", "env", "list", "--no-input", "--json"], "env-list-before.json")
    if ENV_ID not in p.stdout:
        log("known env id not in list; refusing to create duplicate")
        summary("Known env ID not found in list - refused duplicate create.")
        return 1
    log(f"resuming env {ENV_ID}")
    attempts = {}
    final = 8
    for rnd in range(1, 16):
        run(["fagi", "sim", "env", "status", ENV_ID, "--messages", "--json"], f"status-{rnd}.json")
        data = load(f"status-{rnd}.json")
        state = {k: data.get(k) for k in ("state", "status", "stage", "conversation_state", "job_state") if k in data}
        log(f"round {rnd} state={state} top_keys={list(data)[:20]}")
        summary(f"\nRound {rnd} state: `{state}`")
        q = find_question(data)
        if not q:
            p = run(["fagi", "sim", "env", "status", ENV_ID, "--wait", "--messages",
                     "--wait-timeout", "15m", "--json"], f"wait-{rnd}.json")
            final = p.returncode
            if final == 0: break
            if final == 8: continue  # a question appeared; loop parses it
            if final == 6: continue  # infra/timeout: reconnect
            break
        key = hashlib.sha256((str(q_field(q, 'id', 'message_id', 'question_id')) + q_text(q)).encode()).hexdigest()[:12]
        attempts[key] = attempts.get(key, 0) + 1
        answer(q, attempts[key], rnd)
        time.sleep(5)
        p = run(["fagi", "sim", "env", "status", ENV_ID, "--wait", "--messages",
                 "--wait-timeout", "15m", "--json"], f"wait-{rnd}.json")
        final = p.returncode
        log(f"round {rnd} wait exit={final}")
        if final == 0: break
        if final not in (6, 8): break
    if final == 0:
        run(["fagi", "sim", "env", "show", ENV_ID, "--json"], "env-show.json")
        save = run(["fagi", "sim", "env", "save", ENV_ID, "--json"], "env-save.json")
        log(f"save exit={save.returncode} (4 = nothing to save, already saved)")
        summary(f"\n**BUILD COMPLETED** env `{ENV_ID}` save exit={save.returncode}")
        if save.returncode not in (0, 4):
            summary("Save needs attention - see env-save.json in artifact.")
    else:
        summary(f"\n**Not finished** final exit={final} - builder question above is the blocker.")
    return final

if __name__ == "__main__":
    sys.exit(main())
