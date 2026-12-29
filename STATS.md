# UTK stats

Ask your agent for `utk stats` with the UTK skill installed, or run `python skills/utk/scripts/utk.py stats` from this directory. OpenCode usage covers all projects today, including cached tokens. The cost comes from OpenCode and may be zero on subscriptions.

The main OpenCode plugin writes one signed character count per context check to `~/.utk/YYYY-MM-DD.log` using the local date. No prompts, paths or source text go into these files. Set the plugin option `stats` to false to stop recording. Delete old logs to clear history.

UTK divides the net change in serialized context length by four. Repeated submissions count separately. This excludes earlier shell filtering and cannot measure extra turns or retries. Estimates begin when the updated plugin loads.

For estimates, supply your effective input price in USD per million tokens with `--rate` and measured input tokens per second with `--speed`. For example, `utk stats --rate 2 --speed 500` uses illustrative values. These estimate input processing only. Actual savings require a comparable run without UTK.
