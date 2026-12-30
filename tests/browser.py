"""Optional WebGL smoke test. Use CHROMIUM_PATH to select an installed Chromium."""
import os
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-zygote','--single-process'])
    page = browser.new_page(viewport={'width':840,'height':510}, reduced_motion='reduce')
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
    # Control the frame clock so a slow software rasterizer does not change input timing.
    page.add_init_script("""{
        let now=0, jobs=[];
        const raf=window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame=cb=>{
          if(cb.name!=='loop')return raf(cb);
          jobs.push(cb);return 0
        };
        performance.now=()=>now;
        window.tick=(ms)=>{now+=ms; for(const job of jobs.splice(0))job(now)}
    }""")
    page.goto(URL)
    assert page.locator('#enter').is_enabled()
    page.locator('#guide').click()
    assert page.locator('#manual').is_visible()
    page.locator('#resume').click()
    page.locator('#enter').click()
    page.evaluate('tick(100)')
    page.mouse.move(420,315)
    page.mouse.down()
    page.evaluate('tick(1000)')
    page.mouse.up()
    page.evaluate('tick(150)')
    assert page.evaluate("document.querySelector('canvas').getContext('webgl2').getError()")==0
    page.keyboard.press('Escape')
    assert page.locator('#modal').is_visible()
    state=page.evaluate("JSON.parse(localStorage.getItem('lv.field.1'))")
    assert state['casts']==1 and state['field']['waves'][0][:3]==[0,4,1]
    page.reload()
    assert page.locator('#enter span').inner_text()=='Continue'
    assert not errors,errors
    print('WebGL, input, pause and reload passed at',URL)
    browser.close()
