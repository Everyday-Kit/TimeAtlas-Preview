"""Usage: python tests/browser/frames.py . [legacy-root]. Unthrottled 3s playback."""
import bench as h
from playwright.sync_api import sync_playwright
import sys,json
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
def serve(path):
 class Handler(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
  def __init__(self,*args,**kw):super().__init__(*args,directory=path,**kw)
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
 Thread(target=server.serve_forever,daemon=True).start()
 return f'http://127.0.0.1:{server.server_port}/'
urls={'new':serve(h.root)}
if len(sys.argv)>2:
 old=Path(sys.argv[2])
 urls['old']=serve(old)+('' if (old/'sw.js').is_file() else 'tools/time-atlas/')
with sync_playwright() as pw:
 b=h.launch(pw,False)
 for n in [6,32]:
  for name,url in urls.items():
   c=h.context(b,False,n)
   p=h.page(c);h.load(p,url);h.ready(p)
   p.wait_for_timeout(300)
   result=p.evaluate("""async()=>{
    let durations=[],tasks=[],previous
    const observer=new PerformanceObserver(list=>tasks.push(...list.getEntries()))
    observer.observe({type:'longtask'})
    const click=()=>document.getElementById('play-time').click()
    click()
    const start=performance.now()
    await new Promise(resolve=>requestAnimationFrame(function sample(t){
      if(previous)durations.push(t-previous)
      previous=t
      if(t-start>=3000)resolve();else requestAnimationFrame(sample)
    }))
    click();observer.disconnect()
    durations.sort((a,b)=>a-b)
    return {frames:durations.length,p50:durations[Math.floor(durations.length*.5)],p95:durations[Math.floor(durations.length*.95)],long:tasks.length}
   }""")
   result['heap']=c.new_cdp_session(p).send('Runtime.getHeapUsage')['usedSize']
   print(name,n,json.dumps(result),flush=True)
   c.close()
 b.close()
