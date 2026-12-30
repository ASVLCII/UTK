"""Local snapshots. No prompts, project names or session identifiers."""
import datetime as dt
import os
import shutil
import sys
import re


def collect(root, weeks, usage, cache_reads=None):
    today = dt.date.today()
    rows = []
    previous = (0, 0, 0)
    # OpenCode returns cumulative totals from local midnight through now.
    for n in range(1, weeks * 7 + 1):
        day = today - dt.timedelta(days=n - 1)
        data = usage(n)
        current = None
        if data and dt.datetime.fromtimestamp(data["range"]["from"]/1000).date() == day:
            t = data["tokens"]
            current = (t["input"] + t["output"] + t["reasoning"] +
                       t["cache"]["read"] + t["cache"]["write"], data["cost"], t["cache"]["read"])
        tokens = cost = None
        if current and previous:
            change = current[0] - previous[0]
            delta = round(current[1] - previous[1], 8)
            if change >= 0 and delta >= 0:
                tokens, cost = change, delta
        if cache_reads is not None:
            cached = current[2]-previous[2] if tokens is not None else None
            cache_reads.append(cached if cached is not None and 0 <= cached <= tokens else None)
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


def terminal(rows, rate=None, speed=None, metric=1, width=80, color=False, unicode=True):
    width = max(24, min(width, 60))
    def ink(text, code="1;36"):
        return f"\033[{code}m{text}\033[0m" if color else text

    def number(x, money=False):
        if x is None:
            return "--"
        if money:
            return "$"+format(x, ",.4f" if 0 < abs(x) < .01 else ",.2f")
        return f"{x:,.0f}"

    title = ["", "Tokens used", "Reported cost", "Context checks", "Est. tokens avoided"][metric]
    _, tokens, cost, checks, saved = totals(rows)
    values = [number(row[metric], metric == 2) for row in rows]
    peak = max(abs(row[metric] or 0) for row in rows)
    digits = max(map(len, values))
    span = width - digits - 13
    line = ("─" if unicode else "-") * width
    period = rows[-1][0] + " / " + rows[0][0]
    brand = "UTK  /  OpenCode"
    header = brand.ljust(width-len(period)) + period if width >= 44 else brand+"\n"+period
    lines = [ink(header), line]
    summary = [number(tokens)+" tokens", number(cost, True)+" reported", f"{checks:,} checks"]
    lines.extend(["    ".join(summary)] if sum(map(len,summary))+8 <= width else summary)
    if saved is None:
        lines.append("No compression data yet" if checks == 0 else "Savings unavailable")
    else:
        lines.append(ink(number(saved)+(" est. tokens avoided" if width>=40 else " est. avoided"), "33" if saved < 0 else "32"))
        if rate is not None:
            lines.append(number(saved*rate/1e6,True)+" est. saved")
        if speed:
            lines.append(f"{saved/speed:,.2f}s est. saved")
    lines.append(ink(title.upper()))
    if any(row[metric] is not None for row in rows):
        for day, label in zip(rows, values):
            date = dt.date.fromisoformat(day[0])
            stamp = date.strftime("%d %b") if width >= 40 else date.strftime("%m/%d")
            value = day[metric]
            n = max(1, round(abs(value)*span/peak)) if value else 0
            mark = ">" if day is rows[0] else " "
            prefix = f"{mark} {stamp}  {label:>{digits}}"
            if n and span > 0:
                bar = ("█" if unicode else "#") * n
                prefix += "   " + ink(bar, "33" if value < 0 else "1;36" if abs(value)==peak else "36")
            lines.append(prefix)
    footer = "> Today (partial)"
    for note in (["Cache included"] if metric == 1 else []) + (["-- unavailable"] if any(r[metric] is None for r in rows) else []):
        if len(footer)+len(note)+3 > width:
            lines.append(footer)
            footer = note
        else:
            footer += "   " + note
    lines.append(footer)
    return "\n".join(lines)


def keypress():
    if os.name == "nt":
        import msvcrt
        key = msvcrt.getwch()
        if key in ("\x00", "\xe0"):
            return {"K":"w", "M":"w", "H":"m", "P":"m"}.get(msvcrt.getwch(),"")
        return key.lower()
    import termios
    import tty
    fd = sys.stdin.fileno()
    saved = termios.tcgetattr(fd)
    try:
        tty.setcbreak(fd)
        return sys.stdin.read(1).lower()
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, saved)


def dashboard(rows, args, refresh):
    interactive = sys.stdout.isatty() and sys.stdin.isatty() and not args.once
    ansi = interactive and os.environ.get("TERM") != "dumb"
    unicode = (sys.stdout.encoding or "").lower().replace("-", "") == "utf8"
    selected, metric, page = len(rows), 1, 0
    if ansi:
        print("\033[?1049h\033[?25l",end="")
    try:
        while True:
            width, height = shutil.get_terminal_size()
            if ansi:
                print("\033[H\033[2J", end="")
            view = terminal(rows[:selected], args.rate, args.speed, metric,
                            width-1, ansi and "NO_COLOR" not in os.environ, unicode)
            lines = view.splitlines()
            capacity = max(1, height-1 if len(lines)<height else height-2)
            pages = (len(lines)+capacity-1)//capacity if interactive else 1
            page %= pages
            if pages > 1:
                print("\n".join(lines[page*capacity:(page+1)*capacity]))
                print(f"n next page  {page+1}/{pages}")
            else:
                print(view)
            if not interactive:
                return
            keys = "m metric   w week/all   r refresh   q quit"
            print(keys if width > len(keys) else "m plot  w days  r  q", end="", flush=True)
            key = keypress()
            page = page+1 if key=="n" else 0
            if key in ("q", "\x03", "\x04"):
                return
            if key == "m":
                metric = metric % 4 + 1
            elif key == "w":
                if len(rows) == 7:
                    print("\rLoading two weeks...", end="", flush=True)
                    rows = refresh(2)
                selected = 7 if selected != 7 else len(rows)
            elif key == "r":
                print("\rRefreshing...          ", end="", flush=True)
                rows = refresh(len(rows)//7)
    except (EOFError, KeyboardInterrupt):
        return
    finally:
        if ansi:
            print("\033[?25h\033[?1049l",end="",flush=True)


def chat_chart(rows, cache_reads):
    _, total, cost, checks, saved = totals(rows)
    peak = max(row[1] or 0 for row in rows) or 1
    headline = f"{total:,} tokens" if total is not None else "Partial data"
    parts = ['<html><body><style>p{margin:15px 0 8px}section{height:11px}i{display:inline-block;width:11px;height:11px}footer{margin-top:15px;line-height:1.7}</style>',
             f'<strong>OpenCode &middot; {len(rows)} days &middot; {headline}</strong>']
    for row, cached in zip(rows, cache_reads):
        day = dt.date.fromisoformat(row[0]).strftime("%d %b")
        label = "Unavailable" if row[1] is None else f"{row[1]:,} tokens"
        parts.append(f'<p>{day} &middot; {label}</p>')
        if row[1]:
            fill = "var(--muted)"
            if cached is not None:
                split = 100*(1-cached/row[1])
                fill = f"linear-gradient(90deg,var(--chart-1) {split}%,var(--chart-2) {split}%)"
            parts.append(f'<section style="width:{100*row[1]/peak}%;background:{fill}"></section>')
    parts.append('<footer><i style="background:var(--chart-1)"></i> Other tokens &nbsp; <i style="background:var(--chart-2)"></i> Cache reads<br>')
    if cost is not None:
        parts.append(f"${cost:,.2f} reported &middot; ")
    parts.append(f"{saved:,.0f} est. tokens avoided" if saved is not None else "No compression data yet")
    return "".join(parts)+"</footer></body></html>"


def export(root, args, usage):
    if getattr(args,"chat",False):
        cache_reads = []
        rows = collect(root, args.weeks, usage, cache_reads)
        print(chat_chart(rows, cache_reads))
        return
    rows = collect(root, args.weeks, usage)
    if args.mode == "dashboard" and not args.output:
        return dashboard(rows, args, lambda weeks: collect(root, weeks, usage))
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
