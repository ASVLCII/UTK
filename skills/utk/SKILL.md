---
name: utk
description: Use for "utk stats", "utk dashboard", "utk report", noisy tests, builds, repeated tool calls, long handoffs or token-budgeted work.
---

# Ultimate Token Killer

For `utk dashboard` or `utk report`, run the matching command and link the printed file. If the launcher is missing, invoke `python <this skill directory>/scripts/utk.py` with the same subcommand. The dashboard opens locally. Keep all scripts and the HTML template together.

For `utk stats`, run `python <this skill directory>/scripts/utk.py stats` and show the report. Keep missing values unavailable. Only supply rates or throughput the user provided or measured.

Start with the smallest check that could change the decision. Before adding code, look for an existing feature, setting or library that meets the need. Read its actual caller and check behavior.

- Search for relevant symbols before loading files. Keep paths and line ranges. Reuse earlier results only while inputs, version and environment are unchanged.
- Before repeating a call, identify what changed or what the repeat will prove. If an unchanged failure repeats, switch to a different diagnostic. Never skip requested checks or final verification.
- For long test logs use the bundled scripts/utk.py with Python 3.9+ if available. Run `python <script> read <log>` or `python <script> run -- <command> <args>`. Choose one compression layer. If RTK already handles the command, use its output directly. Without either tool, filter locally for failures and adjacent lines.
- Summaries are lossy. Inspect the source log for missing context, ambiguous failures, exact counts or complete output. Never filter machine input or use missing text as proof of success.
- For a handoff keep the goal, constraints, version, confirmed results, blockers, next check and source pointers. Leave full logs local. Never start a proxy, change global settings or delegate just to save tokens.
