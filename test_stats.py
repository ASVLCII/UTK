import contextlib
import datetime
import io
import runpy
import tempfile
from pathlib import Path

stats = runpy.run_path(str(Path(__file__).parent / "skills/utk/scripts/utk.py"))["stats"]
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    log = root / (datetime.date.today().isoformat() + ".log")
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        stats(root, None)
        log.write_text("8000\n-4000\ninvalid\n")
        stats(root, None, 2, 500)
        log.write_text("-400\n")
        stats(root, None)
    for expected in ("No UTK measurements", "1,000", "$0.00200", "2.00s", "-100"):
        assert expected in out.getvalue()
