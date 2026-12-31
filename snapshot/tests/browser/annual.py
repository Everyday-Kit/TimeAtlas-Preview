import bench as h
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    for mobile in [False, True]:
        b = h.launch(pw, mobile)
        c = h.context(b, mobile, 6)
        c.add_init_script("if(!localStorage.length)localStorage.setItem('dwk-time-atlas-v1',JSON.stringify({home:'london',others:['guangzhou']}))")
        p = h.page(c)
        h.load(p, h.url)
        h.ready(p)
        assert not p.workers
        p.close()
        if mobile:
            h.fail = "TimeAtlas"
        else:
            c.set_offline(True)
        p = h.page(c)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        workers = []
        p.on("worker", lambda w: workers.append(w.url))
        h.load(p, h.url)

        def click(sel):
            p.locator(sel).first.evaluate("b=>b.click()")

        h.poll(p, 'document.querySelector("[data-solar]")')
        click(".atlas-sky-details")
        p.locator("#tab-annual").wait_for()

        def done():
            p.locator("#astro-panel [data-complete=true]").wait_for(
                state="attached", timeout=35000
            )

        def start():
            p.evaluate("window.start=performance.now()")

        def end():
            return round(p.evaluate("performance.now()-window.start"))

        assert p.evaluate("document.querySelector('#tab-altitude').parentElement.nextElementSibling.id==='sky-date'")
        start()
        click("#tab-annual")
        done()
        print(b.version, "cold year", end(), workers)
        assert workers and all("?v=" in w for w in workers)
        year = p.locator("#annual-year")
        original = year.input_value()
        assert p.evaluate("""()=>{
          const row=document.querySelector('.annual-options').getBoundingClientRect();
          const year=document.querySelector('#annual-year').getBoundingClientRect();
          const label=document.querySelector('.annual-toggles').getBoundingClientRect();
          return year.width<=105 && Math.abs(year.left-row.left)<1 &&
            Math.abs(label.right-row.right)<1 && label.left>=year.right &&
            Math.abs((year.top+year.bottom-label.top-label.bottom)/2)<1 &&
            [...document.querySelectorAll('.annual-actions button:not([hidden])')].every(b=>Math.abs(b.getBoundingClientRect().height-34)<1);
        }""")
        assert p.locator("#annual-show-seasons").is_checked()
        assert not p.locator("#annual-show-twilight").is_checked()
        assert p.evaluate("""()=>document.querySelector('.annual-toggles input')?.id==='annual-show-seasons'""")
        assert p.locator(".annual-key-items > span:not([hidden])").count() == 3
        assert p.locator(".annual-seasons > span").count()==4
        assert p.locator(".annual-key-seasons > span").count()==4
        assert p.evaluate("""()=>{
          const first=document.querySelector('.annual-key-items').getBoundingClientRect();
          const second=document.querySelector('.annual-key-seasons').getBoundingClientRect();
          const yearStyle=getComputedStyle(document.querySelector('#annual-year'));
          const entries=[...document.querySelectorAll('.annual-key-seasons > span')];
          const dates=[...document.querySelectorAll('.annual-seasons > span')];
          const dots=[...document.querySelectorAll('.annual circle[data-season]')];
          const colors=entries.map(e=>getComputedStyle(e).color);
          return second.top>=first.bottom && ['start','left'].includes(yearStyle.textAlign) &&
            ['start','left','auto'].includes(yearStyle.textAlignLast) && new Set(colors).size===4 &&
            entries.every((e,i)=>getComputedStyle(e.querySelector('svg')).color===colors[i] &&
              getComputedStyle(dates[i]).color===colors[i] &&
              getComputedStyle(e.querySelector('circle')).fill===colors[i] &&
              getComputedStyle(e.querySelector('path')).stroke===colors[i] &&
              getComputedStyle(dots[i]).fill===colors[i]);
        }""")
        assert p.locator(".annual-key-items svg path[d='M6 1V11M14 1V11']").count()==1
        assert p.locator(".annual-status").evaluate("e=>getComputedStyle(e).position==='absolute'")
        assert p.evaluate("""()=>{
          const chart=document.querySelector('.annual-plot');
          const before=chart.getBoundingClientRect();
          const year=document.querySelector('#annual-year');
          year.value='2025';year.dispatchEvent(new Event('change'));
          const after=chart.getBoundingClientRect();
          return Math.abs(before.top-after.top)<1 && Math.abs(before.height-after.height)<1;
        }""")
        start()
        year.select_option("2024")
        print("cancel and switch", end())
        done()
        chart = p.locator(".annual")
        expect(chart).to_have_attribute("aria-valuemax", "366")
        chart.press("Home")
        chart.press("ArrowRight")
        assert "2024-01-02" in p.inner_text(".astro-values")
        # London has two offset-change markers; snapping is release-only.
        assert chart.evaluate("""chart=>{
          const lines=[...chart.querySelectorAll('path[stroke="#c64648"]')];
          if(lines.length!==2)return false;
          const x=Number(lines[0].getAttribute('d').match(/^M([\\d.]+)/)[1]);
          const m=chart.getScreenCTM();
          const expected=Math.round((x-27)*366/366-.5)+1;
          const point=new DOMPoint(x,100).matrixTransform(m);
          const send=(type,dx)=>chart.dispatchEvent(new PointerEvent(type,{
            pointerId:77,isPrimary:true,button:0,clientX:point.x+dx,clientY:point.y
          }));
          send('pointerdown',5);
          const free=Number(chart.getAttribute('aria-valuenow'));
          send('pointerup',5);
          const snapped=Number(chart.getAttribute('aria-valuenow'));
          send('pointerdown',20);send('pointerup',20);
          return free!==expected && snapped===expected && Number(chart.getAttribute('aria-valuenow'))!==expected;
        }""")
        assert chart.evaluate("""chart=>{
          const dots=[...chart.querySelectorAll('circle[data-season]')];
          if(dots.length!==4 || new Set(dots.map(c=>c.getAttribute('fill'))).size!==4)return false;
          const m=chart.getScreenCTM();
          const selected=()=>Number(chart.getAttribute('aria-valuenow'));
          const index=x=>Math.round((x-27)*Number(chart.getAttribute('aria-valuemax'))/366-.5)+1;
          const coord=x=>new DOMPoint(x,100).matrixTransform(m);
          const send=(type,pt)=>chart.dispatchEvent(new PointerEvent(type,{
            pointerId:88,isPrimary:true,button:0,clientX:pt.x,clientY:pt.y
          }));
          const summerX=Number(dots[1].getAttribute('cx'));
          const summer=coord(summerX);
          const near={x:summer.x+5,y:summer.y};
          send('pointerdown',near);
          const free=selected();
          send('pointerup',near);
          if(free===index(summerX) || selected()!==index(summerX))return false;
          const red=chart.querySelector('path[stroke="#c64648"]');
          const redX=Number(red.getAttribute('d').split(' ')[0].slice(1));
          const springX=Number(dots[0].getAttribute('cx'));
          const spring=coord(springX), offset=coord(redX);
          // If their hit regions overlap at this viewport, release closer
          // to spring but within 12px of red: the offset change must win.
          const gap=Math.abs(offset.x-spring.x);
          if(gap<22){
            const toward={x:spring.x+(offset.x-spring.x)*.45,y:spring.y};
            send('pointerdown',toward);send('pointerup',toward);
            if(selected()!==index(redX))return false;
          }
          return true;
        }""")
        # Hidden seasonal markers must not attract pointer releases.
        summer_x = chart.locator('circle[data-season="1"]').get_attribute("cx")
        p.locator("#annual-show-seasons").uncheck()
        expect(p.locator(".annual-key-seasons")).to_be_hidden()
        expect(p.locator(".annual-seasons")).to_be_hidden()
        expect(chart.locator("circle[data-season]")).to_have_count(0)
        assert chart.evaluate("""(chart,x)=>{
          const m=chart.getScreenCTM();
          const point=new DOMPoint(Number(x),100).matrixTransform(m);
          const selected=()=>Number(chart.getAttribute('aria-valuenow'));
          const send=type=>chart.dispatchEvent(new PointerEvent(type,{
            pointerId:99,isPrimary:true,button:0,clientX:point.x+5,clientY:point.y
          }));
          send('pointerdown');
          const free=selected();
          send('pointerup');
          return selected()===free && chart.querySelectorAll('path[stroke="#c64648"]').length===2;
        }""", summer_x)
        p.locator("#annual-show-seasons").check()
        expect(p.locator(".annual-key-seasons")).to_be_visible()
        expect(chart.locator("circle[data-season]")).to_have_count(4)
        count = len(workers)
        start()
        year.select_option(original)
        done()
        print("cache", end())
        assert len(workers) == count
        p.locator("#compare-city").select_option("sydney")
        done()
        assert p.locator(".annual-legend button").count() == 1
        p.locator("#compare-city").select_option("new-york")
        done()
        assert p.locator(".annual-legend button").count() == 2
        assert p.locator(".annual-legend").evaluate("""e=>{
          const rows=[...e.children].map(x=>x.getBoundingClientRect());
          return rows.length===3 && rows.every((r,i)=>!i || r.top>=rows[i-1].bottom);
        }""")
        click(".annual-legend button")
        click(".annual-legend button")
        p.locator("#sky-dialog .atlas-dialog-body").evaluate("e=>e.scrollTop=e.scrollHeight")
        click("#astro-panel .astro-controls:last-child button")
        p.locator("#sky-altitude-chart").wait_for()
        assert p.locator("#sky-dialog .atlas-dialog-body").evaluate("e=>e.scrollTop===0")
        click("#tab-annual")
        year.select_option("1990")
        click("#sky-dialog [data-dialog-close]")
        h.poll(p, "!document.querySelector('#sky-dialog').open")
        p.wait_for_timeout(400)
        assert not p.workers and not errors, (p.workers, errors)
        print("offline annual, cancellation, leap day, comparisons, cache passed")
        h.fail = ""
        b.close()
