import sys,types
from pathlib import Path
from unittest.mock import patch
p=sys.argv[1]
sys.path.insert(0,str(Path(sys.argv[2])/'src'))
for m in ('humanize','urllib3'):
 sys.modules[m+'._version']=types.SimpleNamespace(__version__='2.0.0')
def raises(exc,f):
 try:f()
 except exc:return
 raise AssertionError(exc)
if p=='its':
 from itsdangerous.encoding import int_to_bytes as f
 assert f(0)==b'' and f(256)==b'\x01\x00'
 assert f(1,min_length=3)==b'\0\0\1' and f(256,min_length=1)==f(256)
 assert f(0,min_length=8)==bytes(8)
 for i in (-1,9):raises(ValueError,lambda:f(1,min_length=i))
 raises(TypeError,lambda:f(1,2))
if p=='req':
 from requests.utils import guess_filename
 for n,e in [(Path('dir/a.txt'),'a.txt'),(Path('<stdin>'),None),(3,None),(b'd/a',b'a'),('<stdin>',None),('a/b','b')]:
  assert guess_filename(types.SimpleNamespace(name=n))==e
if p=='human':
 from humanize.filesize import naturalsize as f
 assert f(1000,gnu=True)=='1000B' and f(1024,gnu=True)=='1.0K'
 assert f(-1048576,gnu=True)=='-1.0M' and f(1000)=='1.0 kB' and f(1024,binary=True)=='1.0 KiB'
if p=='url':
 from urllib3.util.timeout import Timeout,TimeoutStateError
 t=Timeout()
 raises(TimeoutStateError,t.get_connect_duration)
 with patch('time.monotonic',return_value=0.0):
  assert t.start_connect()==0
  raises(TimeoutStateError,t.start_connect)
 with patch('time.monotonic',return_value=2.5):assert t.get_connect_duration()==2.5
print(p,'PASS')
