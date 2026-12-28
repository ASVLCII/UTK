"""Produce paired, synthetic OpenCode prompts. No real project data."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent / "skills/utk/scripts"))
from utk import compact


def prompts():
    for kind in ("pytest", "mixed", "control"):
        lines = []
        for n in range(240):
            if kind == "pytest":
                lines.append(f"tests/test_orders.py::test_currency_{n} PASSED")
            elif kind == "mixed":
                lines.append(f"test cache::read_{n} ... ok")
            else:
                lines.append(f"event {n}: queued")
            if n == 71:
                lines.append("ERROR E17: expected 8 got 7")
            if n == 164:
                lines.append("WARN W09: retry scheduled")
        lines.append("exit=3")
        raw = "\n".join(lines)
        for label, body in (("raw", raw), ("utk", compact(raw))):
            yield kind, label, body


if __name__ == "__main__":
    import json
    print(json.dumps(list(prompts())))
