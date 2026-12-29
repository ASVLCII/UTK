import datetime as dt
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).parent / "skills/utk/scripts"))
from utk_reports import collect, export, markdown, totals

today = dt.date.today()
def usage(n):
    start = dt.datetime.combine(today - dt.timedelta(days=n-1), dt.time())
    return {"range":{"from":start.timestamp()*1000},"cost":n/10,
            "tokens":{"input":100*n,"output":n,"reasoning":n,"cache":{"read":n,"write":0}}}

with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    (root/f"{today}.log").write_text("5000\n-1000\ninvalid\n")
    rows = collect(root, 2, usage)
    _, tokens, cost, checks, saved = totals(rows)
    assert (tokens, round(cost, 5), checks, saved) == (1442, 1.4, 2, 1000)
    assert totals(rows[:7])[1] == 721
    assert rows[0][3:] == [2, 1000] and rows[1][4] is None
    assert "$0.00200" in markdown(rows, 2, 500)
    assert totals(collect(root,1,lambda n:None))[1] is None
    args = SimpleNamespace(mode="dashboard",weeks=1,output=root/"stats.txt",once=True,rate=None,speed=None)
    export(root,args,usage)
    text=args.output.read_text(encoding="utf8")
    assert "UTK // OPENCODE" in text and str(today) in text and "1,000" in text
    assert "\033" not in text and not (root/"dashboard.html").exists()
