"""Drive playback with controlled animation frame timestamps. Real frames are timed separately."""
import bench as h
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 for mobile in ([False] if __import__("os").environ.get("TIMEATLAS_SMOKE_ONLY")=="1" else [False,True]):
  b=h.launch(pw,mobile)
  ctx=h.context(b,mobile,6)
  p=h.page(ctx)
  h.load(p,h.url)
  h.ready(p)
  p.evaluate("""()=>{
   const click=id=>document.getElementById(id).click()
   const step=document.getElementById('step')
   const stored=()=>JSON.parse(localStorage.getItem('dwk-time-atlas-v1'))
   click('dock-date')
   const date=document.getElementById('date-value')
   date.value='2026-12-31T23:59'
   date.dispatchEvent(new Event('input'))
   click('date-apply')
   const orig=requestAnimationFrame
   let serial=0
   const callbacks=new Map()
   const cancel=window.cancelAnimationFrame
   const wall=performance.now.bind(performance)
   let tick=wall()
   performance.now=()=>tick
   window.requestAnimationFrame=fn=>{callbacks.set(--serial,fn);return serial}
   window.cancelAnimationFrame=id=>id<0?callbacks.delete(id):cancel(id)
   try{
    for(const n of [1,5,10,15,30,60,120,240,360,720,1440]){
     step.value=String(n);step.dispatchEvent(new Event('change'))
     const before=stored().instant
     click('play-time');click('compact');click('dock-toggle')
     if(document.getElementById('collapsed-play-time').getAttribute('aria-pressed')!=='true')throw Error('Collapse paused playback')
     tick+=1000
     for(const [id,f] of [...callbacks]){callbacks.delete(id);f(tick)}
     click('collapsed-play-time')
     if(document.getElementById('play-time').getAttribute('aria-pressed')!=='false')throw Error('Collapsed pause not synced')
     click('dock-toggle')
     if(stored().instant-before!==60000*n)throw Error('Playback step '+n)
     if(n===1&&!document.getElementById('dock-date').textContent.includes('27'))throw Error('Year')
    }
   }finally{window.requestAnimationFrame=orig;window.cancelAnimationFrame=cancel;performance.now=wall}
  }""")
  p.reload()
  h.ready(p)
  p.evaluate("""()=>{
   document.getElementById('dock-date').click()
   const date=document.getElementById('date-value')
   date.value='2032-12-30T23:56'
   date.dispatchEvent(new Event('input'));document.getElementById('date-apply').click()
   document.getElementById('lang').click()
  }""")
  label=p.inner_text('#atlas-time-offset')
  assert '年' in label and label.endswith('(距今)') and ' ' not in label,label
  p.eval_on_selector('#dock-toggle','e=>e.click()')
  assert label==p.inner_text('#atlas-collapsed-offset')
  print(b.version,'11 playback speeds, rollover and elapsed time OK')
  b.close()
