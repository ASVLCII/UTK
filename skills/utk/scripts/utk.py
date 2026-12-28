"""Compact passing test lines. Everything else survives in order."""
import argparse
import collections
import json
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


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="mode", required=True)
    for mode in ("read", "audit"):
        sub.add_parser(mode).add_argument("file", type=Path)
    sub.add_parser("run").add_argument("cmd", nargs=argparse.REMAINDER)
    args = parser.parse_args()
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
