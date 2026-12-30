import bench as h
from playwright.sync_api import sync_playwright
from urllib.parse import quote
import json
with sync_playwright() as pw:
 for mobile in [False,True]:
  b=h.launch(pw,mobile);ctx=h.context(b,mobile,6)
  if not mobile:
   ctx.grant_permissions(['geolocation']);ctx.set_geolocation({'latitude':23.123456,'longitude':113.123456})
  p=h.page(ctx);p.set_viewport_size({'width':390,'height':844})
  p.emulate_media(reduced_motion='reduce')
  h.load(p,h.url);h.ready(p)
  h.poll(p,'!!document.querySelector("[data-solar]")')
  def click(sel):p.locator(sel).first.evaluate('e=>e.click()')
  def details():
   p.locator('.atlas-sky-details').first.press('Enter')
   h.poll(p,'document.querySelector("#sky-dialog").open')
   p.locator("#sky-events dd").first.wait_for()
  details()
  print('details',p.inner_text('#sky-dialog'))
  assert p.locator('#sky-events dd').count()==6
  if not mobile:
   click('#sky-locate');h.poll(p,'document.querySelector("#sky-context").textContent.includes("device")')
   assert not p.evaluate('JSON.stringify(localStorage).includes("23.123456")')
   click('#sky-locate')
  click('#sky-dialog button[data-dialog-close]')
  click('#lang');click('#theme');click('#compact')
  click('#settings');p.select_option('#hour-format','12');click('#dst');click('#settings-close')
  details();print('localized',p.inner_text('#sky-dialog'))
  assert '日出' in p.inner_text('#sky-events') and '夏令时' in p.inner_text('#sky-context')
  assert p.locator('#sky-dialog').evaluate('d=>d.scrollWidth<=d.clientWidth')
  click('#sky-dialog button[data-dialog-close]')
  click('#sort');p.locator('[data-city-id=new-york]').press('ArrowDown');click('#sort')
  ids=lambda:p.evaluate('[...document.querySelectorAll(".atlas-card")].map(c=>c.dataset.cityId)')
  assert ids()[1]=='london'
  click('[data-city-id=london] .modify');p.wait_for_timeout(600)
  assert 'london' not in ids()
  h.load(p,h.url);h.poll(p,'!!window.Astronomy')
  assert 'london' not in ids() and p.input_value('#hour-format')=='12'
  box=p.locator('#ruler').bounding_box()
  p.mouse.move(box['x']+180,box['y']+20);p.mouse.down();p.mouse.move(box['x']+40,box['y']+20,steps=12);p.mouse.up()
  before=p.evaluate("localStorage.getItem('dwk-time-atlas-v1')")
  obj=dict(home='sydney',others=['cairo','zone-et','lima'],dst=True,format=24,instant=1712601600000)
  if mobile:h.fail='TimeAtlas'
  else:ctx.set_offline(True)
  h.load(p,h.url+'?atlas='+quote(json.dumps(obj)))
  h.poll(p,'document.querySelector("[data-solar]")?.dataset.cityId==="sydney"')
  assert ids()==['sydney','cairo','zone-et','lima']
  details();assert '日出' in p.inner_text('#sky-events')
  click('#sky-dialog button[data-dialog-close]')
  click('[data-city-id=zone-et] .atlas-sky-details')
  assert '没有坐标' in p.inner_text('#sky-context')
  assert before==p.evaluate("localStorage.getItem('dwk-time-atlas-v1')")
  print(mobile,'offline sharing and persistence OK')
  h.fail='';b.close()
