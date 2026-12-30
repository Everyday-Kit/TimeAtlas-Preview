import os,sys,threading,re
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def translate_path(self,path):
  return super().translate_path(path.replace('/TimeAtlas/', '/dist/',1))
s=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=s.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{s.server_port}/TimeAtlas/'
with sync_playwright() as pw:
 for mobile in ([False] if os.environ.get('TIMEATLAS_SMOKE_ONLY')=='1' else [False,True]):
  b=pw.webkit.launch() if mobile else pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
  c=b.new_context(timezone_id='Asia/Shanghai',viewport={'width':390 if mobile else 1280,'height':844},has_touch=mobile,is_mobile=mobile)
  p=c.new_page();errors=[]
  p.on('pageerror',lambda e:(errors.append(e),print(e,flush=True)))
  p.set_default_timeout(6000)
  p.goto(url)
  def click(id):p.eval_on_selector('#'+id,'e=>e.click()')
  assert p.locator('.atlas-card').count()==6
  p.evaluate('window.first=document.querySelector(".atlas-card")')
  assert p.title()=='TimeAtlas' and not p.locator('body>header,.atlas-back').count()
  assert re.fullmatch(r'[0-9]{6}-[1-9][0-9]*',p.inner_text('#atlas-footer-version'))
  guide=p.locator('#atlas-install-guide')
  assert guide.is_visible() and not guide.evaluate('e=>e.open')
  guide.locator('summary').click()
  assert guide.evaluate('e=>e.open') and p.locator('#atlas-install-steps li').count()>=3
  click('lang')
  assert '安装 TimeAtlas' in guide.locator('summary').inner_text()
  assert p.text_content('#sort-label')=='排序'
  click('lang')
  guide.locator('summary').click()
  assert not guide.evaluate('e=>e.open')
  click('share')
  assert p.input_value('#share-url')==url
  assert not p.locator('#share-png-layout').is_visible()
  assert p.locator('#share-close').bounding_box()['height']>=44
  p.locator('#share-kind input[value=group]').check()
  assert p.input_value('#share-url').startswith(url+'?s=1.')
  p.locator('#share-kind input[value=time]').check()
  p.locator('#share-duration label:has(input[value="30"])').click()
  assert p.locator('#share-duration input[value="30"]').is_checked()
  fixed_link=p.input_value('#share-url')
  p.evaluate("Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async value=>{window.copiedTimes=value}}})")
  click('share-copy-times')
  copied=p.evaluate('window.copiedTimes')
  blocks=copied.split(chr(10)*2)
  assert len(blocks)==6 and all(len(block.splitlines())==2 for block in blocks),copied
  assert all(block.count('UTC')==(2 if '→ UTC' in block else 1) for block in blocks),copied
  p.locator('#share-kind input[value=image]').check()
  assert p.input_value('#share-url')==fixed_link
  assert p.locator('#share-png-layout').is_visible()
  before=p.locator('#cards').evaluate("e=>e.classList.contains('atlas-compact')")
  assert p.locator('#share-png-layout input[value=compact]').is_checked()==before
  p.locator('#share-png-layout input[value=compact]').check()
  assert p.locator('#share-export-png').is_visible() and not p.locator('#share-send').is_visible()
  with p.expect_download(timeout=30000) as png:
   click('share-export-png')
  assert png.value.suggested_filename=='TimeAtlas-meeting.png'
  compact=png.value.path().read_bytes()
  assert compact[:8]==bytes([137,80,78,71,13,10,26,10])
  p.locator('#share-png-layout input[value=expanded]').check()
  with p.expect_download(timeout=30000) as expanded_png:
   click('share-export-png')
  expanded=expanded_png.value.path().read_bytes()
  assert expanded[:8]==compact[:8]
  assert int.from_bytes(compact[20:24],'big') < int.from_bytes(expanded[20:24],'big')
  assert p.locator('#cards').evaluate("e=>e.classList.contains('atlas-compact')")==before
  click('share-close')
  click('settings')
  assert p.evaluate("document.activeElement.tagName==='H2' && document.documentElement.classList.contains('atlas-modal-open')")
  assert p.locator('#settings-close').bounding_box()['height']>=44
  p.select_option('#hour-format','12');click('settings-close')
  click('theme');click('lang')
  click('next-step');click('play-time');click('compact')
  assert p.get_attribute('#play-time','aria-pressed')=='true'
  assert not p.locator('#collapsed-play-time').is_visible()
  click('dock-toggle')
  assert p.locator('#collapsed-play-time').is_visible()
  assert p.get_attribute('#collapsed-play-time','aria-pressed')=='true'
  before_time=p.inner_text('#collapsed-time')
  expect(p.locator('#collapsed-time')).not_to_have_text(before_time)
  p.locator('#collapsed-play-time').click()
  assert p.get_attribute('#collapsed-play-time','aria-pressed')=='false'
  assert p.get_attribute('#play-time','aria-pressed')=='false'
  p.locator('#collapsed-play-time').click()
  assert p.get_attribute('#collapsed-play-time','aria-pressed')=='true'
  click('dock-toggle')
  assert not p.locator('#collapsed-play-time').is_visible()
  assert p.get_attribute('#play-time','aria-pressed')=='true'
  p.locator('#play-time').click()
  assert p.get_attribute('#play-time','aria-pressed')=='false'
  assert p.evaluate("first===document.querySelector('.atlas-card') && document.documentElement.scrollWidth<=innerWidth")
  click('lang');click('meeting-open')
  p.wait_for_selector('.atlas-preferred-slot',state='attached')
  click('meeting-run')
  p.wait_for_selector('#meeting-results .atlas-meeting-slot',state='attached')
  p.evaluate("document.querySelector('#meeting-dialog').close()")
  click('sort')
  assert p.locator('#cards .modify').first.is_disabled()
  p.locator('[data-city-id=new-york]').press('ArrowDown');click('sort')
  assert p.locator('#cards .modify').first.is_enabled()
  assert p.locator('.atlas-card').nth(1).get_attribute('data-city-id')=='london'
  saved=p.evaluate('JSON.stringify(localStorage)')
  p.evaluate("(hash)=>location.hash=hash", '#QWLT2ZPWI')
  expect(p.locator('.atlas-card')).to_have_count(2)
  expect(p.locator('.atlas-card').first).to_have_attribute('data-city-id','london')
  assert p.locator('.atlas-card').nth(1).get_attribute('data-city-id')=='sydney'
  assert p.evaluate('JSON.stringify(localStorage)')==saved
  click('shared-exit')
  expect(p).to_have_url(url)
  expect(p.locator('.atlas-card')).to_have_count(6)
  expect(p.locator('#shared-notice')).to_be_hidden()
  # Keep the SVG and its astronomical layer alive across profile and city changes.
  expect(p.locator('#cards > [data-art=ready]')).to_have_count(6)
  p.evaluate("""() => {
   const grid = document.getElementById('cards')
   const previous = [...grid.children]
   const skyline = previous.map(card => card.querySelector('.atlas-sky'))
   const click = id => document.getElementById(id).click()
   const check = (ok, message) => {if(!ok) throw Error(message)}
   const verify = () => previous.forEach((card,i) => {
     check(grid.children[i] === card && skyline[i] === card.querySelector('.atlas-sky'), 'Replaced '+card.dataset.cityId)
   })
   const home = previous[0]
   const note = () => home.querySelector('.atlas-city-note').textContent
   const contacts = () => home.querySelector('.atlas-city-contacts').textContent
   click('settings'); click('show-work'); click('settings-close')
   click('profiles-open')
   document.getElementById('profile-note').value='Team A'
   document.getElementById('profile-contacts').value='Alice'
   document.querySelectorAll('#profile-days input').forEach(el=>el.checked=false)
   click('profile-save')
   verify()
   check(note()==='Team A' && contacts()==='Alice', 'Profile was not updated')
   check(home.querySelector('.atlas-work-status').dataset.status==='off', 'Work status is stale')
   function choose(city) {
     const option = [...document.querySelectorAll('#city-results .city-option')].find(b=>b.textContent.includes(city))
     check(option, 'Unavailable city '+city)
     option.click()
     click('city-save')
   }
   click('add'); choose('Almaty')
   verify()
   check(grid.lastElementChild.dataset.cityId==='almaty', 'Clock missing')
   click('add'); choose('Almaty')
   verify()
   check(grid.children.length===6, 'Clock not removed')
   document.getElementById('group-name').value='Test'
   click('group-new')
   check(grid.children.length===1 && grid.firstElementChild===home, 'Home clock not reused')
   check(!note() && !contacts(), 'Profile leaked into a different group')
   const select = document.getElementById('group-select')
   select.value='default'; select.dispatchEvent(new Event('change'))
   check(note()==='Team A' && contacts()==='Alice' && grid.firstElementChild===home, 'Lost original profile')
   const london = grid.querySelector('[data-city-id=london]')
   const tokyo = grid.querySelector('[data-city-id=tokyo]')
   home.querySelector('.modify').click()
   document.querySelector('#home-source [data-source=manual]').click()
   choose('London')
   check(!london.isConnected && grid.firstElementChild.dataset.cityId==='london','Home role did not change')
   check(grid.querySelectorAll('.atlas-phase-slot').length===1 && tokyo.isConnected, 'Unexpected home controls')
   grid.firstElementChild.querySelector('.modify').click()
   check(document.getElementById('city-dialog').open, 'New home still has a remove action')
   click('city-close')
  }""")
  click('daylight-toggle')
  p.wait_for_selector('#daylight .day-pins button[data-city=london]',state='attached')
  assert p.locator('#daylight select').input_value()=='london'
  click('daylight-toggle')
  assert not p.locator('#daylight canvas').count()
  assert not errors,errors
  print(b.version,'passed')
  b.close()
