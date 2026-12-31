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
  original_viewport=p.viewport_size
  for width in (320,390,430,1280):
   p.set_viewport_size({'width':width,'height':844})
   assert p.evaluate("""[...document.querySelectorAll('.atlas-actions .atlas-btn:not([hidden])')].every(b=>{
     const r=b.getBoundingClientRect();
     return Math.abs(r.width-r.height)<1 && [28,34,40].some(h=>Math.abs(r.height-h)<1);
   })"""),width
  click('groups-toggle')
  for width in (320,390,430,1280):
   p.set_viewport_size({'width':width,'height':844})
   assert p.locator('.atlas-group-label').is_visible()
   assert p.locator('#group-manage').bounding_box()['height']==28
   assert p.locator('.atlas-group-tab[aria-pressed=true]').bounding_box()['height']==28
   assert p.evaluate("""()=>['#add','#now','.atlas-group-tab[aria-pressed=true]'].every(s=>{
     const el=document.querySelector(s);return getComputedStyle(el).backgroundColor==='rgb(22, 60, 96)';
   })"""),width
  click('groups-toggle')
  p.set_viewport_size(original_viewport)
  # Minimal presentation must not mutate either saved stretch state.
  def verify_home_baseline():
   # Content-visibility can defer offscreen cards. Check the first visible secondary status.
   assert p.locator('.atlas-card-top > div > .atlas-work-status').first.evaluate("""e=>
     e.clientWidth>0 && e.getBoundingClientRect().right<=e.closest('.atlas-card-top').getBoundingClientRect().right+1
   """)
   assert p.locator('.atlas-home').first.evaluate("""e=>{
     const label=e.querySelector(':scope > span'),status=e.querySelector('.atlas-work-status');
     if (!label || !status || status.hidden) return false;
     const a=getComputedStyle(label),b=getComputedStyle(status);
     return a.fontSize===b.fontSize && a.fontWeight===b.fontWeight && a.lineHeight===b.lineHeight
       && getComputedStyle(e).alignItems==='baseline';
   }""")
   assert p.locator('.atlas-home').first.evaluate("""e=>{
     const status=e.querySelector('.atlas-work-status'), city=e.closest('.atlas-card-top').querySelector('.atlas-city');
     const original=status.textContent, offset=city.querySelector('.atlas-offset');
     const originalOffset=offset.textContent, before=city.getBoundingClientRect();
     const top=e.closest('.atlas-card-top'), card=top.closest('.atlas-card');
     const originalType=card.dataset.clockType, lang=document.documentElement.lang;
     try {
       status.textContent='A very long holiday name '.repeat(20);
       for (const [language,type,label] of [
         ['en','city','Home +26:00'], ['en','city','UTC+14:00'],
         ['zh-CN','city','当前城市 +26:00'], ['zh-CN','city','当前时钟 −26:00'],
         ['en','zone','AWST · Home +26:00'], ['zh-CN','zone','AWST · 当前时钟 +26:00']
       ]) {
         document.documentElement.lang=language;
         card.dataset.clockType=type;
         offset.textContent=label;
         const after=city.getBoundingClientRect(), r=status.getBoundingClientRect();
         const style=getComputedStyle(status), row=e.getBoundingClientRect();
         if (Math.abs(before.left-after.left)>=1 || Math.abs(before.width-after.width)>=1
           || r.right>row.right+1 || r.right>offset.getBoundingClientRect().left-7
           || style.textOverflow!=='ellipsis' || status.scrollWidth<=status.clientWidth) {
           throw new Error(JSON.stringify({
             language,type,label,cityBefore:before.width,cityAfter:after.width,
             statusRight:r.right,homeRight:row.right,homeMaxWidth:getComputedStyle(e).maxWidth,
             offsetLeft:offset.getBoundingClientRect().left,
             textOverflow:style.textOverflow,scrollWidth:status.scrollWidth,clientWidth:status.clientWidth
           }));
         }
       }
       return true;
     } finally {
       status.textContent=original;
       offset.textContent=originalOffset;
       card.dataset.clockType=originalType;
       document.documentElement.lang=lang;
     }
   }""")
   assert p.locator('.atlas-card-top').first.evaluate("""top=>{
     const [left,right]=top.children, title=right.querySelector('h2');
     const probe=document.createElement('div');
     const initial=top.getBoundingClientRect();
     const a=left.getBoundingClientRect(), b=right.getBoundingClientRect();
     if (getComputedStyle(top).display!=='grid' || Math.abs(a.width-b.width)>1) return false;
     // A long right-aligned city title may use the left track without moving either track.
     const original=title.style.width;
     title.style.width='100cqi';
     try {
       const t=title.getBoundingClientRect();
       if (t.left>=b.left-1 || Math.abs(t.right-b.right)>1) return false;
     } finally { title.style.width=original; }
     // Each column contributes in-flow height independently.
     for (const column of [left,right]) {
       probe.style.height=(initial.height+32)+'px';
       column.append(probe);
       const height=top.getBoundingClientRect().height;
       const expected=Math.max(left.getBoundingClientRect().height,right.getBoundingClientRect().height);
       probe.remove();
       if (height<initial.height+31 || Math.abs(height-expected)>1) return false;
     }
     return true;
   }""")
  original_compact=p.locator('#cards').evaluate("e=>e.classList.contains('atlas-compact')")
  for compact in (False,True):
   if p.locator('#cards').evaluate("e=>e.classList.contains('atlas-compact')")!=compact:
    click('compact')
   click('settings')
   p.locator('#city-cards-section summary').click()
   p.check('#show-work')
   verify_home_baseline()
   p.check('#minimal-cards')
   expect(p.locator('#compact')).to_be_hidden()
   expect(p.locator('#cards')).to_have_class(re.compile(r'\batlas-minimal\b'))
   expect(p.locator('#cards')).to_have_class(re.compile(r'\batlas-compact\b'))
   expect(p.locator('.atlas-card').first).to_have_css('min-height','0px')
   expect(p.locator('.atlas-card-actions').first).to_be_hidden()
   verify_home_baseline()
   click('compact')  # Even a programmatic click must not mutate the saved mode.
   p.uncheck('#minimal-cards')
   expect(p.locator('#compact')).to_be_visible()
   assert p.locator('#cards').evaluate("e=>e.classList.contains('atlas-compact')")==compact
   click('settings-close')
  if p.locator('#cards').evaluate("e=>e.classList.contains('atlas-compact')")!=original_compact:
   click('compact')
  assert p.locator('#settings').evaluate("e=>getComputedStyle(e).boxShadow!=='none'")
  assert p.locator('.atlas-card').first.evaluate("e=>getComputedStyle(e).boxShadow!=='none'")
  if not mobile:
   button=p.locator('#settings')
   resting=button.evaluate("e=>getComputedStyle(e).boxShadow")
   button.hover()
   p.mouse.down()
   expect(button).to_have_css('transform','matrix(1, 0, 0, 1, 1, 1)')
   assert button.evaluate("e=>getComputedStyle(e).boxShadow")!=resting
   p.mouse.up()
   expect(p.locator('#settings-dialog')).to_be_visible()
   click('settings-close')
   expect(button).to_have_css('transform','none')
   expect(button).to_have_css('box-shadow',resting)
  p.evaluate('window.first=document.querySelector(".atlas-card")')
  assert p.title()=='TimeAtlas' and not p.locator('body>header,.atlas-back').count()
  assert re.fullmatch(r'[0-9]{6}-[1-9][0-9]*',p.inner_text('#atlas-footer-version'))
  assert p.locator('.atlas-footer').evaluate("e=>getComputedStyle(e).justifyContent==='center'")
  assert '© TimeAtlas' in p.locator('.atlas-footer').inner_text()
  guide=p.locator('#atlas-install-guide')
  assert guide.is_visible() and not guide.evaluate('e=>e.open')
  guide.locator('summary').click()
  assert guide.evaluate('e=>e.open') and p.locator('#atlas-install-steps li').count()>=3
  click('lang')
  assert '安装 TimeAtlas' in guide.locator('summary').inner_text()
  assert '版权：TimeAtlas' in p.locator('.atlas-footer').inner_text()
  assert '开发者：ChrisLee0' in p.locator('.atlas-footer').inner_text()
  assert p.locator('#sort').is_hidden()
  assert p.text_content('#sort-label')=='完成'
  click('lang')
  guide.locator('summary').click()
  assert not guide.evaluate('e=>e.open')
  click('share')
  assert p.input_value('#share-url')==url
  def verify_qr_download():
   actions=p.locator('#share-dialog .atlas-share-actions .atlas-btn:visible')
   widths=[b.bounding_box()['width'] for b in actions.all()]
   assert max(widths)-min(widths)<1,widths
   heights=[b.bounding_box()['height'] for b in actions.all()]
   assert min(heights)>=34 and max(heights)-min(heights)<1,heights
   assert actions.count()==p.locator('#share-dialog .atlas-share-actions .atlas-btn:visible svg').count()
   with p.expect_download(timeout=30000) as qr:
    click('share-export-qr')
   assert qr.value.suggested_filename=='TimeAtlas-qr.png'
   data=qr.value.path().read_bytes()
   assert data[:8]==bytes([137,80,78,71,13,10,26,10])
   assert (int.from_bytes(data[16:20],'big'),int.from_bytes(data[20:24],'big'))==(1024,1024)
  verify_qr_download()
  assert not p.locator('#share-png-layout').is_visible()
  assert p.locator('#share-close').bounding_box()['height']==40
  p.locator('#share-kind input[value=group]').check()
  assert p.input_value('#share-url').startswith(url+'?s=1.')
  verify_qr_download()
  p.locator('#share-kind input[value=time]').check()
  p.locator('#share-duration label:has(input[value="30"])').click()
  assert p.locator('#share-duration input[value="30"]').is_checked()
  fixed_link=p.input_value('#share-url')
  verify_qr_download()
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
  assert p.locator('#share-export-qr').is_hidden()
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
  p.locator('#share-kind input[value=time]').check()
  assert p.locator('#share-export-qr').is_visible()
  assert p.locator('#cards').evaluate("e=>e.classList.contains('atlas-compact')")==before
  click('share-close')
  click('settings')
  assert p.evaluate("document.activeElement.tagName==='H2' && document.documentElement.classList.contains('atlas-modal-open')")
  assert p.locator('#settings-close').bounding_box()['height']==40
  for language in ('en','zh-CN'):
   if p.evaluate('document.documentElement.lang') != language:click('lang')
   for width in (320,390,430,1280):
    p.set_viewport_size({'width':width,'height':844})
    assert p.evaluate("""()=>{
      const groups=[...document.querySelectorAll('.atlas-clock-settings-pair .atlas-duration-options')];
      const rects=groups.map(g=>g.getBoundingClientRect());
      return groups.length===2 && Math.abs(rects[0].width-rects[1].width)<1 &&
        Math.abs(rects[0].top-rects[1].top)<1 &&
        groups.every(g=>g.querySelectorAll('input:checked').length===1 &&
          [...g.querySelectorAll('label > span')].every(s=>s.scrollWidth<=s.clientWidth+1)) &&
        document.querySelector('#settings-dialog').scrollWidth<=document.querySelector('#settings-dialog').clientWidth;
    }"""),(language,width)
  if p.evaluate('document.documentElement.lang')!='en':click('lang')
  p.set_viewport_size(original_viewport)
  p.locator('#hour-format input[value="12"] + span').click()
  expect(p.locator('#hour-format input[value="12"]')).to_be_checked()
  p.locator('#offset-mode input[value="utc"] + span').click()
  expect(p.locator('#offset-mode input[value="utc"]')).to_be_checked()
  click('settings-close');click('settings')
  expect(p.locator('#hour-format input[value="12"]')).to_be_checked()
  expect(p.locator('#offset-mode input[value="utc"]')).to_be_checked()
  p.locator('#offset-mode input[value="home"] + span').click()
  click('settings-close')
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
  p.locator('#meeting-allow-off').check()
  click('meeting-run')
  p.wait_for_selector('#meeting-results .atlas-meeting-slot',state='attached')
  p.evaluate("document.querySelector('#meeting-dialog').close()")
  click('settings')
  assert not p.locator('#city-cards-section').evaluate('e=>e.open')
  p.locator('#city-cards-section summary').click()
  p.locator('#reorder-cities').click()
  assert p.locator('#settings-dialog').is_hidden()
  assert p.locator('#sort').is_visible()
  assert p.locator('#cards .atlas-time').first.is_disabled()
  p.locator('[data-city-id=new-york]').press('ArrowDown');click('sort')
  assert p.locator('#sort').is_hidden()
  assert p.locator('#cards .atlas-time').first.is_enabled()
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
  p.locator(".atlas-city-details-trigger").first.click()
  p.locator("#holidays-tab").click()
  info=p.locator('.holiday-info')
  details=info.locator('.holiday-details')
  expect(details.locator('summary')).to_be_visible()
  expect(details.locator('.holiday-details-body')).to_be_hidden()
  public_filter=p.locator('.holiday-tools').first.locator('button').nth(1)
  expected_public=p.evaluate("document.documentElement.lang==='zh-CN'?'公共日历':'Public'")
  expect(public_filter).to_have_text(expected_public)
  details.locator('summary').click()
  expect(details.locator('.holiday-details-body')).to_be_visible()
  year=p.locator('.city-year select')
  original_year=year.input_value()
  year.select_option(str(int(original_year)-1))
  expect(details).to_have_js_property('open',True)
  year.select_option(original_year)
  expect(details).to_have_js_property('open',True)
  details.locator('summary').click()
  expect(details.locator('.holiday-details-body')).to_be_hidden()
  p.locator("#profile-cancel").click()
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
   click('settings');
    // Earlier layout checks may already have enabled this setting.
    if (!document.getElementById('show-work').checked) click('show-work');
    click('settings-close')
   home.querySelector('.atlas-city-details-trigger').click()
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
   home.querySelector('.atlas-city-details-trigger').click(); click('profile-change')
   document.querySelector('#home-source [data-source=manual]').click()
   choose('London')
   check(london.isConnected && home.isConnected, 'Picker applied draft early')
   click('profile-save')
   check(!london.isConnected && grid.firstElementChild.dataset.cityId==='london','Home role did not change')
   check(grid.querySelectorAll('.atlas-phase-slot').length===1 && tokyo.isConnected, 'Unexpected home controls')
   grid.firstElementChild.querySelector('.atlas-city-details-trigger').click()
   check(document.getElementById('profile-delete').hidden, 'Removable home')
   click('profile-change')
   check(document.getElementById('city-dialog').open, 'New home still has a remove action')
   click('city-close'); click('profile-cancel')
  }""")
  # The calculator must use shared tabs and real SVGs on its first open.
  click('duration-open')
  tabs=p.locator('.duration-tabs')
  expect(tabs).to_have_class('astro-tabs duration-tabs')
  expect(tabs.locator('button[aria-pressed=true]')).to_have_count(1)
  expect(p.locator('.duration-city-trigger svg').first).to_be_visible()
  category=p.locator('.duration-category-trigger').first
  expect(category.locator('svg')).to_have_count(2)
  category.click()
  options=p.locator('.duration-category-options button')
  expect(options).to_have_count(7)
  expect(options.locator('svg')).to_have_count(7)
  assert options.evaluate_all("""buttons=>buttons.every(b=>{
    const s=b.querySelector('svg'),r=s.getBoundingClientRect(),a=b.getBoundingClientRect();
    return s.getAttribute('stroke-width')==='1.9' && Math.abs(r.width-17)<1
      && Math.abs(r.height-17)<1 && Math.abs((a.top+a.bottom-r.top-r.bottom)/2)<1;
  })""")
  p.locator('.duration-panel > button').click()
  p.keyboard.press('Escape')
  expect(p.locator('#duration-dialog')).to_be_hidden()
  click('daylight-toggle')
  p.wait_for_selector('#daylight .day-pins button[data-city=london]',state='attached')
  assert p.locator('#daylight select').input_value()=='london'
  zoom=p.locator('.map-tools button')
  expect(zoom.locator('svg')).to_have_count(3)
  expect(zoom.nth(1)).to_be_disabled()
  zoom.nth(0).evaluate('b=>b.click()')
  expect(zoom.nth(2)).to_have_attribute('title',re.compile(r'2×$'))
  expect(zoom.nth(1)).to_be_enabled()
  zoom.nth(1).evaluate('b=>b.click()')
  expect(zoom.nth(2)).to_have_attribute('title',re.compile(r'1×$'))
  zoom.nth(0).evaluate('b=>b.click()')
  zoom.nth(2).evaluate('b=>b.click()')
  expect(zoom.nth(2)).to_have_attribute('title',re.compile(r'1×$'))
  expect(zoom.nth(1)).to_be_disabled()
  assert p.locator('.map-tools').evaluate("""e=>[...e.querySelectorAll('button')].every(b=>{
    const r=b.getBoundingClientRect(),s=b.querySelector('svg').getBoundingClientRect();
    return b.textContent.trim()==='' && Math.abs(r.width-r.height)<1
      && s.left>=r.left && s.right<=r.right && s.top>=r.top && s.bottom<=r.bottom
      && Math.abs((s.left+s.right-r.left-r.right)/2)<1
      && Math.abs((s.top+s.bottom-r.top-r.bottom)/2)<1;
  })""")
  click('daylight-toggle')
  assert not p.locator('#daylight canvas').count()
  assert not errors,errors
  print(b.version,'passed')
  b.close()
