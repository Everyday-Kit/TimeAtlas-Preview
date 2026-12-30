from pathlib import Path
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
import threading, gzip, time, json, os, sys, mimetypes, re
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve()
root=base/'dist'
import subprocess
cities=json.loads(subprocess.check_output(["node","--import","tsx","--input-type=module","-e","import {cities} from './src/data/cities.ts';console.log(JSON.stringify(cities))"],cwd=base))
logs=[]
fail=''

class Server(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  path=self.path.split('?')[0].lstrip('/')
  file=(base/"dist"/path.removeprefix("TimeAtlas/")).resolve()
  if file.is_dir():file=file/'index.html'
  if not file.is_relative_to(base) or not file.exists() or fail and fail in path:
   return self.send_error(503)
  raw=file.read_bytes()

  if fail=='bad' and path.endswith('east.json'):raw+=b' '
  body=gzip.compress(raw,6)
  logs.append((file.name,len(raw),len(body),time.time()))
  time.sleep(.055+len(body)/420000)
  self.send_response(200)
  self.send_header("Content-Type",(mimetypes.guess_type(path)[0] if file.suffix!='.html' else 'text/html')+'; charset=utf-8')
  self.send_header("Content-Encoding","gzip")
  self.send_header("Cache-Control","max-age=600")
  self.send_header("Content-Length",str(len(body)))
  self.end_headers()
  try:self.wfile.write(body)
  except OSError:pass
s=ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=s.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{s.server_port}/TimeAtlas/'
def stats(rows):return [len(rows),sum(i[1] for i in rows),sum(i[2] for i in rows)]
def launch(p,mobile):
 return p.webkit.launch() if mobile else p.chromium.launch(executable_path=os.getenv('CHROMIUM'))
def context(b,mobile,n):
 ctx=b.new_context(**(dict(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True) if mobile else {}),timezone_id='Asia/Shanghai')
 if n>6:ctx.add_init_script("if(!localStorage.length)localStorage.setItem('dwk-time-atlas-v1',JSON.stringify("+json.dumps(dict(home=cities[0]['id'],others=[c['id'] for c in cities[1:n]]))+"))")
 ctx.add_init_script("""new MutationObserver((_,observer)=>{
 if(document.querySelector('.atlas-time span')?.textContent){
 observer.disconnect();requestAnimationFrame(()=>requestAnimationFrame(()=>window.clockTime=performance.now()))
 }}).observe(document,{childList:true,subtree:true});""")
 return ctx
def page(ctx):
 p=ctx.new_page()
 p.on('pageerror',lambda e:print('ERROR',e))
 p.set_default_timeout(12000)
 return p
def poll(p,js):
 for _ in range(240):
  if p.evaluate(js):return
  p.wait_for_timeout(50)
 raise Exception(js,p.locator("#atlas-offline-status").text_content(),logs)
def ready(p):
 poll(p,"""navigator.serviceWorker.controller && /Ready for offline|已准备好离线|offline ready/i.test(document.querySelector('#atlas-offline-status').textContent)""")
 return p.evaluate('performance.now()')
def cache(p):
 return p.evaluate("""async()=>{const c=await caches.open((await caches.keys()).at(-1)), keys=await c.keys();return [keys.length,(await Promise.all(keys.map(async k=>(await (await c.match(k)).arrayBuffer()).byteLength))).reduce((a,b)=>a+b,0)]}""")
def load(p,u):
 p.goto(u,wait_until='commit')
 poll(p,'window.clockTime')
 return round(p.evaluate('clockTime'))
def measure(b,mobile,n):
 global fail
 ctx=context(b,mobile,n)
 p=page(ctx)
 if not mobile:
  cd=ctx.new_cdp_session(p);cd.send("Performance.enable")
 logs.clear()
 u=url
 cold=load(p,u)
 start=p.evaluate('performance.timeOrigin')
 cpu={} if mobile else {v["name"]:round(v["value"]*1000,2) for v in cd.send("Performance.getMetrics")["metrics"] if v["name"] in ['ScriptDuration','V8CompileDuration']}
 full=round(ready(p));p.wait_for_timeout(250)
 r=dict(browser=b.version,n=p.locator('.atlas-card').count(),cold=cold,cpu=cpu,full=full,cache=cache(p),initial=stats([i for i in logs if i[3]*1000<start+cold]),total=stats(logs))
 print([i[0] for i in logs])
 logs.clear();r['warm']=load(p,u);p.wait_for_timeout(350);r['warmNet']=stats(logs)
 p.close();fail='TimeAtlas' if mobile else '';ctx.set_offline(not mobile);logs.clear();p=page(ctx)
 r['offline']=load(p,u)
 p.evaluate("""()=>{document.querySelector('#add').click();[...document.querySelectorAll('.city-option')].find(b=>b.textContent.includes('Almaty')).click();window.t=performance.now();document.querySelector('#city-save').click()}""")
 poll(p,"""()=>{const c=document.querySelector('[data-city-id=almaty]');return c&&c.dataset.art==='ready'}""")
 r['add']=round(p.evaluate('new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now()-t)))'))
 r['offNet']=stats(logs)
 print(json.dumps(r),flush=True);ctx.close();fail=''
if __name__=='__main__':
 with sync_playwright() as p:
  for m in [False,True]:
   b=launch(p,m)
   for n in [6,32]:
    for _ in range(int(sys.argv[2])):measure(b,m,n)
   b.close()
