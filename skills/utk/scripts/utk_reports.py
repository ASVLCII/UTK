"""Local snapshots. No prompts, project names or session identifiers."""
import datetime as dt
import json
import re
import webbrowser
from pathlib import Path


def collect(root, weeks, usage):
    today = dt.date.today()
    rows = []
    previous = (0, 0)
    # OpenCode returns cumulative totals from local midnight through now.
    for n in range(1, weeks * 7 + 1):
        day = today - dt.timedelta(days=n - 1)
        data = usage(n)
        current = None
        if data and dt.datetime.fromtimestamp(data["range"]["from"]/1000).date() == day:
            t = data["tokens"]
            current = (t["input"] + t["output"] + t["reasoning"] +
                       t["cache"]["read"] + t["cache"]["write"], data["cost"])
        tokens = cost = None
        if current and previous:
            change = current[0] - previous[0]
            delta = round(current[1] - previous[1], 8)
            if change >= 0 and delta >= 0:
                tokens, cost = change, delta
        previous = current
        try:
            with (root / f"{day}.log").open(encoding="ascii", errors="replace") as stream:
                counts = [int(s) for s in stream if re.fullmatch(r"-?\d{1,15}", s.strip())]
        except FileNotFoundError:
            counts = []
        rows.append([str(day), tokens, cost, len(counts), sum(counts)/4 if counts else None])
    return rows


def totals(rows):
    return [f"{rows[-1][0]} to {rows[0][0]}"] + [
        sum(c for c in column if c is not None)
        if all(c is not None for c in column) or (i == 4 and any(c is not None for c in column))
        else None for i, column in enumerate(list(zip(*rows))[1:], 1)]


def markdown(rows, rate, speed):
    def line(row):
        day, tokens, cost, checks, saved = row
        cells = [day, f"{tokens:,}" if tokens is not None else "-",
                 f"${cost:,.4f}" if cost is not None else "-", str(checks),
                 f"{saved:,.1f}" if saved is not None else "-",
                 f"${saved*rate/1e6:,.5f}" if rate is not None and saved is not None else "-",
                 f"{saved/speed:,.2f}s" if speed and saved is not None else "-"]
        return "| " + " | ".join(cells) + " |"
    table = ["| Period | Tokens | Cost | Checks | Est. tokens avoided | Est. input cost avoided | Est. input time avoided |",
             "|---|---:|---:|---:|---:|---:|---:|"]
    return "\n".join(["# UTK usage", "", "OpenCode across all projects, including cache. Today is partial.",
        "", "## Rolling weeks", "", *table, line(totals(rows)),
        *([line(totals(rows[i:i+7])) for i in range(0,len(rows),7)] if len(rows)>7 else []),
        "", "## Daily", "", *table, *map(line, rows), "",
        "A dash means unavailable. Estimates cover recorded checks only. Negative savings mean added overhead.",
        "Daily usage comes from differences between OpenCode snapshots. Activity during collection can affect totals.",
        f"USD per million input tokens = {rate if rate is not None else 'unset'}. Input tokens per second = {speed or 'unset'}.",
        "Compression uses four characters per token. Actual time and billing savings require a baseline.", ""])


def export(root, args, usage):
    rows = collect(root, args.weeks, usage)
    html = args.mode == "dashboard"
    dest = (args.output or root / ("dashboard.html" if html else f"report-{rows[0][0]}.md")).resolve()
    if dest.suffix.lower() != (".html" if html else ".md"):
        raise SystemExit("Use .html for dashboards or .md for reports.")
    dest.parent.mkdir(parents=True, exist_ok=True)
    if html:
        template = Path(__file__).with_name("dashboard.html").read_text(encoding="utf8")
        content = template.replace("/*DATA*/", json.dumps([rows,args.rate,args.speed], allow_nan=False))
    else:
        content = markdown(rows,args.rate,args.speed)
    dest.write_text(content, encoding="utf8")
    print(dest)
    if html and not args.no_open:
        webbrowser.open(dest.as_uri())
