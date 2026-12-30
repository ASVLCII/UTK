"""Compact passing test lines. Everything else survives in order."""
import argparse
import collections
import json
import datetime
import math
import shutil
import re
import subprocess
import sys
import tempfile
from pathlib import Path

PASS = re.compile(r"(?:PASS [\w./:-]+|[\w./:-]+ PASSED(?: +\[ *\d+%\])?|test [\w:]+ \.\.\. ok|ok \d+ - [\w./:-]+)")


def compact(text):
    lines = text.splitlines(keepends=True)
    result = []
    start = 0
    for i, line in enumerate(lines):
        if PASS.fullmatch(line.rstrip("\r\n")):
            continue
        fold(lines, start, i, result)
        result.append(line)
        start = i + 1
    fold(lines, start, len(lines), result)
    return "".join(result)


def fold(lines, start, end, out):
    marker = f"[UTK: {end-start} pass lines {start+1}-{end}]\n"
    raw = "".join(lines[start:end])
    out.append(marker if end-start >= 3 and len(marker) < len(raw) else raw)


def audit(events):
    # Input is one JSON object per line, with optional call and token counts.
    calls = collections.Counter()
    totals = collections.Counter()
    for event in events:
        if "call" in event:
            calls[json.dumps(event["call"], sort_keys=True)] += 1
        for key in ("input", "output", "cache_read", "cache_write", "reasoning"):
            if key in event:
                totals[key] += event[key]
    return {"reported_tokens": dict(totals),
            "repeat_candidates": [{"call": json.loads(k), "count": v}
                                  for k, v in calls.items() if v > 1]}


def stats(directory, usage, rate=None, speed=None):
    day = datetime.date.today().isoformat()
    print(f"UTK stats | {day} | OpenCode, all projects")
    if usage is None:
        print("Tokens used and reported cost unavailable")
    else:
        t = usage["tokens"]
        total = sum(t[k] for k in ("input", "output", "reasoning")) + sum(t["cache"][k] for k in ("read", "write"))
        print(f"Tokens used (including cache)  {total:,}")
        print(f"OpenCode reported cost         ${usage['cost']:,.4f}")
    try:
        lines = (directory / (day + ".log")).read_text(encoding="ascii").splitlines()
    except FileNotFoundError:
        lines = []
    counts = [int(s) for s in lines if re.fullmatch(r"-?\d{1,15}", s)]
    if not counts:
        print("No UTK measurements today. Savings unavailable.")
        return
    avoided = sum(counts) / 4
    print(f"Context checks                {len(counts):,}")
    print(f"Estimated net tokens avoided  {avoided:,.0f}")
    print("Estimated input cost avoided  " + (f"${avoided*rate/1e6:,.5f}" if rate is not None else "unavailable (need --rate)"))
    print("Estimated input time avoided  " + (f"{avoided/speed:,.2f}s" if speed else "unavailable (need --speed)"))
    print("Compression estimate only. Negative means added overhead.")


def today_usage(days=0):
    cli = shutil.which("opencode")
    if cli:
        try:
            out = subprocess.run([cli, "stats", "--days", str(days), "--cost", "--json"],
                                 capture_output=True, timeout=10, check=True)
            data = json.loads(out.stdout)
            t = data["tokens"]
            values = [data["cost"], t["input"], t["output"], t["reasoning"], t["cache"]["read"], t["cache"]["write"]]
            if all(isinstance(v, (float, int)) and math.isfinite(v) for v in values):
                return data
        except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
            pass
    return None


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="mode", required=True)
    for mode in ("stats", "report", "dashboard"):
        report = sub.add_parser(mode)
        report.add_argument("--rate", type=float, help="effective USD per million input tokens")
        report.add_argument("--speed", type=float, help="measured input tokens per second")
        if mode != "stats":
            report.add_argument("--weeks", type=int, choices=(1, 2, 4), default=1 if mode == "dashboard" else 2)
            report.add_argument("--output", type=Path)
        if mode == "dashboard":
            report.add_argument("--chat", action="store_true", help="Emit an inline T3 chart")
            report.add_argument("--once", "--no-open", action="store_true", help="Print one terminal snapshot")
    for mode in ("read", "audit"):
        sub.add_parser(mode).add_argument("file", type=Path)
    sub.add_parser("run").add_argument("cmd", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    if args.mode in ("stats", "dashboard", "report"):
        if args.rate is not None and (not math.isfinite(args.rate) or args.rate < 0):
            parser.error("rate must be nonnegative")
        if args.speed is not None and (not math.isfinite(args.speed) or args.speed <= 0):
            parser.error("speed must be positive")
        root = Path.home() / ".utk"
        if args.mode == "stats":
            return stats(root, today_usage(), args.rate, args.speed)
        from utk_reports import export
        return export(root, args, today_usage)
    status = 0
    if args.mode == "audit":
        with args.file.open(encoding="utf8") as f:
            print(json.dumps(audit(json.loads(s) for s in f if s.strip()), indent=2))
        return 0
    if args.mode == "run":
        cmd = args.cmd[1:] if args.cmd[:1] == ["--"] else args.cmd
        if not cmd:
            parser.error("supply a command")
        with tempfile.NamedTemporaryFile(prefix="utk-", suffix=".log", delete=False) as log:
            path = Path(log.name)
            print(f"Full log: {path}", file=sys.stderr)
            status = subprocess.run(cmd, stdout=log, stderr=subprocess.STDOUT).returncode
    else:
        path = args.file
    raw = path.read_bytes()
    short = compact(raw.decode("utf8", errors="surrogateescape")).encode("utf8", errors="surrogateescape")
    sys.stdout.buffer.write(short)
    print(f"UTK bytes: {len(raw)} -> {len(short)}", file=sys.stderr)
    return status if status >= 0 else 128-status


if __name__ == "__main__":
    sys.exit(main())
