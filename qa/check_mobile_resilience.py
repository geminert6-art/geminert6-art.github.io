#!/usr/bin/env python3
"""Cold-load and fallback acceptance on actual localhost-served candidate.
Uses synthetic fault conditions, not claims about a particular physical device.
"""
import argparse, hashlib, json, pathlib, time
from playwright.sync_api import sync_playwright, expect
from check_site import serve
ROOT=pathlib.Path(__file__).resolve().parents[1]
ap=argparse.ArgumentParser()
ap.add_argument('--browser',required=True);ap.add_argument('--output',required=True)
a=ap.parse_args();out=pathlib.Path(a.output);out.mkdir(parents=True,exist_ok=True)
result={}
def jump(page,sel):
    page.evaluate("""s=>{const e=document.querySelector(s);scrollTo({top:Math.max(0,scrollY+e.getBoundingClientRect().top-document.querySelector('.site-header').offsetHeight-8),behavior:'instant'})}""",sel);page.wait_for_timeout(350)
def persist():
    (out/'mobile-resilience.json').write_text(json.dumps({'indexSHA256':hashlib.sha256((ROOT/'index.html').read_bytes()).hexdigest(),'runs':result},indent=2))
def visible_text(page,selector):
    e=page.locator(selector);expect(e).to_be_visible()
    assert e.evaluate("""e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.visibility==='visible'&&Number(s.opacity)>.95&&r.width>0&&r.height>0&&e.innerText.trim().length>0}""")
def static_plate(page,sel,canvas):
    img=page.locator(sel+' .scene-still img');expect(img).to_be_visible()
    expect(img).to_have_js_property('complete',True,timeout=12000)
    assert img.evaluate('e=>e.naturalWidth>0'),sel
    assert page.locator(canvas).evaluate("e=>getComputedStyle(e).visibility==='hidden'||getComputedStyle(e).display==='none'"),canvas
def screenshot(page,name):
    page.screenshot(path=out/(name+'.png'))
with serve(ROOT) as url,sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking'])
    try:
        cases=['ordinary','blocked-css','blocked-js','nojs','no-canvas','old-webview','context-loss','lite','save-data']
        for case in cases:
            r={'checks':{},'requests':[],'errors':[]};result[case]=r
            desktop=case=='context-loss'
            c=b.new_context(viewport={'width':1440 if desktop else 393,'height':900 if desktop else 852},device_scale_factor=1 if desktop else 2.75,is_mobile=not desktop,has_touch=not desktop,color_scheme='dark',java_script_enabled=case!='nojs',service_workers='block')
            if case=='no-canvas':c.add_init_script("HTMLCanvasElement.prototype.getContext=function(){return null}")
            if case=='old-webview':c.add_init_script("delete window.Path2D;Object.defineProperty(window,'OffscreenCanvas',{value:undefined});Object.defineProperty(window,'Worker',{value:undefined});")
            if case=='save-data':c.add_init_script("Object.defineProperty(navigator,'connection',{get:()=>({saveData:true})})")
            p=c.new_page();p.set_default_timeout(12000)
            p.on('request',lambda x:r['requests'].append(x.url.replace(url,'')))
            p.on('pageerror',lambda e:r['errors'].append(str(e)))
            def route(req):
                u=req.request.url
                if not u.startswith(url) and not u.startswith(('data:','blob:')):req.abort();return
                if case=='blocked-css' and '/css/' in u:req.abort();return
                if case=='blocked-js' and '/js/' in u:req.abort();return
                req.continue_()
            c.route('**/*',route)
            try:
                p.goto(url+('?lite=1' if case=='lite' else ''),wait_until='domcontentloaded')
                visible_text(p,'#hero-title')
                assert p.locator('style#portfolio-inline-css').count()==1 and p.locator('link[rel=stylesheet]').count()==0
                assert not any(x.startswith('css/') for x in r['requests'])
                # Hero is readable before a correct optional renderer.
                r['checks']['styled_first_paint_without_external_css']=True
                p.wait_for_timeout(1200);screenshot(p,case+'-orbit')
                fails=case!='context-loss'
                if case=='context-loss':
                    expect(p.locator('#space-canvas')).to_have_attribute('data-space-ready','true')
                    p.locator('#space-canvas').evaluate("e=>e.dispatchEvent(new Event('contextlost'))")
                    static_plate(p,'#orbit','#space-canvas');r['checks']['simulated_actual_context_loss_fallback']=True
                    screenshot(p,case+'-lost-canvas')
                elif fails:
                    static_plate(p,'#orbit','#space-canvas');r['checks']['static_orbit_fallback']=True
                    assert not any(x.split('?')[0] in ('js/space-scene.js','js/descent-scene.js','js/woodland-scene.js') for x in r['requests']),r['requests']
                else:expect(p.locator('#space-canvas')).to_have_attribute('data-space-ready','true')
                jump(p,'#nexus');visible_text(p,'#nexus-title');jump(p,'#nexus-demo')
                if case in ('blocked-js','nojs'):
                    expect(p.locator('#nexus-demo .demo-fallback img')).to_be_visible()
                else:
                    if case=='no-canvas':
                        # The decorative graph may fail closed to its real
                        # screenshot; ordinary static content still usable.
                        assert p.locator('.nx-demo').count()==1 or p.locator('#nexus-demo .demo-fallback img').count()==1
                    else:expect(p.locator('.nx-demo')).to_have_count(1)
                jump(p,'#descent');visible_text(p,'#descent-title')
                if fails:static_plate(p,'#descent','#descent-canvas')
                else:expect(p.locator('#descent-canvas')).to_have_attribute('data-descent-ready','true')
                screenshot(p,case+'-descent')
                jump(p,'#offlinebridge');visible_text(p,'#bridge-title')
                if fails:static_plate(p,'#offlinebridge','#woodland-canvas')
                else:expect(p.locator('#woodland-canvas')).to_have_attribute('data-woodland-ready','true')
                screenshot(p,case+'-woodland')
                jump(p,'#bridge-demo')
                if case in ('blocked-js','nojs'):expect(p.locator('#bridge-demo .demo-fallback img')).to_be_visible()
                else:expect(p.locator('.ob-demo')).to_have_count(1)
                jump(p,'#cut');visible_text(p,'#cut-title');jump(p,'.cut-capture');expect(p.locator('.cut-capture img')).to_be_visible()
                assert p.locator('.cut-capture img').evaluate('e=>e.naturalWidth>0')
                screenshot(p,case+'-cut')
                assert p.locator('#cut a[aria-label="View repository: CUT"]').get_attribute('href')=='https://github.com/geminert6-art/CUT'
                assert p.evaluate('document.documentElement.scrollWidth===document.documentElement.clientWidth')
                assert p.locator('#cut video').get_attribute('preload')=='none'
                assert not any('common-ground.mp4' in x for x in r['requests'])
                r['checks']['all_chapters_visible']=True;r['checks']['cut_preserved']=True;r['checks']['no_autoplay_preload']=True
                assert not r['errors'],r['errors']
                r['checks']['no_uncaught_runtime_errors']=True
                print(case,'PASS',r['checks'],flush=True)
            except Exception as e:r['failure']=str(e);screenshot(p,case+'-failure');persist();raise
            finally:c.close();persist()
    finally:b.close()
print('PASS all explicit fallback conditions; physical Android not certified.')
