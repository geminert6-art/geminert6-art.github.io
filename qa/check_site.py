#!/usr/bin/env python3
"""Read-only browser acceptance tests for the static portfolio (Python 3 + Playwright).

Run: python qa/check_site.py [--browser /path/to/chromium] [--axe /path/to/axe.min.js]
Flags --output, --sizes (e.g. desktop,phone), --no-screens, --no-axe are optional.
Only the site's own ephemeral loopback origin is allowed. No public requests,
credentials, sample uploads or actual user files. Screens and JSON are local QA
artifacts, not served production files. No exports or private selectors required.
"""
import argparse
from contextlib import contextmanager
import functools
import http.server
import json
import os
from pathlib import Path
import re
import shutil
import threading
import time
from datetime import datetime, timezone
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CUTS = {"desktop": (1440,900), "tablet": (1024,768), "phone": (393,852),
        "narrow": (320,640), "reduced": (393,852), "nojs": (393,852)}
SCREENS = {"hero":"#orbit", "nexus":"#nexus", "nexus-demo":"#nexus-demo",
           "descent":"#descent", "woodland":"#offlinebridge",
           "bridge-demo":"#bridge-demo", "cut":"#cut", "footer":"#footer"}


def args():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root', type=Path, default=ROOT)
    p.add_argument('--output', type=Path, default=ROOT/'qa/results/current')
    p.add_argument('--browser', default=os.environ.get('CHROMIUM_PATH'))
    p.add_argument('--axe', default=os.environ.get('AXE_PATH'))
    p.add_argument('--sizes', default=','.join(CUTS))
    p.add_argument('--no-screens', action='store_true')
    p.add_argument('--no-axe', action='store_true')
    p.add_argument('--visual-only', action='store_true',help='Fast frozen typography, geometry and no-JS art pass.')
    return p.parse_args()


def find_browser(chosen):
    if chosen: return chosen
    return shutil.which('chromium') or shutil.which('chromium-browser') or None


@contextmanager
def serve(root,axe=None):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*_): pass
        def do_GET(self):
            # A private same-origin QA fixture, not part of the deployed site.
            # Deliberately do not turn off, rewrite or relax the site's CSP.
            if self.path=='/__local_portfolio_qa__/axe.min.js' and axe:
                raw=Path(axe).read_bytes(); self.send_response(200)
                self.send_header('Content-Type','text/javascript; charset=utf-8')
                self.send_header('Cache-Control','no-store')
                self.send_header('Content-Length',str(len(raw)))
                self.end_headers();self.wfile.write(raw);return
            return super().do_GET()
    class Server(http.server.ThreadingHTTPServer):
        daemon_threads=True
    with Server(('127.0.0.1',0),functools.partial(Handler,directory=str(root))) as server:
        t=threading.Thread(target=server.serve_forever,daemon=True); t.start()
        try: yield 'http://127.0.0.1:%d/'%server.server_port
        finally: server.shutdown(); t.join(3)


INSTRUMENT = """() => {
  window.__qaPaint={'space-canvas':0,'woodland-canvas':0,'descent-canvas':0};
  const proto=window.CanvasRenderingContext2D?.prototype;
  if(proto){ const orig=proto.drawImage;
    proto.drawImage=function(...args){ const id=this.canvas?.id;
      if(Object.prototype.hasOwnProperty.call(window.__qaPaint,id)) ++window.__qaPaint[id];
      return orig.apply(this,args); };
  }
  window.__qaLong=[]; window.__qaLayoutShift=0; window.__qaCsp=[];
  document.addEventListener('securitypolicyviolation',e=>window.__qaCsp.push({directive:e.effectiveDirective,blocked:e.blockedURI,source:e.sourceFile?.split('/').pop()||''}));
  try{new PerformanceObserver(x=>x.getEntries().forEach(t=>window.__qaLong.push([Math.round(t.startTime),Math.round(t.duration)]))).observe({type:'longtask',buffered:true})}catch{}
  try{new PerformanceObserver(x=>x.getEntries().forEach(t=>{if(!t.hadRecentInput)window.__qaLayoutShift+=t.value})).observe({type:'layout-shift',buffered:true})}catch{}
}"""
LAYOUT = """() => {const w=document.documentElement.clientWidth;
 const clips=[...document.querySelectorAll('a, button, input, select, textarea, h1, h2, h3, .hero-lede, .hero-sub, .ob-file, figcaption')].filter(e=>{
  if(e.matches('.skip-link,.nx-star')||e.closest('[hidden]')) return false;
  const r=e.getBoundingClientRect(),cs=getComputedStyle(e);
  return r.width>2 && r.height>2 && cs.visibility!=='hidden' && cs.display!=='none' && (r.left < -1 || r.right > w+1);
 }).map(e=>({element:e.tagName,at:Math.round(e.getBoundingClientRect().x),width:Math.round(e.getBoundingClientRect().width),text:(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,55)}));
 return {scrollWidth:document.documentElement.scrollWidth,viewport:w,clipped:clips};
}"""


def wait_until(test, timeout=4.0, description='condition'):
    # Poll in the *test process*, not with a string evaluated by the page.
    # This also works with real script-src 'self' and JavaScript disabled.
    end=time.monotonic()+timeout
    while True:
        if test():return
        if time.monotonic()>=end:raise AssertionError('Timed out: '+description)
        time.sleep(.045)


def run_size(browser, label, url, cfg, report):
    w,h=CUTS[label]; mobile=w<=450; js=label!='nojs'; reduced=label=='reduced'
    c=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,
        is_mobile=mobile,has_touch=mobile,java_script_enabled=js,
        reduced_motion='reduce' if reduced else 'no-preference',
        locale='en-US',service_workers='block')
    data={'viewport':[w,h], 'checks':{},'sections':{},'errors':[],'console':[],
          'external_requests':[],'http_errors':[],'shots':[]}
    report['runs'][label]=data
    def check(name,ok,detail=None):
        data['checks'][name]={'pass':bool(ok)}
        if detail is not None: data['checks'][name]['detail']=detail
        return bool(ok)
    def case(name,fn):
        try:
            detail=fn(); check(name,True,detail)
        except Exception as e: check(name,False,str(e)[:420])
    def require(x,msg):
        if not x:raise AssertionError(msg)
    def route(r):
        from_url=r.request.url
        if from_url.startswith(url) or from_url.startswith(('data:','blob:')):r.continue_()
        else:data['external_requests'].append(from_url);r.abort()
    try:
        c.route('**/*',route)
        if js:c.add_init_script('('+INSTRUMENT+')()')
        p=c.new_page();p.set_default_timeout(2300);p.set_default_navigation_timeout(12000)
        def err(e):data['errors'].append(str(e))
        p.on('pageerror',err)
        p.on('console',lambda e:data['console'].append(e.type+': '+e.text[:260]) if e.type in ('warning','error') else None)
        p.on('response',lambda r:data['http_errors'].append([r.status,urlsplit(r.url).path]) if r.status>=400 else None)
        p.goto(url,wait_until='networkidle');p.evaluate('document.fonts.ready')
        b=p.locator('.ob-demo'); n=p.locator('.nx-demo')
        if js:
            case('journey_enhanced',lambda:p.wait_for_selector('html.journey-enhanced') and 'Journey mounted')
            data['initial_mounts']={'nexus':bool(n.count()),'bridge':bool(b.count())}
        def screenshot(name):
            if not cfg.no_screens:
                f=f'{label}-{name}.png';p.screenshot(path=str(cfg.output/f),timeout=10000);data['shots'].append(f)
        def jump(sel,offset=0):
            p.evaluate('''([sel,offset])=>{const e=document.querySelector(sel);if(!e)throw Error(sel);scrollTo({top:Math.max(0,scrollY+e.getBoundingClientRect().top-offset),behavior:'instant'})}''',[sel,offset])
            p.wait_for_timeout(160)
        def paintdelta(t=390):
            a=p.evaluate('window.__qaPaint');p.wait_for_timeout(t);z=p.evaluate('window.__qaPaint')
            return {k:z[k]-v for k,v in a.items()}
        snapmode=label in ['desktop','phone']
        for key,sel in SCREENS.items():
            jump(sel,0 if key=='hero' else p.locator('.site-header').evaluate('(e)=>e.offsetHeight')+8)
            if key=='footer':p.wait_for_timeout(150)
            if js:p.wait_for_timeout(240)
            box=p.locator(sel).bounding_box()
            rec={'y':round(p.evaluate('scrollY')),'targetTop':round(box['y']),'targetHeight':round(box['height'])}
            if js:
                rec['chapter']=p.locator('html').get_attribute('data-current-chapter')
                if key=='descent':
                    cv=p.locator('#descent-canvas')
                    if cv.count():
                        static=p.locator('html').get_attribute('data-artwork-mode')=='static'
                        if not static:
                            try:cv.locator('xpath=self::*[@data-descent-ready="true"]').wait_for(timeout=3500)
                            except Exception:pass
                        state=cv.evaluate("e=>({ready:e.dataset.descentReady, renderer:e.dataset.descentRenderer, width:e.width,height:e.height,display:getComputedStyle(e).display})")
                        if static:
                            image=p.locator('#descent .scene-still img').evaluate('e=>e.naturalWidth>0')
                            check('descent_art',state.get('display')=='none' and state.get('ready') is None and image,state)
                        else:check('descent_art',state.get('ready')=='true' and state.get('width',0)>0 and state.get('height',0)>0,state)
                if key in ['hero','nexus-demo','woodland','footer'] and label in ['desktop','reduced']:
                    rec['sceneDraws']=paintdelta()
            data['sections'][key]=rec
            if snapmode or (label=='narrow' and key in ['hero','nexus-demo','woodland','bridge-demo']) or (label=='nojs' and key in ['nexus-demo','bridge-demo']):
                p.wait_for_timeout(160); screenshot(key)
        if js:check('previews_visitable',n.count()==1 and b.count()==1,'Both demos mounted once approached')
        if not js:
            for sel in ['#nexus-demo','#bridge-demo']:
                pic=p.locator(sel+' img')
                check('fallback_image_'+sel[1:],pic.count()>0 and pic.first.evaluate('(e)=>e.naturalWidth>0 && e.getBoundingClientRect().width>100'))
            check('nojs_core',p.locator('a[href*="/NEXUS"]').count()>=1 and p.locator('a[href*="/OfflineBridge"]').count()>=1 and p.locator('a[href*="/CUT"]').count()>=1 and p.locator('.nx-demo,.ob-demo').count()==0)
        else:
            if label in ['desktop','reduced']:
                rows=data['sections']
                rec={k:v['sceneDraws'] for k,v in rows.items() if 'sceneDraws' in v}
                if reduced:check('reduced_canvas_quiet',all(not any(r.values()) for r in rec.values()),rec)
                else:check('offscreen_canvas_quiet',all(rec[k]['woodland-canvas']==0 for k in ['hero','nexus-demo','footer']) and all(rec[k]['space-canvas']==0 for k in ['woodland','nexus-demo','footer']) and rec['hero']['space-canvas']>0 and rec['woodland']['woodland-canvas']>0,rec)
            if reduced:
                check('reduced_mode',p.locator('html').get_attribute('data-journey-motion')=='reduce')
                check('reduced_reveals',p.locator('[data-reveal]:not(.is-visible)').count()==0)
                check('reduced_native_scroll',p.locator('html').evaluate("e=>getComputedStyle(e).scrollBehavior")=='auto')
        # Native hash navigation: do not synthesize or rewrite the route.
        def nav():
            targets=[]
            for target in ['nexus','offlinebridge','orbit']:
                a=p.locator('.chapter-nav a[href="#'+target+'"]') if target!='orbit' else p.locator('.wordmark')
                a.click()
                p.wait_for_url('**/#'+target,wait_until='commit',timeout=5500)
                p.wait_for_timeout(140)
                last=p.evaluate('scrollY'); since=time.monotonic(); end=since+5.4
                while time.monotonic()<end:
                    p.wait_for_timeout(70); y_now=p.evaluate('scrollY')
                    if abs(y_now-last)>.2:since=time.monotonic();last=y_now
                    if time.monotonic()-since>.24:break
                y=p.locator('#'+target).evaluate('e=>Math.round(e.getBoundingClientRect().y)')
                require(-4<=y<=max(180,h/3),f'{target} landing top {y}')
                if js:require(p.locator('html').get_attribute('data-current-chapter')==target,'incorrect active chapter for '+target)
                targets.append([target,y])
            return targets
        case('native_navigation',nav)
        if label in ['desktop','phone','nojs']:
            def deep_links():
                results={}
                for anchor,chapter in [('offlinebridge','offlinebridge'),('bridge-preview','offlinebridge'),('bridge-sample','offlinebridge'),('nexus-demo','nexus')]:
                    tab=c.new_page();tab.set_default_timeout(3000)
                    try:
                        tab.goto(url+'#'+anchor,wait_until='networkidle')
                        if js:tab.wait_for_selector('html.journey-enhanced')
                        tab.wait_for_timeout(850)
                        top=tab.locator('#'+anchor).evaluate('e=>Math.round(e.getBoundingClientRect().top)')
                        cur=tab.locator('html').get_attribute('data-current-chapter')
                        require(-20<=top<=210,f'#{anchor} cold landing top={top}, chapter={cur}')
                        if js:require(cur==chapter, f'#{anchor}: active chapter {cur}')
                        results[anchor]={'y':top,'chapter':cur}
                        if anchor=='bridge-sample' and js:
                            require(tab.locator('.ob-demo').get_attribute('data-phase')=='draft','deep link began a transfer')
                            require(tab.locator('[data-ob-file=atlas-note]:checked').count()==0,'direct share unexpectedly staged a NEXUS file')
                    finally:tab.close()
                return results
            case('cold_deep_links',deep_links)
        if label in ['desktop','phone']:
            def free_scroll():
                # Hold a local font until after *real wheel input* during the
                # finite initial-fragment correction window. Its subsequent
                # geometry change must not drag the user back to the anchor.
                tab=c.new_page(); held=[]
                tab.route('**/assets/fonts/serif.woff2',lambda r:held.append(r))
                try:
                    tab.goto(url+'#offlinebridge',wait_until='domcontentloaded')
                    wait_until(lambda:abs(tab.locator('#offlinebridge').bounding_box()['y'])<180,timeout=3.5,description='cold anchor to approach')
                    start=tab.evaluate('Math.round(performance.now())')
                    start_y=tab.locator('#offlinebridge').evaluate('e=>Math.round(e.getBoundingClientRect().top)')
                    tab.mouse.move(w//2,h//2);tab.mouse.wheel(0,580)
                    tab.wait_for_timeout(260)
                    after=tab.locator('#offlinebridge').evaluate('e=>Math.round(e.getBoundingClientRect().top)')
                    for r in held:r.continue_()
                    tab.wait_for_timeout(1800)
                    final=tab.locator('#offlinebridge').evaluate('e=>Math.round(e.getBoundingClientRect().top)')
                    result={'input_ms':start,'initial_fragment_y':start_y,'after_wheel_y':after,'after_late_font_y':final,'late_fonts':len(held)}
                    data['manual_scroll']=result
                    require(len(held)>0 and start<1600,'late font/correction window not exercised: '+str(result))
                    require(after<start_y-230 and final<start_y-200,'cold fragment pulled the user back after manual scrolling: '+str(result))
                    return result
                finally:tab.close()
            case('manual_scroll_wins',free_scroll)
        if label in ['desktop','phone','nojs']:
            def missing_page():
                tab=c.new_page()
                try:
                    tab.goto(url+'404.html',wait_until='networkidle')
                    require(tab.title().startswith('Off the map'),'404 document missing')
                    require(tab.locator('meta[name=robots]').get_attribute('content')=='noindex','404 indexable')
                    require(tab.locator('h1').is_visible() and tab.locator('a[href="/"]').is_visible(),'404 heading or return missing')
                    require(tab.evaluate('document.documentElement.scrollWidth<=innerWidth'),'404 horizontal overflow')
                    if snapmode and not cfg.no_screens:
                        fn=label+'-404.png';tab.screenshot(path=str(cfg.output/fn));data['shots'].append(fn)
                    tab.get_by_role('link',name='Return to Common Ground',exact=False).click()
                    require(tab.locator('#hero-title').is_visible() and urlsplit(tab.url).path=='/','404 return failed')
                    return 'Local 404 document, noindex, heading, link and return to site work. Actual Pages status routing verified separately.'
                finally:tab.close()
            case('designed_404_and_return',missing_page)
        if label=='desktop':
            def static_publish():
                import struct
                base='https://geminert6-art.github.io/'
                require((cfg.root/'.nojekyll').is_file(),'.nojekyll absent')
                o=p.locator('meta[property="og:url"]').get_attribute('content')
                card=p.locator('meta[property="og:image"]').get_attribute('content')
                require(o==base and card.startswith(base) and p.locator('link[rel=canonical]').get_attribute('href')==base,'canonical/social host')
                require(p.locator('meta[name=referrer]').get_attribute('content')=='no-referrer','referrer policy missing')
                require("default-src 'none'" in p.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute('content'),'missing local default-deny CSP')
                require(p.get_by_role('contentinfo').count()==1 and p.locator('main footer').count()==0,'missing site-wide contentinfo')
                for product in ('NEXUS','OfflineBridge'):
                    require(p.get_by_role('link',name='View repository: '+product,exact=True).count()==1,'ambiguous repository link: '+product)
                    require(p.get_by_role('link',name='Download source: '+product+' ZIP',exact=True).count()==1,'ambiguous source link: '+product)
                require(p.get_by_role('link',name='View repository: CUT',exact=True).get_attribute('href')=='https://github.com/geminert6-art/CUT','CUT repository destination missing')
                u=urlsplit(card);image=cfg.root/u.path.lstrip('/')
                require(image.is_file(),'social image missing');raw=image.read_bytes()
                require(raw.startswith(b'\x89PNG\r\n\x1a\n'),'wrong share image format');dims=struct.unpack('>II',raw[16:24])
                require(dims[0]>=1000 and 1.7<dims[0]/dims[1]<2.05,'social image crop / size')
                others=p.locator('a[href^="http"]').evaluate_all('es=>es.map(e=>e.href)')
                require(all(urlsplit(x).hostname=='github.com' and urlsplit(x).path.startswith('/geminert6-art') for x in others),'unexpected public destination')
                return {'sharingUrl':o,'socialCardPx':dims,'GitHubLinks':len(others),'note':'Local artifact contract, not HTTP verification of public Pages, repository settings or profile.'}
            case('static_publication',static_publish)
        a11y=None
        if cfg.axe and not cfg.no_axe and label in ['desktop','phone']:
            try: 
                p.add_script_tag(url=url+'__local_portfolio_qa__/axe.min.js')
                a11y={}
                for key,target in [('hero','#orbit'),('nexus','#nexus-demo'),('bridge','#bridge-demo'),('document','body')]:
                    jump(target,72);p.wait_for_timeout(330)
                    # Include the entire target, not just visible controls, and classify
                    # axe's manual-review results separately from confirmed violations.
                    res=p.evaluate('''async sel=>{
                      let result=await axe.run(document.querySelector(sel),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
                      return {violations:result.violations.map(x=>({id:x.id,impact:x.impact,count:x.nodes.length,nodes:x.nodes.slice(0,14).map(n=>({target:n.target,failure:n.failureSummary?.slice(0,380)}))})),
                             incomplete: result.incomplete.map(x=>x.id)};
                    }''',target)
                    a11y[key]=res
                data['axe']=a11y
                check('axe_scoped',not any(x['violations'] for x in a11y.values()),{k:[v['id'] for v in z['violations']] for k,z in a11y.items()})
            except Exception as e:check('axe_scoped',False,str(e)[:300])
        # Two substantially different layouts exercise the independent demos.
        if js and label in ['desktop','phone','narrow']:
            def nexus():
                d=lambda x:n.locator('[data-nx="'+x+'"]')
                jump('#nexus-demo',72);d('reset').click()
                require('8 stars' in n.locator('.nx-tally').inner_text(),'initial stars')
                (n.locator('[data-star="ridge"]').tap if mobile else n.locator('[data-star="ridge"]').click)()
                require(n.locator('.nx-inspector h3').inner_text()=='Ridge notes','wrong pointer selection')
                d('edit').click();n.locator('textarea').fill('Fixture text: high ridge.');n.locator('textarea').press('Control+Enter')
                require('Fixture text: high ridge.' in n.locator('.nx-inspector').inner_text(),'sample edit lost')
                d('bookmark').click();n.locator('.nx-filter').select_option('bookmarked')
                require(n.locator('.nx-tally').inner_text().startswith('1 star'),'bookmark filter')
                n.locator('.nx-filter').select_option('file')
                require(n.locator('.nx-tally').inner_text().startswith('1 star') and n.locator('[data-star=contour]').is_visible(),'type filter')
                n.locator('.nx-query').fill('contours');n.locator('.nx-query').press('Enter')
                require(n.locator('.nx-inspector h3').inner_text()=='contours.csv','search + Enter')
                require(n.locator('.nx-inspector table').count()==1,'file preview')
                n.locator('.nx-query').fill('absent-xyz')
                require(n.get_by_text('No stars in view').is_visible(),'missing empty state');d('clear').first.click()
                d('in').click();wait_until(lambda:n.locator('.nx-level').text_content()!='100%',description='animated zoom in')
                d('fit').click();wait_until(lambda:n.locator('.nx-level').text_content()=='100%',description='map fit')
                d('index').click();n.locator('[data-pick="atlas"]').click()
                require(n.locator('.nx-progress-label b').inner_text()=='1 / 2','default project tasks')
                n.locator('[data-task="frame"]').check();require(n.locator('.nx-progress-label b').inner_text()=='2 / 2','task save')
                d('reset').click();require(n.locator('.nx-progress-label b').inner_text()=='1 / 2','task reset')
                n.locator('[data-star="ridge"]').focus();p.keyboard.press('ArrowRight')
                require(p.evaluate("document.activeElement.dataset.star!=='ridge' && Boolean(document.activeElement.dataset.star)"),'arrow navigation')
                return 'Map, search, types, bookmark, empty state, zoom/fit, index, note editing, tasks, reset and keyboard arrows.'
            case('nexus_workflow',nexus)
            def bridge():
                a=lambda x:b.locator('[data-ob-action="'+x+'"]')
                phase=lambda:b.get_attribute('data-phase')
                jump('#bridge-demo',72);a('reset').click()
                b.locator('label[for$="-map"]').click()
                require(a('offer').is_disabled(),'empty offer not disabled')
                b.locator('label[for$="-notes"]').click();a('offer').click()
                require(phase()=='review','missing consent screen');p.wait_for_timeout(270)
                require(phase()=='review' and b.locator('[role=progressbar]').count()==0,'moved before consent')
                a('decline').click();require('Nothing transferred' in b.inner_text(),'decline')
                a('new').click();a('offer').click();a('accept').click();p.wait_for_timeout(290);a('toggle').click()
                require(phase()=='paused','pause');v=b.locator('[role=progressbar]').get_attribute('aria-valuenow');p.wait_for_timeout(430)
                require(b.locator('[role=progressbar]').get_attribute('aria-valuenow')==v,'pause leaked progress')
                a('toggle').click();require(phase()=='moving','resume')
                p.wait_for_selector('.ob-demo[data-phase=done]',timeout=11000)
                require('Verified in this tab' in b.inner_text(),'unverified receipt')
                b.locator('summary').click();dig=b.locator('.ob-proof code').inner_text()
                require(bool(re.fullmatch('[a-f0-9]{64}',dig)),'invalid SHA-256 display')
                import hashlib
                fixture=('# Field notes\n\nA cedar needle on the desk. Fold the sample map at the river. Take the footbridge one board at a time. Leave the other bank as you found it.\n\nThis text was generated for the OfflineBridge portfolio preview. It is not a document from your device.\n')
                require(dig==hashlib.sha256(fixture.encode()).hexdigest(),'fingerprint does not match independent fixture')
                if snapmode:screenshot('bridge-receipt')
                a('new').click();a('offer').click();a('accept').click();a('cancel').click()
                require('No completed copy' in b.inner_text(),'cancel receipt');a('reset').click()
                require(phase()=='draft' and b.locator('[data-ob-file=map]').is_checked(),'full reset')
                return {'test':'Consent, decline, pause/resume, receipt with independently computed SHA-256, cancel and reset.','sample':'field-notes.md','digest':dig}
            case('bridge_workflow',bridge)
        if label in ['desktop','phone','nojs']:
            def image_docs():
                out=[]
                for selector in ['#nexus .evidence-phone','#offlinebridge .evidence-phone']:
                    a=p.locator(selector);require(a.count()==1,'missing full-size image link: '+selector)
                    with p.expect_popup(timeout=4000) as add:a.click()
                    detail=add.value
                    try:
                        detail.wait_for_load_state('load',timeout=4000)
                        d=detail.evaluate("({type:document.contentType,w:document.images[0]?.naturalWidth,h:document.images[0]?.naturalHeight,opener:!!window.opener})")
                        require(d['type'].startswith('image/') and d['w']>=320 and d['h']>=720 and not d['opener'],str(d))
                        out.append(d)
                    finally:detail.close()
                return out
            case('full_size_evidence_links',image_docs)
        if js and label in ['desktop','phone','narrow']:
            def handoff(tab):
                import hashlib
                p=tab; p.set_default_timeout(3500)
                p.goto(url,wait_until='networkidle')
                b=p.locator('.ob-demo');n=p.locator('.nx-demo')
                fixed=('# NEXUS field note\n\nRidge notes\n\nAt the ridge the trail goes quiet. Three pale marks on the birch line up exactly with the notch in the hill.\n\nA fictional note generated for the two portfolio demonstrations. It contains no visitor files or data.\n')
                fixture='Independent QA marker: edited words never cross devices.'
                d=lambda x:n.locator('[data-nx="'+x+'"]')
                a=lambda x:b.locator('[data-ob-action="'+x+'"]')
                ph=lambda:b.get_attribute('data-phase')
                ret={}; errors=[]
                # Start from a real preceding chapter-history entry and pristine
                # draft, then use a *keyboard* activation of the actual handoff.
                p.locator('.chapter-nav a[href="#nexus"]').click()
                p.wait_for_timeout(1250)
                n.wait_for();cold=b.count()==0
                ret['bridge_unmounted_before_carry']=cold
                static=p.locator('html').get_attribute('data-artwork-mode')=='static'
                if static:
                    require(not cold and ph()=='draft' and b.locator('[data-ob-file=atlas-note]:checked').count()==0,'Static mobile must mount a pristine bridge draft early to stabilize layout')
                else:require(cold,'Fresh animated desktop mounted the bridge before visiting its chapter')
                d('reset').click();n.locator('[data-star=ridge]').click();d('edit').click()
                n.locator('textarea').fill(fixture);d('save').click()
                p.evaluate("window.__qaHandoff=null;document.addEventListener('portfolio:carry-note',e=>{window.__qaHandoff=JSON.parse(JSON.stringify(e.detail))},{once:true})")
                d('carry').focus();before=p.evaluate('scrollY');p.keyboard.press('Enter')
                p.wait_for_url('**/#bridge-sample',wait_until='commit',timeout=5500)
                p.wait_for_timeout(1500)
                ret['initial']={'focus':p.evaluate('document.activeElement.id'),'hash':urlsplit(p.url).fragment,'phase':ph(),'selected':b.locator('input:checked').evaluate_all('es=>es.map(e=>e.dataset.obFile)'),'data':p.evaluate('window.__qaHandoff')}
                require(ret['initial']['data']=={'id':'ridge','title':'Ridge notes'},'handoff included unexpected payload')
                require(ret['initial']['focus']=='bridge-sample-title','destination focus lost')
                require(ret['initial']['phase']=='draft' and ret['initial']['selected']==['atlas-note'],'auto-send/selection on carry')
                require(fixture not in b.inner_text(),'edited words exported into demo')
                # Browser history and keyboard orientation, not just a changed URL.
                p.go_back(wait_until='commit');p.wait_for_timeout(1350)
                back={'hash':urlsplit(p.url).fragment,'y_before':round(before),'y_after':round(p.evaluate('scrollY')),'chapter':p.locator('html').get_attribute('data-current-chapter'),'focus':p.evaluate("document.activeElement.id||document.activeElement.dataset.nx||document.activeElement.tagName")}
                p.keyboard.press('Tab')
                back['next_focus_in_nexus']=p.evaluate("!!document.activeElement.closest('#nexus')")
                ret['back']=back
                if back['hash']!='nexus' or back['chapter']!='nexus':errors.append('Back lost NEXUS location: '+str(back))
                if back['focus']!='carry' or abs(back['y_before']-back['y_after'])>70:errors.append('Back lost the originating note/action: '+str(back))
                if not back['next_focus_in_nexus']:errors.append('Back left sequential focus at the transfer rather than the NEXUS chapter: '+str(back))
                p.go_forward(wait_until='commit');p.wait_for_timeout(1350)
                ret['forward']={'hash':urlsplit(p.url).fragment,'chapter':p.locator('html').get_attribute('data-current-chapter'),'phase':ph()}
                if ret['forward']!={'hash':'bridge-sample','chapter':'offlinebridge','phase':'draft'}:errors.append('Forward did not restore unsent offer: '+str(ret['forward']))
                # Refuse the carried offer first. Preparing another is explicit.
                a('offer').click();require(ph()=='review' and b.locator('[role=progressbar]').count()==0,'carried offer skipped consent')
                a('decline').click();require('Nothing transferred' in b.inner_text(),'carried decline')
                a('new').click();a('offer').click();a('accept').click();a('toggle').click();require(ph()=='paused','carried pause')
                a('toggle').click();p.wait_for_selector('.ob-demo[data-phase=done]',timeout=9000)
                b.locator('summary').click();digest=b.locator('.ob-proof code').inner_text()
                require(digest==hashlib.sha256(fixed.encode()).hexdigest(),'received changed/unknown note rather than the fixed sample')
                ret['fixedReceipt']=digest
                if snapmode and not cfg.no_screens:
                    fn=label+'-carried-receipt.png';p.screenshot(path=str(cfg.output/fn));data['shots'].append(fn)
                # Sending again while an unrelated transfer is paused must queue,
                # never replace the previously accepted bytes or restart the timer.
                a('reset').click();a('offer').click();a('accept').click();a('toggle').click()
                pct=b.locator('[role=progressbar]').get_attribute('aria-valuenow')
                p.locator('.chapter-nav a[href="#nexus"]').click();p.wait_for_timeout(1300)
                d('carry').scroll_into_view_if_needed(timeout=5200);d('carry').click(timeout=5200)
                require(ph()=='paused' and b.locator('[role=progressbar]').get_attribute('aria-valuenow')==pct,'second carry resumed an active offer')
                require('Queued for your next offer' in b.inner_text(),'queued handoff state not explained')
                a('cancel').click();a('new').click()
                require(b.locator('[data-ob-file=atlas-note]').is_checked() and b.locator('input:checked').count()==1,'queued item did not reach the new draft')
                a('reset').click();ret['queued_active_transfer']='preserved'
                data['handoff']=ret
                if errors:raise AssertionError('; '.join(errors))
                return ret
            fresh=c.new_page()
            try:case('cross_demo_handoff',lambda:handoff(fresh))
            finally:fresh.close()
        # Scope-wide link targets and image safety; force one request per lazy
        # image by having already visited each chapter and the footer.
        anchors=p.locator('a[href^="#"]').evaluate_all("els=>els.map(e=>e.getAttribute('href')).filter(h=>h.length>1&&!document.getElementById(decodeURIComponent(h.substring(1))))")
        check('internal_targets',not anchors,anchors)
        imgs=p.locator('img').evaluate_all("es=>es.filter(e=>!e.hasAttribute('alt')||(!e.complete&&e.loading!=='lazy')||(e.complete&&e.naturalWidth===0)).map(e=>e.getAttribute('src'))")
        check('image_integrity',not imgs,imgs)
        layout=p.evaluate(LAYOUT);check('no_overflow',layout['scrollWidth']==layout['viewport'] and not layout['clipped'],layout)
        check('local_only',not data['external_requests'],data['external_requests'])
        if js:
            violations=p.evaluate('window.__qaCsp||[]')
            check('csp_runtime',not violations,violations)
        check('clean_runtime',not data['errors'] and not data['http_errors'] and not data['console'],data['errors']+data['http_errors']+data['console'])
        # Start keyboard traversal in a genuinely fresh browsing context's page.
        k=c.new_page();k.goto(url,wait_until='domcontentloaded');k.keyboard.press('Tab')
        skip=k.evaluate("({name:document.activeElement.textContent.trim(),visible:document.activeElement.getBoundingClientRect().y>=0})")
        k.keyboard.press('Enter');k.wait_for_timeout(80);k.keyboard.press('Tab')
        after=k.evaluate("({tag:document.activeElement.tagName,text:document.activeElement.textContent.trim(),inside:!!document.activeElement.closest('main')})");k.close()
        check('keyboard_skip',skip['name']=='Skip to content' and skip['visible'] and after['inside'],{'first':skip,'next':after})
        if js:
            data['timings']=p.evaluate("""()=>({layoutShift:+window.__qaLayoutShift.toFixed(4),longTasks:window.__qaLong.slice(0,20), resourceKB:Math.round(performance.getEntriesByType('resource').filter(r=>!r.name.includes('/__local_portfolio_qa__/')).reduce((n,r)=>n+r.transferSize,0)/1024),assets:performance.getEntriesByType('resource').length,nav:performance.getEntriesByType('navigation').map(n=>({domContentLoadedMs:Math.round(n.domContentLoadedEventEnd),loadMs:Math.round(n.loadEventEnd)})),paint:performance.getEntriesByType('paint').map(n=>[n.name,Math.round(n.startTime)])})""")
    except Exception as e:check('harness_completed',False,str(e)[:420])
    finally: c.close()


def visual_freeze(cfg):
    """An independent screenshot pass on the actual final fonts and asset variants."""
    cases=[('wide',1440,900,True),('short-laptop',1366,690,True),('tablet',1024,768,True),
           ('phone',393,852,True),('narrow',320,640,True),('nojs-wide',1440,900,False),
           ('nojs-phone',393,852,False)]
    result={'utc':datetime.now(timezone.utc).isoformat(),'runs':{}}
    with serve(cfg.root) as url, sync_playwright() as pw:
        br=pw.chromium.launch(executable_path=find_browser(cfg.browser),headless=True,args=['--disable-dev-shm-usage'])
        result['browser']=br.version
        for name,w,h,enabled in cases:
            c=br.new_context(viewport={'width':w,'height':h},device_scale_factor=1,java_script_enabled=enabled,is_mobile=w<480,has_touch=w<480)
            r={'shots':[],'exceptions':[],'external':[],'checks':{}};result['runs'][name]=r
            def route(x):
                if x.request.url.startswith(url):x.continue_()
                else:r['external'].append(x.request.url);x.abort()
            c.route('**/*',route)
            p=c.new_page();p.set_default_timeout(3500);p.on('pageerror',lambda e:r['exceptions'].append(str(e)))
            try:
                p.goto(url,wait_until='networkidle');p.evaluate('document.fonts.ready')
                cdp=c.new_cdp_session(p);cdp.send('DOM.enable');cdp.send('CSS.enable')
                root=cdp.send('DOM.getDocument',{'depth':0})['root']['nodeId']
                em=cdp.send('DOM.querySelector',{'nodeId':root,'selector':'#hero-title em'})['nodeId']
                font=cdp.send('CSS.getPlatformFontsForNode',{'nodeId':em})['fonts'];r['actual_italic_glyphs']=font
                r['checks']['authentic_italic']=any('italic' in x.get('postScriptName','').lower() and 'instrument' in x.get('familyName','').lower() and x['isCustomFont'] and x['glyphCount']>0 for x in font)
                geom=p.evaluate("""()=>{const t=document.querySelector('#hero-title').getBoundingClientRect(),a=document.querySelector('.hero-actions').getBoundingClientRect(),f=document.querySelector('.hero-foot').getBoundingClientRect(),header=document.querySelector('.site-header').getBoundingClientRect();return {headingTop:Math.round(t.top),headerEnd:Math.round(header.bottom),actionsEnd:Math.round(a.bottom),footerStart:Math.round(f.top),screenHeight:innerHeight}}""")
                r['hero_geometry']=geom;r['checks']['hero_content_clear']=geom['headingTop']>=geom['headerEnd']-1 and geom['actionsEnd']<geom['footerStart']+1
                art={}
                for k,sel in [('orbit','#orbit'),('descent','#descent'),('woodland','#offlinebridge')]:
                    p.evaluate("""sel=>scrollTo({top:Math.max(0,scrollY+document.querySelector(sel).getBoundingClientRect().top-(sel==='#orbit'?0:document.querySelector('.site-header').offsetHeight)),behavior:'instant'})""",sel)
                    p.wait_for_timeout(430)
                    if enabled and k=='descent' and p.locator('html').get_attribute('data-artwork-mode')=='animated':p.locator('#descent-canvas[data-descent-ready=true]').wait_for(timeout=4500)
                    art[k]=p.locator(sel+' picture img').first.evaluate("""e=>({source:e.currentSrc.split('/').pop(),natural:e.naturalWidth,display:Math.round(e.getBoundingClientRect().width)})""")
                    if not cfg.no_screens and (name in ['phone','wide','nojs-phone','nojs-wide'] or k=='orbit'):
                        fn=f'{name}-{k}.png';p.screenshot(path=str(cfg.output/fn));r['shots'].append(fn)
                r['plates']=art
                loads=p.evaluate("performance.getEntriesByType('resource').map(x=>x.name).filter(n=>n.includes('/assets/plates/')).map(n=>n.split('/').pop())")
                r['loaded_plate_assets']=loads
                r['checks']['correct_static_plates']=all(v['natural']>0 and v['display']>=w-1 and v['source'].endswith(('-tall' if w<700 else '-wide')+'.webp') for v in art.values()) and len(art)==3
                if enabled:r['checks']['always_ready_static_fallback']=len(set(loads))==3
                layout=p.evaluate(LAYOUT);r['layout']=layout;r['checks']['no_overflow']=layout['scrollWidth']==w and not layout['clipped']
                r['checks']['local_clean']=not r['external'] and not r['exceptions']
            except Exception as e:r['checks']['harness_complete']=False;r['error']=str(e)[:420]
            finally:c.close()
            print(name,{k:v for k,v in r['checks'].items() if not v},flush=True)
            (cfg.output/'final-visual.json').write_text(json.dumps(result,indent=2)+'\n')
        br.close()
    failed=[(name,k) for name,r in result['runs'].items() for k,v in r['checks'].items() if not v]
    result['failed']=failed
    (cfg.output/'final-visual.json').write_text(json.dumps(result,indent=2)+'\n')
    return bool(failed)


def main():
    cfg=args();cfg.root=cfg.root.resolve();cfg.output=cfg.output.resolve()
    cfg.output.mkdir(exist_ok=True,parents=True)
    if cfg.visual_only:raise SystemExit(visual_freeze(cfg))
    if cfg.axe and not Path(cfg.axe).is_file():raise SystemExit('Local axe bundle not found')
    sizes=[x.strip() for x in cfg.sizes.split(',')]; assert all(x in CUTS for x in sizes),list(CUTS)
    report={'tested_utc':datetime.now(timezone.utc).isoformat(),'target':'ephemeral local static server','runs':{}}
    keys=['index.html','404.html','robots.txt','sitemap.xml','css/site.css','css/nexus-demo.css','css/bridge-demo.css','css/cut-showcase.css','js/main.js','js/journey.js','js/space-scene.js','js/woodland-scene.js','js/descent-scene.js','js/nexus-demo.js','js/bridge-demo.js']
    import hashlib
    def versions():
        return {f:hashlib.sha256((cfg.root/f).read_bytes()).hexdigest()[:12] for f in keys if (cfg.root/f).is_file()}
    report['versions_before']=versions()
    with serve(cfg.root,cfg.axe) as url, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=find_browser(cfg.browser),headless=True,args=['--disable-dev-shm-usage'])
        report['browser']='Chromium '+browser.version
        for size in sizes:
            run_size(browser,size,url,cfg,report)
            print(size,{k:v['detail'] if 'detail' in v else 'failed' for k,v in report['runs'][size]['checks'].items() if not v['pass']},flush=True)
            (cfg.output/'checks.json').write_text(json.dumps(report,indent=2)+'\n')
        browser.close()
    report['versions_after']=versions()
    failed=[[s,k] for s,r in report['runs'].items() for k,v in r['checks'].items() if not v['pass']]
    report['failed']=failed;report['passed_count']=sum(v['pass'] for r in report['runs'].values() for v in r['checks'].values());report['completed_utc']=datetime.now(timezone.utc).isoformat()
    (cfg.output/'checks.json').write_text(json.dumps(report,indent=2)+'\n')
    print(f'{report["passed_count"]} passed, {len(failed)} failed; evidence {cfg.output.name}/checks.json')
    raise SystemExit(bool(failed))


if __name__=='__main__':main()
