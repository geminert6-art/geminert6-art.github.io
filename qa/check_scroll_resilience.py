#!/usr/bin/env python3
"""Real Chromium touch-input/reload regression; physical handset not certified.
All media and requests are local synthetic fixtures. CDP changes emulated layout
viewport height (not an actual Android address bar) and CPU/network speed.
"""
import argparse,hashlib,json,pathlib,time
from playwright.sync_api import sync_playwright,expect
from check_site import serve
ROOT=pathlib.Path(__file__).resolve().parents[1]
a=argparse.ArgumentParser();a.add_argument('--browser',required=True);a.add_argument('--output',required=True);a.add_argument('--axe');a=a.parse_args()
out=pathlib.Path(a.output);out.mkdir(parents=True,exist_ok=True)
report={'scope':'Synthetic Chromium touch input, layout viewport, CPU and network; no physical Android claim','runs':{},'source':{p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in ('index.html','lite.html','js/main.js','js/journey.js','js/nexus-demo.js','css/site.css')}}
PROBE='''(()=>{window.probe={contexts:0,workers:0,swipes:[],longTasks:[]};const C=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...a){probe.contexts++;return C.apply(this,a)};const W=window.Worker;if(W)window.Worker=new Proxy(W,{construct(t,a){probe.workers++;return Reflect.construct(t,a)}});try{new PerformanceObserver(l=>probe.longTasks.push(...l.getEntries().map(e=>e.duration))).observe({entryTypes:['longtask']})}catch{};window.addEventListener('scroll',()=>probe.swipes.push(scrollY),{passive:true})})()'''
SCENES={'js/descent-scene.js','js/space-scene.js','js/woodland-scene.js'}
def write(): (out/'scroll-resilience.json').write_text(json.dumps(report,indent=2)+'\n')
def local_only(c,url,req):
 def route(r):
  if r.request.url.startswith(url):r.continue_()
  else:r.abort()
 c.route('**/*',route)
 c.on('request',lambda r:req.append(r.url.replace(url,'')))
def snapshot(p):
 return p.evaluate('''()=>({y:scrollY,height:innerHeight,mode:document.documentElement.dataset.artworkMode,chapter:document.documentElement.dataset.currentChapter,descent:Math.round(document.querySelector('#descent').getBoundingClientRect().top),bridge:Math.round(document.querySelector('#offlinebridge').getBoundingClientRect().top),metrics:{contexts:probe.contexts,workers:probe.workers,longTasks:probe.longTasks.slice()},overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,documentHeight:document.documentElement.scrollHeight})''')
def swipe(p,cd,dir):
 h=p.evaluate('innerHeight');y=int(h*(.84 if dir>0 else .16));delta=-dir*min(540,int(h*.66));before=p.evaluate('scrollY');p.evaluate('probe.swipes.length=0');start=time.monotonic()
 cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':196,'y':y,'id':1}]})
 for i in range(1,17):
  cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':196,'y':y+delta*i/16,'id':1}]});p.wait_for_timeout(24)
 cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(500)
 z=p.evaluate('scrollY');seq=p.evaluate('probe.swipes');reverse=max([0]+[-dir*(b-a) for a,b in zip(seq,seq[1:])]);return {'before':before,'after':z,'delta':z-before,'direction':dir,'maxReverse':reverse,'events':len(seq),'wallMs':round((time.monotonic()-start)*1000)}
def ready(p):
 expect(p.locator('html')).to_have_attribute('data-artwork-mode','static',timeout=20000)
 expect(p.locator('.nx-demo')).to_have_count(1,timeout=20000);expect(p.locator('.ob-demo')).to_have_count(1,timeout=20000)
 p.evaluate('document.fonts.ready');expect(p.locator('html')).to_have_class('journey-enhanced',timeout=15000)
 p.wait_for_timeout(350)
def shot(p,name):p.screenshot(path=out/(name+'.png'),timeout=15000)
with serve(ROOT,a.axe) as url,sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=a.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']);report['browser']=b.version
 for case in ('touch','constrained','reduced'):
  r={'requests':[],'errors':[],'swipes':[],'snapshots':[]};report['runs'][case]=r
  c=b.new_context(viewport={'width':393,'height':852},device_scale_factor=3,is_mobile=True,has_touch=True,reduced_motion='reduce' if case=='reduced' else 'no-preference',service_workers='block');c.add_init_script(PROBE)
  if case=='constrained':c.add_init_script("Object.defineProperty(navigator,'deviceMemory',{value:1});delete window.Path2D;Object.defineProperty(window,'OffscreenCanvas',{value:undefined});Object.defineProperty(window,'Worker',{value:undefined})")
  local_only(c,url,r['requests']);p=c.new_page();p.on('pageerror',lambda e:r['errors'].append(str(e)));cd=c.new_cdp_session(p);cd.send('Emulation.setCPUThrottlingRate',{'rate':6 if case!='reduced' else 2})
  if case=='constrained':
   cd.send('Network.enable');cd.send('Network.emulateNetworkConditions',{'offline':False,'latency':450,'downloadThroughput':128000,'uploadThroughput':64000,'connectionType':'cellular3g'})
  try:
   p.goto(url,wait_until='domcontentloaded',timeout=30000);ready(p);shot(p,case+'-hero')
   p.evaluate("()=>scrollTo({top:scrollY+document.querySelector('#descent').getBoundingClientRect().top-innerHeight*.3,behavior:'instant'})")
   p.wait_for_timeout(350);r['snapshots'].append(snapshot(p));
   # Two full round trips across the boundary: three genuine swipes in each direction.
   for i,dir in enumerate([1,1,1,-1,-1,-1,1,1,1,-1,-1,-1]):
    g=swipe(p,cd,dir);r['swipes'].append(g);assert dir*g['delta']>200 and g['events']>0 and g['maxReverse']<100,g
    if i in (1,3,7,9):p.set_viewport_size({'width':393,'height':710 if i in (1,7) else 852});p.wait_for_timeout(300);r['snapshots'].append(snapshot(p))
    if i in (1,2,7):shot(p,case+'-swipe-'+str(i))
   # Reload mid-descent with browser's own scroll restoration; no hash or storage.
   p.set_viewport_size({'width':393,'height':852});p.evaluate("()=>scrollTo({top:scrollY+document.querySelector('#descent').getBoundingClientRect().top+240,behavior:'instant'})");p.wait_for_timeout(400)
   before=snapshot(p);shot(p,case+'-before-reload');p.reload(wait_until='domcontentloaded',timeout=30000);ready(p);after=snapshot(p);shot(p,case+'-after-reload');r['reload']={'before':before,'after':after}
   assert abs(before['y']-after['y'])<=40 and abs(before['descent']-after['descent'])<=40,(before,after)
   for row in r['snapshots']+[before,after]:assert row['mode']=='static' and not row['overflow'] and row['metrics']['contexts']==0 and row['metrics']['workers']==0,row
   assert not SCENES.intersection({x.split('?')[0] for x in r['requests']}),r['requests'];assert not r['errors'],r['errors'];r['pass']=True
   print(case,'PASS',len(r['swipes']),'touch swipes, reload',before['y'],after['y'],flush=True)
  except Exception as e:r['pass']=False;r['failure']=str(e);shot(p,case+'-failure');write();raise
  finally:c.close();write()
 for w,h in ((320,640),(393,852),(1440,900)):
  case=f'lite-{w}';r={'requests':[],'errors':[]};report['runs'][case]=r
  c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=w<500,has_touch=w<500,java_script_enabled=False,service_workers='block');local_only(c,url,r['requests']);p=c.new_page();p.on('pageerror',lambda e:r['errors'].append(str(e)))
  try:
   p.goto(url+'lite.html',wait_until='networkidle');expect(p.get_by_role('heading',level=1)).to_be_visible()
   assert p.locator('script,canvas,video,iframe,link[rel=stylesheet]').count()==0
   for section,repo in (('nexus','NEXUS'),('offlinebridge','OfflineBridge'),('cut','CUT')):
    p.locator('nav a[href="#'+section+'"]').click();expect(p.locator('#'+section+' h2')).to_be_in_viewport();expect(p.locator('#'+section+' img')).to_have_js_property('complete',True,timeout=10000)
    assert p.locator('#'+section+' img').evaluate('e=>e.naturalWidth>0');assert p.locator('#'+section+' a[href="https://github.com/geminert6-art/'+repo+'"]').is_visible();shot(p,case+'-'+section)
   assert p.evaluate('document.documentElement.scrollWidth===document.documentElement.clientWidth')
   assert all(x.split('?')[0]=='lite.html' or x.startswith('assets/') and not x.startswith('assets/fonts/') for x in r['requests']),r['requests'];assert not r['errors'];r['pass']=True
   print(case,'PASS zero-JS/canvas/CSS/font/media requests, links and images visible',flush=True)
  except Exception as e:r['pass']=False;r['failure']=str(e);write();raise
  finally:c.close();write()
 b.close()
print('PASS',len(report['runs']),'strict scroll/reload + standalone static scenarios',flush=True)
