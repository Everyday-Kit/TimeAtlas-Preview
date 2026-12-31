"""Civil day, locked sharing, stable DOM, sky projection and date-label regression."""
import bench as h
import json
from urllib.parse import quote
from playwright.sync_api import sync_playwright

for mobile in [False,True]:
 with sync_playwright() as pw:
  b=h.launch(pw,mobile)
  c=h.context(b,mobile,6)
  c.add_init_script("""if(!localStorage.length)localStorage.setItem("dwk-time-atlas-v1",JSON.stringify({
    home:"new-york",others:["london","shanghai","zone-et","fixed-utc-p0","pago-pago"],instant:Date.UTC(2026,10,1,5,30),live:false}))""")
  p=h.page(c)
  errors=[]
  p.on("pageerror", lambda e: errors.append(str(e)))
  def click(sel):p.locator(sel).first.evaluate('e=>e.click()')
  def frames():p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
  h.load(p,h.url)
  h.ready(p)
  h.poll(p,'document.querySelectorAll("[data-art=ready]").length===4&&document.querySelector(".atlas-card .atlas-sky-moon")')
  p.evaluate("""window.card=document.querySelector('.atlas-card');window.art=card.querySelector('.atlas-sky');window.sun=card.querySelector('.atlas-day-art')""")
  assert p.evaluate("""[...document.querySelectorAll('[data-clock-type=zone],[data-clock-type=fixed]')].every(e=>!e.dataset.solar&&!e.querySelector('.atlas-day-art,.atlas-sky-moon'))""")
  def check_card_borders():
   assert p.evaluate("""()=>{
    const ctx=document.createElement('canvas').getContext('2d');
    function channels(color){
     ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
     return [...ctx.getImageData(0,0,1,1).data].slice(0,3);
    }
    return [...document.querySelectorAll('.atlas-card')].every(card=>{
     const s=getComputedStyle(card),bg=channels(s.backgroundColor),border=channels(s.borderTopColor);
     return border.every((v,i)=>v<=bg[i]) && border.some((v,i)=>v<bg[i]);
    });
   }""")
  check_card_borders()
  for _ in range(4):
   click('#lang');click('#theme');frames()
   check_card_borders()
   assert p.evaluate("""card===document.querySelector('.atlas-card')&&art===card.querySelector('.atlas-sky')&&sun===card.querySelector('.atlas-day-art')&&card.dataset.solar==='true'&&card.querySelectorAll('.atlas-sky-moon,.atlas-day-art').length===2""")
  click('.atlas-sky-details')
  chart=p.locator('#sky-altitude-chart')
  chart.wait_for()
  assert p.locator('#sky-moon-events .moon-phase-event').count()==2
  assert p.locator('#sky-moon-events [data-phase="0"] dt').inner_text()=='Next New Moon'
  assert p.locator('#sky-moon-events [data-phase="180"] dt').inner_text()=='Next Full Moon'
  assert p.locator('#sky-moon-events .moon-phase-event dd').evaluate_all("els=>els.every(e=>/\\d{2}:\\d{2}/.test(e.textContent)&&e.textContent.includes('·'))")
  assert chart.get_attribute('aria-valuemax')=='1499'
  assert '01:30' in p.inner_text('#sky-altitude-time') and '04:00' in p.inner_text('#sky-altitude-time')
  chart.press('PageUp')
  assert '01:30' in p.inner_text('#sky-altitude-time') and '05:00' in p.inner_text('#sky-altitude-time')
  assert '04:00' in p.locator('.atlas-offset').nth(1).inner_text()
  chart.evaluate("""el=>{let r=el.getBoundingClientRect();for(const [type,x] of [['pointerdown',182/340],['pointercancel',.5],['pointermove',.8]])el.dispatchEvent(new PointerEvent(type,{isPrimary:true,button:0,pointerId:30,clientX:r.left+x*r.width}))}""")
  assert 748<=int(chart.get_attribute('aria-valuenow'))<=751,chart.get_attribute('aria-valuenow')
  chart.press('Home')
  click('#sky-altitude-use')
  assert p.locator('.atlas-time span').first.inner_text()=='00:00'
  frames();check_card_borders()
  click('#settings');click('#show-phase');click('#dst');click('#settings-close')
  click('.atlas-sky-details')
  chart.wait_for()
  assert chart.get_attribute('aria-valuemax')=='1499'
  assert 'DST' in p.inner_text('#sky-context')
  click('#sky-dialog [data-dialog-close]')
  for lang in ['en','zh-CN']:
   if lang!='en':click('#lang')
   for fmt in ['12','24']:
    click('#settings');p.locator(f'#hour-format input[value="{fmt}"] + span').click();click('#settings-close')
    for w in [320,390,720,1280]:
     p.set_viewport_size(dict(width=w,height=1050))
     for _ in range(2):
      click('#compact');frames()
      assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(lang,fmt,w)
      assert p.locator('.atlas-phase-slot').count()==1
      assert p.locator('.atlas-solar[data-ready]').count()>0
      assert p.evaluate("""[...document.querySelectorAll('.atlas-solar[data-ready]')].every(s=>{
        const [rise,set]=s.querySelectorAll('.atlas-sky-details');
        const phase=s.querySelector('.atlas-phase-slot');
        const a=rise.getBoundingClientRect(),b=set.getBoundingClientRect();
        return !a.width || (Math.abs(a.top-b.top)<1 && b.left>=a.right &&
          (!phase || !phase.getBoundingClientRect().width ||
            (s.closest('.atlas-compact')
              ? Math.abs(phase.getBoundingClientRect().top-a.top)<4 && phase.getBoundingClientRect().left>=b.right
              : phase.getBoundingClientRect().top>=a.bottom)));
      })"""),(lang,fmt,w)
      assert p.evaluate("""[...document.querySelectorAll('.atlas-solar')].every(s=>
        s.parentElement.classList.contains('atlas-solar-anchor') && s.closest('.atlas-card-top'))""")
      assert p.evaluate("""(()=>{
        const s=document.querySelector('.atlas-card .atlas-solar');
        const home=document.querySelector('.atlas-card .atlas-home');
        const phase=s.querySelector('.atlas-phase-slot');
        if (!s.getBoundingClientRect().height) return true;
        return Math.abs(s.getBoundingClientRect().top-home.getBoundingClientRect().bottom)<4 &&
          getComputedStyle(phase).fontSize===getComputedStyle(home).fontSize;
      })()"""),(lang,fmt,w)
      assert p.evaluate("""[...document.querySelectorAll('.atlas-landmark')].every(e=>
        getComputedStyle(e).whiteSpace==='nowrap' && e.childElementCount===0 &&
        getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)')"""),(lang,fmt,w)
      assert p.evaluate("""document.querySelector('.atlas-card .atlas-home > .atlas-work-status') !== null""")
      label=p.locator('.atlas-sky-details').first.inner_text().strip()
      if fmt=='12':assert label.startswith('上午') if lang!='en' else label.endswith('AM'),label
      else:assert len(label)==5,label
      assert p.evaluate("""[...document.querySelectorAll('.atlas-date-text,.atlas-day-relation:not([hidden])')].every(e=>e.scrollWidth<=e.clientWidth+1 || !e.clientWidth)"""),(lang,fmt,w)
  saved=p.evaluate('JSON.stringify(localStorage)')
  payload=dict(home='new-york',others=['zone-et'],format=24,dst=True,instant=1793511000000,duration=30)
  h.load(p,h.url+'?atlas='+quote(json.dumps(payload)))
  h.poll(p,"document.querySelector('[data-solar]')")
  click('.atlas-sky-details')
  chart.wait_for()
  assert chart.is_visible() and p.locator('#sky-altitude-use').is_hidden()
  click('#sky-dialog [data-dialog-close]');click('#lang');click('#theme')
  assert saved==p.evaluate('JSON.stringify(localStorage)')
  assert not errors,errors
  print(b.version,'solar and locked shares passed')
  b.close()
