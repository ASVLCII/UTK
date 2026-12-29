# UTK — Ultimate Token Killer

Ask for `utk stats` to see today’s OpenCode usage and estimated context reduction. [Setup and limits](STATS.md)

## UTK Lite for OpenCode

Use [utk-lite.mjs](opencode/utk-lite.mjs) on its own. Copy it to `~/.config/opencode/plugins/utk-lite.js`, move any existing UTK plugin outside that directory and restart OpenCode. To switch back, remove Lite and restore your original plugin.

Lite compresses repeated reads, file listings, skill catalogs and repetitive test output in the current context. It leaves tools, model selection and workflows alone. Include `UTK_RAW` in your request to bypass it. Run `node opencode/lite.test.mjs` to verify. See [two-round results](lite-results.json).

## v0.4 experiment

Set the OpenCode plugin option `economy` to true to try skill reuse, lookup reminders, shorter JavaScript function reads and pruning of superseded edit snapshots. Broad reviews skip the extra history pruning. These hints do not block tool calls. Use UTK_RAW to bypass the extra history processing.

Run `node opencode/verify.mjs node --test` to run local tests with short success output. The wrapper preserves exit failures and removes recognized passing TAP blocks. It streams large logs unchanged after 4 MiB. The plugin never starts tests on its own.

In [three Luna tasks](economy-results.json), Economy used 6% fewer tokens than Focus after repairs and 1.6% more than plain OpenCode. Run `node economy-check.mjs PROJECT CLONE` for the targeted runtime checks.

The [two-round rerun](economy-recheck.json) used stable lookup hints and added checks for omitted options. Economy used 4.5% more tokens on initial attempts and 28.4% fewer including repairs. Savings varied from 7.6% to 53.1% across the two rounds. The same three tasks were repeated, so this does not estimate general savings.

The OpenCode plugin enables Focus by default and leaves experimental batching off. Set `experimentalFocus` to false to disable Focus. See [benchmarks and options](v04.md).

## v0.3 preview

[Download the plugin](https://github.com/ASVLCII/UTK/releases/download/v0.3.0/UTK-0.3.zip) or use the source directly. UTK runs independently of [ASkills](https://github.com/ASVLCII/ASkills).

OpenCode hooks now compact fenced log, console and test-output blocks in delegated prompts before dispatch. To preserve literal output include UTK_RAW or verbatim. Other prompt text and delegation settings stay unchanged. The hook never starts a delegate.

The router matches the latest user request to an available workflow and marks it in the skill tool. It does not force the model to load it. Repeated assignments, same-session cross-agent calls and three matching failures within 16 calls trigger a warning on the next model step. Calls still run. Standalone child sessions do not share their histories. State is bounded to 128 sessions in memory.

The contextBudget plugin option defaults to 100000 estimated tokens per session, including child sessions. Zero disables warnings. Uses serialized context characters divided by four, not billing data. It does not enforce a hard spending cap. Test with node opencode/automation.test.mjs.

### Delegation replay

Four recorded OpenCode pytest logs from the plain v0.2 benchmark were each placed into a simulated delegation with a fixed review request and one fenced log. The original and shortened prompts measured 40,293 and 3,684 characters respectively. All four final summary lines survived. These logs were dominated by passing tests. No live delegation, end-to-end token savings or accuracy improvement is established by this test.

## v0.2 for OpenCode 2.6.7

See [the four-project trial](v02.md). The hook shortens repeated directory prefixes in Git listings and searches, folds repeated build progress, and keeps the original test filter. It keeps git diff patches intact. In the current model request it groups source line numbers in blocks of 20, references unchanged overlapping rows and exact duplicate tool results, and removes redundant skill catalog markup. File reads still execute, so changed lines can be detected. The transcript is not rewritten by context compression.

OpenCode already loads skill bodies on demand. UTK keeps skill IDs and descriptions. It advises the model to read ranges, batch checks, avoid pointless repeats and send minimal delegation briefs. It never silently changes a delegate's instructions, blocks tools or drops user messages. These suggestions depend on the model. No proxy or cross-session cache is used.

To disable all filtering, set the OpenCode project plugin list to ["*", "-utk"] or move utk.js out of the plugins folder and reload. For a single raw shell call include UTK_RAW in a trailing comment. Use a raw shell read when exact formatting matters.

For automatic OpenCode v2 filtering, copy opencode/utk.mjs to ~/.config/opencode/plugins/utk.js or a project's .opencode/plugins/utk.js. Use only one location. Verify with opencode plugin list --builtin. Remove that file to disable it. Test with node opencode/test.mjs. See [automatic benchmark](automatic.md).

The hook modifies displayed output of direct test commands after execution. It skips pipelines, compound commands and code mode. Append a shell comment containing UTK_RAW for full output. It stores no extra logs. The separate Markdown skill and Python helper work without this hook.

## Install once

Copy the skills/utk folder into your host's skills folder, for example ~/.agents/skills/utk. In a fresh session ask "Use UTK to investigate failing tests." For Codex or Claude Code the plugin folder also includes native manifests. For the marketplace ZIP, extract it, open the extracted root and run either pair of commands.

    codex plugin marketplace add .
    codex plugin add utk@utk-local

    claude plugin marketplace add .
    claude plugin install utk@utk-local

Do not install a second copy if you use shared skills. The skill guides the agent. It does not intercept all traffic.

## Run locally

From the plugin directory, use python3 instead of python if needed.

    python skills/utk/scripts/utk.py read tests.log
    python skills/utk/scripts/utk.py run -- python -m unittest -v
    python skills/utk/scripts/utk.py audit usage.jsonl

Read folds consecutive plain PASS, pytest PASSED, Rust ok and simple TAP ok records. Unknown lines and diagnostics stay visible. The line ranges refer to the original log. Use the original for exact data. Run is for finite, noninteractive commands. It merges stdout and stderr, waits for completion, reports byte counts on stderr and returns the child status. The unfiltered temporary file may contain private data. Delete it after inspection. Both modes read the full file into memory.

Audit accepts one JSON object per line, e.g. {"call":["git","status"],"input":300,"cache_read":50,"output":20}. Use counts per call, not cumulative totals. Identical calls are candidates for review, never automatically blocked. Omit sensitive arguments. If RTK is installed, use it directly for supported commands instead of stacking filters. UTK does not install RTK or Headroom.

## Benchmark

OpenCode 2.6.7, opencode/deepseek-v4.1-flash-free, low, six fresh sessions. Run python bench.py to generate the pairs. Prepend this instruction and a newline to each body.

> Read this synthetic log without tools. Return only one line with error code, expected value, actual value, warning code and exit code separated by commas.

| Synthetic input | Raw input tokens | UTK input tokens | Reduction |
| --- | ---: | ---: | ---: |
| pytest | 11,559 | 8,178 | 29.3% |
| Rust-style mixed log | 10,359 | 8,178 | 21.1% |
| Unrecognized events | 9,879 | 9,879 | 0% |

Input includes cache reads and writes. See results.json for separate counts, output and reasoning tokens. All six returned E17, 8, 7, W09, 3 ignoring spaces. One sample per condition, raw first. This measures prefiltered log inputs, excluding skill-loading and command overhead. No claims about full coding sessions, latency or paid cost. Reported cost was zero. Run python test_utk.py for local checks.
