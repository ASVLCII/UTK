import subprocess
import tempfile
import unittest
import os
import sys
from pathlib import Path
from bench import prompts, compact
from utk import audit


class Tests(unittest.TestCase):
    def test_pairs(self):
        rows = list(prompts())
        for raw, short in zip(rows[::2], rows[1::2]):
            self.assertEqual(raw[2] == short[2], raw[0] == "control")
            for fragment in ("ERROR E17: expected 8 got 7", "WARN W09: retry scheduled", "exit=3"):
                self.assertIn(fragment, short[2])
            self.assertEqual(short[2], compact(short[2]))

    def test_unknown(self):
        data = "PASS a FAILED\r\nPASS b extra\n\x1b[31mPANIC\n雪"
        self.assertEqual(compact(data), data)

    def test_audit(self):
        stats = audit([{"call": ["test"], "input": 9}] * 2)
        self.assertEqual(stats["reported_tokens"], {"input": 18})
        self.assertEqual(stats["repeat_candidates"][0]["count"], 2)

    def test_run(self):
        with tempfile.TemporaryDirectory() as d:
            proc = subprocess.run([sys.executable, str(Path(__file__).parent / "skills/utk/scripts/utk.py"),
                                   "run", "--", sys.executable, "-c",
                                   "import sys; print('PASS example_test\\n'*10); print('ERROR',file=sys.stderr); sys.exit(7)"],
                                  env={**os.environ, "TMP": d, "TEMP": d, "TMPDIR": d},
                                  capture_output=True)
            self.assertEqual(proc.returncode, 7)
            self.assertIn(b"ERROR", proc.stdout)
            self.assertNotIn(b"example_test", proc.stdout)
            self.assertEqual(next(Path(d).glob("utk-*.log")).read_bytes().count(b"PASS"), 10)


if __name__ == "__main__":
    unittest.main()
