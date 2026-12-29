import sys
from pathlib import Path
p,d,deps=sys.argv[1:]
root=Path(d).resolve()/'src'
sys.path[:0]=[str(root),deps]
mod=__import__('jinja2' if p=='jinja' else p)
assert root in Path(mod.__file__).resolve().parents
if p=='click':
 from click.testing import CliRunner
 from click.types import PortRange
 assert mod.PortRange is PortRange
 for zero in (False,True):
  @mod.command()
  @mod.argument('port',type=PortRange(allow_zero=zero))
  def cmd(port): mod.echo(port)
  for s in ('0','1','65535','65536','bad'):
   r=CliRunner().invoke(cmd,[s])
   if s in ('1','65535') or (zero and s=='0'): assert r.exit_code==0 and r.output.strip()==s
   else: assert r.exit_code==2
 assert PortRange().min==1
elif p=='flask':
 from flask.helpers import no_content
 app=mod.Flask(__name__)
 class Custom(mod.Response): pass
 app.response_class=Custom
 with app.app_context():
  r=mod.no_content()
  assert isinstance(r,Custom) and r.status_code==204 and r.data==b''
 @app.route('/')
 def view(): return no_content(headers={'X-Check':'yes'})
 r=app.test_client().get('/')
 assert r.status_code==204 and not r.data and r.headers['X-Check']=='yes'
elif p=='jinja':
 env=mod.Environment()
 for v,b in [(None,True),('',True),(' \t',True),(0,False),(False,False),([],False),(' a ',False)]:
  assert env.from_string('{{ x is blank }}').render(x=v)==str(b)
 assert env.from_string('{{ xs|nonblank }}').render(xs=iter([None,'',0,False,'x',' ']))=="[0, False, 'x']"
print(d,'PASS')
