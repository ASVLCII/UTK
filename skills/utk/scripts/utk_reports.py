"""Local snapshots. No prompts, project names or session identifiers."""
import datetime as dt
import os
import shutil
import sys
import re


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


def terminal(rows, rate=None, speed=None, metric=1, width=80, color=False):
    width = max(32, min(width, 96))
    def ink(text, code=36):
        return f"\033[{code}m{text}\033[0m" if color else text

    def number(value, money=False):
        if value is None:
            return "--"
        return f"${value:,.4f}" if money else f"{value:,.0f}"

    _, tokens, cost, checks, saved = totals(rows)
    title = ["", "TOKENS", "COST", "CHECKS", "NET AVOIDED"][metric]
    lines = [ink("UTK // OPENCODE", "1;36") + f"   {len(rows)} days",
             f"{rows[-1][0]} .. {rows[0][0]}", "=" * width,
             f"{number(tokens)} tokens   {number(cost, True)}",
             f"{checks:,} checks   {number(saved)} est. tokens avoided"]
    if saved is not None:
        money = number(saved*rate/1e6, True) if rate is not None else "--"
        seconds = f"{saved/speed:.2f}s" if speed else "--"
        lines.append(f"Est. input savings   {money}   {seconds}")
    else:
        lines.append("No compression samples yet.")
    values = [number(row[metric], metric == 2) for row in rows]
    digits = max(len(title), max(map(len, values)))
    span = max(1, width - digits - 13)
    peak = max(abs(row[metric] or 0) for row in rows) or 1
    lines.extend(["-" * width, "DAY       " + title.rjust(digits) + "   RELATIVE"[:span+3]])
    for row, label in reversed(list(zip(rows, values))):
        value = row[metric]
        n = max(1, round(abs(value)*span/peak)) if value else 0
        bar = ink("#"*n, 33 if value < 0 else 36) if n else "."
        day = dt.date.fromisoformat(row[0]).strftime("%a %d")
        lines.append(f"{day:<10}{label:>{digits}}   {bar}")
    lines.extend(["-" * width, "Today partial | Cache included", "-- unavailable | Estimates only"])
    return "\n".join(lines)


def dashboard(rows, args, refresh):
    interactive = sys.stdout.isatty() and sys.stdin.isatty() and not args.once
    ansi = interactive and os.environ.get("TERM") != "dumb"
    selected, metric = len(rows), 1
    while True:
        if ansi:
            print("\033[2J\033[H", end="")
        print(terminal(rows[:selected], args.rate, args.speed, metric,
                       shutil.get_terminal_size().columns-1, ansi and "NO_COLOR" not in os.environ))
        if not interactive:
            return
        try:
            key = input("[m] metric  [w] week/all  [r] refresh  [q] quit > ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            return
        if key in ("q", ""):
            return
        if key == "m":
            metric = metric % 4 + 1
        elif key == "w":
            selected = 7 if selected != 7 else len(rows)
        elif key == "r":
            rows = refresh()


def export(root, args, usage):
    rows = collect(root, args.weeks, usage)
    if args.mode == "dashboard" and not args.output:
        return dashboard(rows, args, lambda: collect(root, args.weeks, usage))
    dest = (args.output or root / f"report-{rows[0][0]}.md").resolve()
    if dest.suffix.lower() != (".txt" if args.mode == "dashboard" else ".md"):
        raise SystemExit("Use .txt for dashboard snapshots or .md for reports.")
    dest.parent.mkdir(parents=True, exist_ok=True)
    if args.mode == "dashboard":
        content = terminal(rows,args.rate,args.speed)
    else:
        content = markdown(rows,args.rate,args.speed)
    dest.write_text(content, encoding="utf8")
    print(dest)
