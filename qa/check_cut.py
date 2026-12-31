#!/usr/bin/env python3
"""Actual local CUT portfolio chapter QA. No public requests or fake editor."""
import argparse, hashlib, json, pathlib, time
from playwright.sync_api import sync_playwright, expect
from check_site import serve

ROOT=pathlib.Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser()
p.add_argument('--browser',required=True);p.add_argument('--axe',required=True);p.add_argument('--output',required=True)
a=p.parse_args();out=pathlib.Path(a.output);out.mkdir(parents=True,exist_ok=True)
results={}
AXE_SHA='880970c081707360e64f34cea25ff91892f5bc95675b0776925b9709dd8a68bb'
assert hashlib.sha256(pathlib.Path(a.axe).read_bytes()).hexdigest()==AXE_SHA
expected_hashes={
 'common-ground.mp4':'02b1e66fd941f097c794efba5b40aad19b4d73deec08f55e811ecd4a3ac43858',
 'editor-desktop.png':'bd593b00820562dfda0798e4894411d208add91d1b2965cfeba39db9811cba7d',
 'editor-orbit.png':'d908c90080550e3741a57fcd763dacea68681a0e4d1a05d0cd912b3c51814e57',
 'editor-phone.png':'8deb749bdf352ddd2b9b10662368b375aed21294bb71cfc66c17f5ebebee81dc',
 'common-ground.vtt':'6eb229873f23da1c3bb5c1b3ee2148edd3d1b7996985bf23c4c5f41f9ca0e4a9'}
for file,sha in expected_hashes.items():assert hashlib.sha256((ROOT/'assets/cut'/file).read_bytes()).hexdigest()==sha
def persist():
    (out/'cut-checks.json').write_text(json.dumps({'assetHashes':expected_hashes,'axeVersion':'4.10.3','runs':results},indent=2))
def jump(page,sel):
    page.locator(sel).scroll_into_view_if_needed()
    page.evaluate("""sel=>{const e=document.querySelector(sel);window.scrollTo({top:Math.max(0,scrollY+e.getBoundingClientRect().top-document.querySelector('.site-header').offsetHeight-12),behavior:'instant'})}""",sel)
    page.wait_for_timeout(350)
def shot(page,name,sel=None):
    if sel:jump(page,sel)
    page.screenshot(path=out/(name+'.png'))
def assert_width(page):
    report=page.evaluate("""()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('#cut a,#cut h2,#cut h3,#cut p,#cut figure,#cut video,.chapter-nav a,.wordmark')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.left<-.5||r.right>innerWidth+.5)}).map(e=>e.className||e.tagName)})""")
    assert report['width']==report['scrollWidth'] and not report['overflow'],report
    return report
with serve(ROOT,a.axe) as url,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=a.browser,headless=True,args=['--disable-dev-shm-usage','--no-sandbox','--disable-background-networking'])
    try:
        for name,w,h,js,reduced in [('desktop',1440,900,True,False),('phone',393,852,True,False),('narrow',320,640,True,False),('reflow',720,450,True,False),('reduced',393,852,True,True),('nojs',393,852,False,True)]:
            result={'viewport':[w,h],'checks':{},'errors':[],'requests':[],'outbound':[]};results[name]=result
            c=browser.new_context(viewport={'width':w,'height':h},is_mobile=w<480,has_touch=w<480,java_script_enabled=js,reduced_motion='reduce' if reduced else 'no-preference',service_workers='block')
            page=c.new_page();page.set_default_timeout(15000)
            c.route('**/*',lambda route:route.continue_() if route.request.url.startswith(url) or route.request.url.startswith(('data:','blob:')) else (result['outbound'].append(route.request.url),route.abort()))
            page.on('request',lambda r:result['requests'].append(r.url.replace(url,'')))
            page.on('pageerror',lambda e:result['errors'].append(str(e)))
            page.on('response',lambda r:result['errors'].append('HTTP '+str(r.status)+' '+r.url.replace(url,'')) if r.status>=400 else None)
            try:
                page.goto(url,wait_until='networkidle');page.evaluate('document.fonts.ready')
                assert page.locator('#orbit').count()==page.locator('#nexus').count()==page.locator('#offlinebridge').count()==page.locator('#cut').count()==1
                assert page.locator('#cut a[aria-label="View repository: CUT"]').get_attribute('href')=='https://github.com/geminert6-art/CUT'
                assert page.locator('#cut video').count()==1 and page.locator('#cut iframe').count()==0
                assert not any('common-ground.mp4' in x for x in result['requests']),'film must not preload on home'
                result['checks']['no_initial_media_request']=True
                # Standard chapter anchor, not a synthetic page.
                page.locator('.chapter-nav a[href="#cut"]').click();expect(page.locator('#cut-title')).to_be_visible()
                if js:
                    expect(page.locator('.chapter-nav a[href="#cut"]')).to_have_attribute('aria-current','location',timeout=15000)
                    assert page.locator('html').get_attribute('data-current-chapter')=='cut'
                jump(page,'#cut');result['checks']['chapter_link_active']=True
                result['layout']=assert_width(page);shot(page,name+'-cut-intro')
                jump(page,'.cut-capture');pic=page.locator('.cut-capture img');expect(pic).to_be_visible();assert pic.evaluate('e=>e.complete&&e.naturalWidth>0')
                expected='editor-phone.png' if w<=700 else 'editor-desktop.png';assert pic.evaluate('e=>e.currentSrc.endsWith("'+expected+'")')
                shot(page,name+'-editor-plate');result['checks']['authentic_responsive_plate']=expected
                jump(page,'.cut-film');video=page.locator('#cut-film');expect(video).to_be_visible()
                assert video.get_attribute('preload')=='none' and video.get_attribute('autoplay') is None
                shot(page,name+'-film-poster');result['checks']['no_autoplay']=video.evaluate('v=>v.paused&&v.currentTime===0')
                if js and name in ('desktop','phone'):
                    # Genuine native media playback, not a mocked video.
                    video.focus();page.keyboard.press('Space')
                    deadline=time.monotonic()+14
                    while time.monotonic()<deadline and not video.evaluate('v=>v.currentTime>.2&&!v.paused'):page.wait_for_timeout(100)
                    assert video.evaluate('v=>v.currentTime>.2&&!v.paused&&v.videoWidth===1280&&v.videoHeight===720'),video.evaluate('v=>({ready:v.readyState,paused:v.paused,err:v.error?.message,time:v.currentTime})')
                    # Play through the genuine first edit into its caption.
                    # A static localhost server may not support native range
                    # seeking, so observe real decoder progression instead.
                    deadline=time.monotonic()+12
                    while time.monotonic()<deadline and not video.evaluate('v=>v.currentTime>=3.6&&v.currentTime<4.6'):page.wait_for_timeout(120)
                    assert video.evaluate('v=>v.currentTime>=3.6&&v.currentTime<4.6')
                    page.keyboard.press('Space');page.wait_for_timeout(150)
                    assert video.evaluate('v=>v.paused&&Math.abs(v.duration-11)<.01&&v.currentTime>=3.333&&v.currentTime<5.333'),video.evaluate('v=>({duration:v.duration,time:v.currentTime,paused:v.paused})')
                    assert video.evaluate("""v=>{const t=v.textTracks[0];return t&&t.mode==='showing'&&Array.from(t.activeCues||[]).some(c=>Math.abs(c.startTime-3.333)<.002&&Math.abs(c.endTime-5.333)<.002&&c.text==='From the vast to the familiar.')}""")
                    pixels=video.evaluate("""v=>{const c=document.createElement('canvas');c.width=16;c.height=16;const g=c.getContext('2d');g.drawImage(v,0,0,16,16);return Math.max(...[...g.getImageData(0,0,16,16).data].filter((_,i)=>i%4!==3))}""")
                    assert pixels>100;shot(page,name+'-actual-film-caption');result['checks']['actual_native_playback_and_caption']=True
                if js:
                    page.add_script_tag(url=url+'__local_portfolio_qa__/axe.min.js')
                    audit=page.evaluate("""async()=>await axe.run('#cut',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})""")
                    result['axe']={'passes':len(audit['passes']),'violations':[{'id':v['id'],'nodes':[{'target':n['target'],'failure':n['failureSummary']} for n in v['nodes']]} for v in audit['violations']],'incomplete':[v['id'] for v in audit['incomplete']]}
                    assert not audit['violations'],result['axe']['violations']
                # All project links, route preserved and no external requests.
                jump(page,'.cut-workflow');shot(page,name+'-suite')
                page.locator('.cut-flow-rail a[href="#nexus"]').click()
                if js:expect(page.locator('.chapter-nav a[href="#nexus"]')).to_have_attribute('aria-current','location',timeout=15000)
                jump(page,'#nexus-demo');jump(page,'#bridge-demo')
                if js:
                    expect(page.locator('.nx-demo')).to_have_count(1,timeout=10000);expect(page.locator('.ob-demo')).to_have_count(1,timeout=10000)
                else:assert page.locator('#nexus-demo img').count()==1 and page.locator('#bridge-demo img').count()==1
                result['checks']['previous_projects_preserved']=True
                assert not result['errors'] and not result['outbound'],(result['errors'],result['outbound'])
                result['checks']['local_only_clean']=True
                print(name,'PASS',result['checks'],'axe',result.get('axe',{}),flush=True)
            except Exception as e:
                result['failure']=str(e);page.screenshot(path=out/(name+'-failure.png'));persist();raise
            finally:c.close();persist()
    finally:browser.close()
print('All six real local CUT chapter contexts passed.')
