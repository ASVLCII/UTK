# UTK — Ultimate Token Killer

UTK shortens test logs and repeated tool output. Use the [Python helper](#python-helper) for local logs or the [OpenCode hook](#opencode-hook) for automatic filtering. [ASkills](https://github.com/ASVLCII/ASkills) is optional.

## Install the skill

Install once. Skip this step if your host already sees the shared skill.

- Copy `skills/utk` to your host's skills folder, such as `~/.agents/skills/utk`.
- For Codex or Claude Code, [download the v0.3 preview](https://github.com/ASVLCII/UTK/releases/download/v0.3.0/UTK-0.3.zip), extract it and run the matching commands from the extracted root.

**Codex**

    codex plugin marketplace add .
    codex plugin add utk@utk-local

**Claude Code**

    claude plugin marketplace add .
    claude plugin install utk@utk-local

In a fresh session, ask "Use UTK to investigate failing tests." The skill guides the agent. Automatic filtering requires the OpenCode hook.

## OpenCode hook

The hook leaves user messages intact and never blocks tool calls. The skill and Python helper work without it.

Copy `opencode/utk.mjs` to **one** location and reload OpenCode.

- Global — `~/.config/opencode/plugins/utk.js`
- Project — `.opencode/plugins/utk.js`

Verify with `opencode plugin list --builtin`. Run `node opencode/test.mjs` and `node opencode/automation.test.mjs` from the source tree.

For exact output, append a shell comment containing `UTK_RAW`. To disable the hook, set the project plugin list to `["*", "-utk"]` or move `utk.js` out of the plugins folder and reload.

### v0.2 on OpenCode 2.6.7

- **Shell output** — Folds passing tests and repeated build progress, shortens directory prefixes in Git listings and searches, and preserves diff patches. Test filtering runs after direct commands and skips pipelines, compound commands and code mode.
- **Model context** — For the current model request, UTK groups line numbers in sets of 20 and references duplicate results and unchanged overlapping lines. Reads still run to detect changes. Context compression leaves the transcript intact.
- **Skills** — Strips redundant catalog markup but keeps IDs and descriptions. OpenCode loads skill bodies on demand. The model decides whether to read ranges, batch checks, skip repeats or shorten handoffs.

No proxy, extra logs or cross-session cache. See the [automatic pilot](automatic.md), [coding pilot](coding-benchmark.md) and [four-project trial](v02.md).

### v0.3 preview

- **Delegation** — Before dispatch, the hook can shorten or deduplicate fenced blocks labeled `log`, `console` or `test-output` (512 characters or more). Include `UTK_RAW` or `verbatim` to preserve them. Other text and settings stay intact. The hook never starts a delegate.
- **Routing** — The skill tool marks a workflow matching the latest request. The model chooses whether to load it.
- **Warnings** — Repeated assignments, same-session cross-agent calls or three matching failures within 16 calls trigger a warning on the next model step. Calls still run. Standalone children have separate histories. Memory holds up to 128 sessions.
- **Budget** — `contextBudget` defaults to 100,000 estimated tokens per session, including children. Set it to `0` to disable budget warnings. The estimate counts serialized system instructions, messages and tool definitions, divides by four and rounds up. It neither measures charges nor caps spending.

In four simulated handoffs, prompts shrank from 40,293 to 3,684 characters total. Each paired a fixed review request with one fenced pytest log from the unfiltered baseline in the v0.2 trial. Most tests passed. All four final summaries survived. The replay measured neither live token savings nor accuracy.

## Python helper

Use Python 3.9+ from the plugin directory (`python3` if needed). The hook is optional.

**Privacy** — `run` leaves an unfiltered temporary file that may contain private data. Delete it after inspection. Omit sensitive arguments from audit logs.

    python skills/utk/scripts/utk.py read tests.log
    python skills/utk/scripts/utk.py run -- python -m unittest -v
    python skills/utk/scripts/utk.py audit usage.jsonl

- `read` folds consecutive PASS, pytest PASSED, Rust ok and simple TAP ok lines. Diagnostics, unknown lines and original line ranges stay visible. Check the original for exact data.
- `run` waits for a finite, noninteractive command, merges stdout and stderr, reports bytes on stderr and returns the child status. Both modes load the full log into memory.
- `audit` flags identical calls for review without blocking them. Supply per-call counts as one JSON object per line, such as `{"call":["git","status"],"input":300,"cache_read":50,"output":20}`.

Use RTK alone for commands it supports. UTK installs neither RTK nor Headroom. Run `python test_utk.py` for local checks.

## Benchmark

All six sessions returned `E17, 8, 7, W09, 3` ignoring spaces. Each condition ran once, raw first, on OpenCode 2.6.7 with `opencode/deepseek-v4.1-flash-free` at low reasoning.

| Synthetic input | Raw input tokens | UTK input tokens | Reduction |
| --- | ---: | ---: | ---: |
| pytest | 11,559 | 8,178 | 29.3% |
| Rust-style mixed log | 10,359 | 8,178 | 21.1% |
| Unrecognized events | 9,879 | 9,879 | 0% |

Input includes cache reads and writes. See `results.json` for the breakdown, output and reasoning tokens. Reported cost was zero. These prefiltered inputs exclude skill and command overhead. They cannot predict full-session savings, latency or paid costs.

Run `python bench.py` to generate the pairs. Prepend this prompt and a newline to each body.

> Read this synthetic log without tools. Return only one line with error code, expected value, actual value, warning code and exit code separated by commas.
