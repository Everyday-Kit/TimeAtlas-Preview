"""Cold/warm local module activation and frame samples on an offline page."""

import bench as h
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = h.launch(pw, False)
    c = h.context(b, False, 6)
    p = h.page(c)
    h.load(p, h.url)
    h.ready(p)
    p.close()
    c.set_offline(True)
    p = h.page(c)
    h.load(p, h.url)
    h.poll(p, 'document.querySelector("[data-solar]")')
    cd = c.new_cdp_session(p)

    def heap():
        cd.send("HeapProfiler.collectGarbage")
        return cd.send("Runtime.getHeapUsage")["usedSize"]

    def action(selector, target):
        return p.evaluate(
            """async ([selector,target])=>{
    const t=performance.now();
    document.querySelector(selector).click();
    if(!document.querySelector(target))await new Promise(resolve=>{
       const o=new MutationObserver(()=>{if(document.querySelector(target)){o.disconnect();resolve()}});
       o.observe(document,{subtree:true,childList:true,attributes:true})
    });
    return +(performance.now()-t).toFixed(1);
  }""",
            [selector, target],
        )

    def close(selector):
        p.eval_on_selector(selector, "b=>b.click()")
        p.wait_for_timeout(90)

    def frames(selector):
        return p.evaluate(
            """async sel=>{
  const el=document.querySelector(sel),times=[];
  const r=el.getBoundingClientRect();
  let x=r.left+r.width/2;
  const move=kind=>el.dispatchEvent(new PointerEvent(kind,{pointerId:8,button:0,isPrimary:true,clientX:x,clientY:r.top+r.height*.55}));
  const old=el.setPointerCapture;
  el.setPointerCapture=()=>{};
  move('pointerdown');
  for(let i=0;i<32;i++){
   x+=i<16?3:-3;move('pointermove');
   times.push(await new Promise(requestAnimationFrame))
  }
  move('pointerup');el.setPointerCapture=old;
  const dt=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
  return [dt[15],dt[29]].map(x=>+x.toFixed(1))
 }""",
            selector,
        )

    print("heap before", heap())
    for i in range(5):
        print(
            "sky",
            i,
            action(".atlas-sky-details", "#tab-path"),
            action("#tab-path", ".polar"),
        )
        if not i:
            print("path drag frames", frames(".polar"))
        print("year ms", action("#tab-annual", "[data-complete=true]"))
        if not i:
            print("annual drag frames", frames(".annual"))
        close("#sky-dialog [data-dialog-close]")
        print(
            "map",
            action("#daylight-toggle", ".day-world"),
            action(".map-zones", ".region-picker option"),
        )
        if not i:
            # Include redraw and a second frame after each zoom change.
            print("zoom 2/4/8/4/2 ms", p.evaluate("""async () => {
                const buttons=document.querySelectorAll(".map-tools button");
                const results=[];
                for (const i of [0,0,0,1,1]) {
                    const start=performance.now();
                    buttons[i].click();
                    await new Promise(requestAnimationFrame);
                    await new Promise(requestAnimationFrame);
                    results.push(+(performance.now()-start).toFixed(1));
                }
                return results;
            }"""))
            print("map pan frames", frames("#daylight canvas"))
        close(".day-close")
        print("heap", heap(), flush=True)
    b.close()
