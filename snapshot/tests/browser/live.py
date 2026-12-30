"""Check the published worker and every URL against the local release manifest."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json,re,subprocess,sys
from pathlib import Path
from urllib.parse import urljoin
root=Path(__file__).resolve().parents[2]/"dist"
source=(root/'sw.js').read_bytes()
version=re.search(rb'VERSION="([^"]+)"',source).group(1).decode()
manifest=json.loads(source.split(b'const manifest=')[1].split(b';\n')[0])
base='https://everyday-kit.github.io/TimeAtlas/'
def fetch(path):
 return subprocess.check_output(['curl','-fsSL','--max-time','35','--retry','2','--compressed',urljoin(base,path)])
def verify(item):
 path,expected=item
 data=fetch(path)
 digest=sha256(data).hexdigest()
 if digest!=expected: raise ValueError((path,digest,expected))
 return len(data)
if __name__=='__main__':
 worker=fetch('sw.js')
 print('Expected',version,'published',re.search(rb'VERSION="([^"]+)"',worker).group(1).decode(),flush=True)
 assert worker==source
 with ThreadPoolExecutor(6) as pool:
  total=sum(pool.map(verify,manifest.items()))
 assert sha256(fetch('')).hexdigest()==manifest['./index.html?v='+version]
 print(len(manifest),'published resources match SHA-256;',total,'bytes, directory entry matches')
