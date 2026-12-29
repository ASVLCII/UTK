# UTK stats

Run `utk dashboard` to open a local interactive HTML snapshot. Choose a date range or metric and select a bar for details. Rerun the command to refresh. Use `--no-open` to write the file without launching a browser.

Run `utk report` to save a dated Markdown report with daily usage and rolling weekly totals. Both commands print the file path, default to two weeks and accept `--weeks 1`, `--weeks 2`, or `--weeks 4`. Use `--output` for a custom .html or .md path. Existing snapshots at that path are replaced. Without the launcher, use `python skills/utk/scripts/utk.py dashboard` or `python skills/utk/scripts/utk.py report`.

Daily usage is estimated by subtracting successive OpenCode totals. Concurrent activity may affect the differences. Missing days are marked unavailable. Compression estimates cover only recorded checks. Both views accept the rate and speed flags below.

Ask your agent for `utk stats` with the UTK skill installed, or run `python skills/utk/scripts/utk.py stats` from this directory. OpenCode usage covers all projects today, including cached tokens. The cost comes from OpenCode and may be zero on subscriptions.

The main OpenCode plugin writes one signed character count per context check to `~/.utk/YYYY-MM-DD.log` using the local date. No prompts, paths or source text go into these files. Set the plugin option `stats` to false to stop recording. Delete old logs to clear history.

UTK divides the net change in serialized context length by four. Repeated submissions count separately. This excludes earlier shell filtering and cannot measure extra turns or retries. Estimates begin when the updated plugin loads.

For estimates, supply your effective input price in USD per million tokens with `--rate` and measured input tokens per second with `--speed`. For example, `utk stats --rate 2 --speed 500` uses illustrative values. These estimate input processing only. Actual savings require a comparable run without UTK.
