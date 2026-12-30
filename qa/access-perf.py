"""Accessibility and frame-performance QA for this static site. All requests stay on loopback.

Requires Python 3.10+, Playwright with a Chromium binary, and a local axe-core JS
bundle; Pillow is used only for deep visual contrast sampling. No tool downloads.
Set PORTFOLIO_CHROMIUM and PORTFOLIO_AXE to use an existing toolchain, or use a
Playwright-installed Chromium and node_modules/axe-core/axe.min.js.

Examples:
  python qa/access-perf.py --profiles desktop,narrow,reduced,nojs --frames --strict
  python qa/access-perf.py --extra --profiles desktop,mobile,network,handoff320,history
The optional forced-color simulation requires visual interpretation: axe 4 returns
computed author colors where Chromium has drawn system-color text backplates.
"""
from pathlib import Path
from datetime import datetime, timezone
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import argparse, hashlib, json, os, statistics, sys, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT.parent / 'OfflineBridge/.toolchain'
CHROME = Path(os.environ['PORTFOLIO_CHROMIUM']) if os.environ.get('PORTFOLIO_CHROMIUM') else KIT / 'ui-browser/chrome-headless-shell-linux64/chrome-headless-shell'
AXE = Path(os.environ['PORTFOLIO_AXE']) if os.environ.get('PORTFOLIO_AXE') else (ROOT/'node_modules/axe-core/axe.min.js' if (ROOT/'node_modules/axe-core/axe.min.js').is_file() else KIT/'ui-axe.min.js')
def launch_chromium(pw):
    override={'executable_path':str(CHROME)} if CHROME.is_file() else {}
    return pw.chromium.launch(**override,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
OUT = ROOT / 'qa/results'
class Quiet(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split('?',1)[0]=='/__qa__/axe.min.js':
            if not AXE.is_file():self.send_error(404,'Provide a local axe-core bundle using PORTFOLIO_AXE.');return
            raw=AXE.read_bytes();self.send_response(200);self.send_header('Content-Type','text/javascript');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw);return
        super().do_GET()
    def log_message(self, *args): pass
    def handle(self):
        try: super().handle()
        except (BrokenPipeError, ConnectionResetError): pass

START = """(() => {
 const q=window.qaCounters={raf:0,canvas:{},long:[],shifts:[],lcp:[],keyfocus:[]};
 const old=window.requestAnimationFrame;window.requestAnimationFrame=function(fn){return old.call(window,function(t){q.raf++;return fn.call(this,t);});};
 for (const name of ['drawImage','clearRect']) {
  const old=CanvasRenderingContext2D.prototype[name];CanvasRenderingContext2D.prototype[name]=function(...args){let id=this.canvas.id;if(id){let v=q.canvas[id]||={};v[name]=(v[name]||0)+1;}return old.apply(this,args);};
 }
 for(const [type,k,op] of [['longtask','long',e=>[Math.round(e.startTime),Math.round(e.duration)]],['layout-shift','shifts',e=>e.hadRecentInput?0:e.value],['largest-contentful-paint','lcp',e=>[Math.round(e.startTime),e.element?.tagName,e.size]]]){
  if(PerformanceObserver.supportedEntryTypes.includes(type))new PerformanceObserver(l=>q[k].push(...l.getEntries().map(op))).observe({type,buffered:true});
 }
})();"""
LAYOUT = """() => {
 const ww=innerWidth;const other=e=>{const r=e.getBoundingClientRect(),style=getComputedStyle(e);return r.width&&r.height&&style.visibility!=='hidden'&&r.right>ww+1&&r.left<ww+200;};
 const q=s=>Array.from(document.querySelectorAll(s));
 return {width:ww,scrollWidth:document.documentElement.scrollWidth,height:innerHeight,docHeight:document.scrollingElement.scrollHeight,
      overflow:q('h1,h2,h3,a,button,select,input,textarea,p,dd,dt,article').filter(other).slice(0,30).map(e=>({el:e.tagName,cls:e.className,text:e.textContent.slice(0,50),right:Math.round(e.getBoundingClientRect().right)})),
      headings:q('h1,h2,h3').map(e=>e.textContent),landmarks:q('main,header,footer,nav').map(e=>[e.tagName,e.getAttribute('aria-label')]),
      current:document.documentElement.dataset.currentChapter,hasEnhancement:document.documentElement.classList.contains('journey-enhanced'),
      fontCount:document.fonts.size,fonts:[...document.fonts].map(f=>[f.family,f.status]),realCanvas:q('canvas').map(c=>[c.id||c.className,c.width,c.height])}
}"""
TARGETS = """() => {
 const getBox=e=>{if(e.matches('input[type=checkbox]')&&e.labels?.length) e=e.labels[0]; return e.getBoundingClientRect();};
 const names=e=>(e.getAttribute('aria-label')||e.innerText||e.getAttribute('placeholder')||e.id||'').trim().slice(0,55);
 return Array.from(document.querySelectorAll('a[href],button,input,select,textarea')).filter(e=>!e.matches(':disabled')).map(el=>{
 const b=getBox(el);return{name:names(el),tag:el.tagName,cls:el.className,w:Math.round(b.width),h:Math.round(b.height)};}).filter(x=>x.w>0&&x.h>0&&(x.w<44||x.h<44));
}"""
FOCUS = """() => {
 const e=document.activeElement,r=e.getBoundingClientRect(),c=getComputedStyle(e),n=e.closest('[data-reveal]'),p=getComputedStyle(e.parentElement||e);
 const b=r.top>innerHeight||r.bottom<0||r.right<0||r.left>innerWidth;
 const x=Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),y=Math.min(innerHeight-1,Math.max(0,r.top+r.height/2));
 const hit=document.elementFromPoint(x,y);const same=!!(hit&&(e.contains(hit)||hit.contains(e)||(e.labels&&[...e.labels].some(l=>l.contains(hit)))));
 return {el:e.tagName,id:e.id,cls:e.className,kind:e.getAttribute('type'),name:(e.getAttribute('aria-label')||e.innerText||e.getAttribute('placeholder')||e.id||'').slice(0,65).trim(),w:Math.round(r.width),h:Math.round(r.height),top:Math.round(r.top),bottom:Math.round(r.bottom),blockedBy:!same&&(hit?.tagName+' '+hit?.className),external:b,outline:c.outlineStyle+' '+c.outlineWidth,parentOutline:p.outlineStyle+' '+p.outlineWidth,visible:n?getComputedStyle(n).opacity:'1'};
}"""
SRC = """() => {
 const n=performance.getEntriesByType('navigation')[0],rs=performance.getEntriesByType('resource'); const p=performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)]);
 return {nav:[Math.round(n.domContentLoadedEventEnd),Math.round(n.loadEventEnd)],htmlTransfer:n.transferSize,htmlDecoded:n.decodedBodySize,paint:p,resources:rs.filter(e=>!new URL(e.name).pathname.startsWith('/__qa__/')).map(e=>[new URL(e.name).pathname,e.transferSize,e.decodedBodySize,Math.round(e.duration)]),metrics:JSON.parse(JSON.stringify(window.qaCounters))};
}"""
SAMPLE = """async()=>{const times=[];return await new Promise(resolve=>{const start=performance.now();let prev=start;function f(cur){times.push(cur-prev);prev=cur;if(cur-start<1200)requestAnimationFrame(f);else {times.shift();times.sort((a,b)=>a-b);const pick=q=>times[Math.max(0,Math.ceil(times.length*q)-1)];resolve({n:times.length,elapsed:Math.round(cur-start),p50:+pick(.5).toFixed(2),p95:+pick(.95).toFixed(2),p99:+pick(.99).toFixed(2),over33:times.filter(v=>v>33.5).length});}}requestAnimationFrame(f)});}"""
COUNTERS="""() => JSON.parse(JSON.stringify(window.qaCounters))"""
def compact_axe(p, context=None, tags=None):
    if not AXE.is_file():raise RuntimeError('Set PORTFOLIO_AXE to a local axe-core JS bundle (or provide node_modules/axe-core/axe.min.js).')
    opts={'runOnly':{'type':'tag','values':tags or ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}
    return p.evaluate("""async ([ctx,opts])=>{let r=await axe.run(ctx||document,opts);return{version:axe.version,pass:r.passes.length,violations:r.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({sel:n.target,html:n.html.slice(0,230),failure:n.failureSummary}))})),incomplete:r.incomplete.map(v=>[v.id,v.nodes.length])};}""",[context,opts])
def scroll(p, sel, offset=0):
    p.evaluate("""([s,o])=>scrollTo({top: Math.max(0,document.querySelector(s).getBoundingClientRect().top+scrollY+o), behavior:'instant'})""",[sel,offset])
def reveal(p):
    sels=['#nexus','.nexus-frame','.nexus-features','.nexus-chapter .project-evidence','#descent','.bridge-hero','.bridge-heading','.bridge-frame','.bridge-features','.proof-band','.bridge-evidence','#footer']
    for s in sels:
        if p.locator(s).count(): scroll(p,s,-95);p.wait_for_timeout(85)
    p.wait_for_timeout(650)
def source_signature():
    out={}
    for f in [ROOT/'index.html',*sorted((ROOT/'css').glob('*.css')),*sorted((ROOT/'js').glob('*.js'))]:
        out[str(f.relative_to(ROOT))]=hashlib.sha256(f.read_bytes()).hexdigest()[:16]
    return out

def audit(browser,name,options,url,args,rate=None):
    ctx=browser.new_context(**options,locale='en-US')
    ctx.add_init_script(START)
    p=ctx.new_page();errors=[];external=[];warnings=[];httpFailures=[]
    p.on('console',lambda e:warnings.append([e.type,e.text[:250]]) if e.type in ('error','warning') else None)
    p.on('response',lambda r:httpFailures.append([r.status,urlparse(r.url).path]) if r.status>=400 else None)
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('request',lambda x:external.append(x.url) if urlparse(x.url).hostname not in (None,'127.0.0.1') else None)
    cdp=ctx.new_cdp_session(p);cdp.send('Performance.enable')
    if rate:cdp.send('Emulation.setCPUThrottlingRate',{'rate':rate})
    start=time.monotonic();p.goto(url,wait_until='load',timeout=30000)
    p.evaluate('document.fonts.ready');p.wait_for_timeout(550)
    first=p.evaluate(SRC);boot=round((time.monotonic()-start)*1000)
    for container,mount in [('#nexus-demo','.nx-window'),('#bridge-demo','.ob-shell')]:
        if not p.locator(mount).count():
            scroll(p,container,-80);p.locator(mount).wait_for(timeout=15000)
    scroll(p,'#orbit');p.wait_for_timeout(250)
    result={'name':name,'options':options,'throttle':rate,'bootWallMs':boot,'errors':errors,'external':external,'warnings':warnings,'httpFailures':httpFailures,'first':first,'layout':p.evaluate(LAYOUT),'targetsBelow44':p.evaluate(TARGETS)}
    p.keyboard.press('Tab'); result['firstFocus']=p.evaluate(FOCUS)
    p.keyboard.press('Enter');p.wait_for_timeout(400);result['skip']={'hash':p.evaluate('location.hash'),'after':p.evaluate(FOCUS)}
    p.keyboard.press('Tab');result['afterSkipTab']=p.evaluate(FOCUS)
    if args.frames:
        for loc,sel in [('hero','#orbit'),('offscreen','.nexus-features'),('woodland','.bridge-hero')]:
            scroll(p,sel);p.wait_for_timeout(600)
            before=p.evaluate(COUNTERS); m1={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
            frame=p.evaluate(SAMPLE);m2={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']};after=p.evaluate(COUNTERS)
            result.setdefault('frame',{})[loc]={'timing':frame,'beforeCanvas':before['canvas'],'afterCanvas':after['canvas'],'allRafCallbacks':after['raf']-before['raf'],
                'cpuTaskMs':round((m2.get('TaskDuration',0)-m1.get('TaskDuration',0))*1000,1),'scriptMs':round((m2.get('ScriptDuration',0)-m1.get('ScriptDuration',0))*1000,1),'layoutCount':round(m2.get('LayoutCount',0)-m1.get('LayoutCount',0)),'longTasks':after['long'][len(before['long']):]}
    reveal(p);p.add_script_tag(url='/__qa__/axe.min.js')
    result['axe']=compact_axe(p)
    if name=='desktop' or name=='narrow':
        # Isolate per-state color/aria checks after the whole page scan.
        scroll(p,'.nexus-frame',-65);p.locator('[data-nx="index"]').click();p.wait_for_timeout(260)
        result['axeIndex']=compact_axe(p,'#nexus-demo')
        p.locator('[data-nx="map"]').click()
        result['keyboard']=[]
        p.locator('.skip-link').focus()
        for _ in range(96):
            p.keyboard.press('Tab');p.wait_for_timeout(16)
            f=p.evaluate(FOCUS)
            result['keyboard'].append(f)
            if f['el']=='BODY' or f['cls']=='skip-link': break
    if name in ('desktop','narrow'):
        sc=OUT/f'access-perf-{args.label}-{name}';sc.mkdir(parents=True,exist_ok=True)
        for suffix,sel in [('hero','#orbit'),('descent','#descent'),('bridge','.bridge-hero')]:
            scroll(p,sel,-20);p.wait_for_timeout(380)
            p.screenshot(path=sc/f'{suffix}.png',animations='allow')
    result['finalCounters']=p.evaluate(COUNTERS);result['requestsAfterScroll']=p.evaluate(SRC)['resources']
    cdp.send('Accessibility.enable')
    ax=cdp.send('Accessibility.getFullAXTree')['nodes']
    result['axControls']=[(n.get('role',{}).get('value'),n.get('name',{}).get('value','')) for n in ax if not n.get('ignored') and n.get('role',{}).get('value') in ('link','button','textbox','combobox','checkbox','region','navigation','main','contentinfo','banner')]
    result['linkAssets']=p.locator('a[href^="assets/"]').evaluate_all("(a)=>a.map(e=>[e.getAttribute('href'),e.getAttribute('aria-label')||e.innerText.trim()])")
    ctx.close();return result
def nojs(browser,url,args):
    ctx=browser.new_context(java_script_enabled=False,viewport={'width':320,'height':690},is_mobile=True,device_scale_factor=1)
    p=ctx.new_page();p.goto(url,wait_until='networkidle');p.locator('.scroll-cue').click();p.wait_for_timeout(350)
    out={'sourceLinks':p.locator('.action-row a[href="https://github.com/geminert6-art/NEXUS"], .action-row a[href="https://github.com/geminert6-art/OfflineBridge"]').count(),'fallbacks':p.locator('.demo-fallback').count(),'allHeadings':p.locator('h1,h2').all_inner_texts(),'hashAfterScrollCue':p.url.split('#')[-1],'layout':p.evaluate(LAYOUT),'assets':p.evaluate("""() => [...document.querySelectorAll('.demo-fallback img')].map(e=>[e.getAttribute('src'),e.complete,e.naturalWidth])""")}
    out['localSourceAnchors']=p.locator('a[href]').evaluate_all("aa=>aa.filter(a=>a.hash&&a.origin===location.origin).map(a=>[a.hash,!!document.getElementById(decodeURIComponent(a.hash.slice(1)))])")
    out['linkedScreenshots']=p.locator('a[href^="assets/"]').evaluate_all("(a)=>a.map(e=>[e.getAttribute('href'),e.getAttribute('aria-label')||e.innerText.trim()])")
    scroll(p,'.demo-fallback');p.wait_for_timeout(250);scroll(p,'.bridge-frame');p.wait_for_timeout(350)
    out['decodedFallbacks']=p.locator('.demo-fallback img').evaluate_all("aa=>aa.map(i=>[i.currentSrc.split('/').pop(),i.complete,i.naturalWidth])")
    sc=OUT/f'access-perf-{args.label}-nojs.png';p.screenshot(path=sc)
    ctx.close();return out
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--label',default='r1')
    ap.add_argument('--profiles',default='desktop,narrow,reduced,nojs');ap.add_argument('--strict',action='store_true',help='Fail on confirmed WCAG, overflow, runtime/network or no-JS regressions.')
    ap.add_argument('--frames',action='store_true');args=ap.parse_args()
    OUT.mkdir(exist_ok=True,parents=True);dest=OUT/f'access-perf-{args.label}.json'
    profiles={'desktop':dict(viewport={'width':1440,'height':900}), 'narrow':dict(viewport={'width':320,'height':690},is_mobile=True,has_touch=True,device_scale_factor=2),
        'mobile':dict(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,device_scale_factor=2),'reduced':dict(viewport={'width':1280,'height':800},reduced_motion='reduce'),
        'forced':dict(viewport={'width':1280,'height':800},reduced_motion='reduce',forced_colors='active'),'slow':dict(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,device_scale_factor=2)}
    result={'utc':datetime.now(timezone.utc).isoformat(),'sourceBefore':source_signature(),'profiles':{}}
    srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)));Thread(target=srv.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{srv.server_port}/'
    try:
        with sync_playwright() as pw:
            browser=launch_chromium(pw);result['browser']=browser.version
            for name in args.profiles.split(','):
                print('START',name,flush=True)
                try:
                    if name=='nojs':result['nojs']=nojs(browser,url,args)
                    else: result['profiles'][name]=audit(browser,name,profiles[name],url,args,rate=4 if name=='slow' else None)
                except Exception as e:
                    import traceback
                    result.setdefault('harnessErrors',{})[name]=traceback.format_exc();print('ERROR',name,str(e)[:750],flush=True)
                result['sourceAfter']=source_signature();dest.write_text(json.dumps(result,indent=2))
                item=result['profiles'].get(name,{});print('END',name,[(v['id'],len(v['nodes'])) for v in item.get('axe',{}).get('violations',[])],flush=True)
            browser.close()
    finally:srv.shutdown();srv.server_close();dest.write_text(json.dumps(result,indent=2))
    if result.get('harnessErrors'):return 2
    if args.strict:
        findings=[]
        for name,v in result['profiles'].items():
            if name=='forced':continue
            if v['axe']['violations']:findings.append(name+': axe violations')
            if v['external'] or v['errors'] or v.get('httpFailures'):findings.append(name+': runtime/HTTP error or external request')
            if v['layout']['scrollWidth']>v['layout']['width']+1 or v['layout']['overflow']:findings.append(name+': overflow')
            if any(not label for tag,label in v.get('axControls',[]) if tag not in ('main','region','contentinfo','banner')):findings.append(name+': unnamed control')
        if 'nojs' in result and (result['nojs']['sourceLinks']<2 or not all(x[1] and x[2]>0 for x in result['nojs']['decodedFallbacks'])):
            findings.append('No-JS fallback link/image regression')
        if findings:print('; '.join(findings));return 1
    return 0
TEXTBOXES="""() => {
 const out=[], walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),header=document.getElementById('site-header')?.getBoundingClientRect().bottom||0;
 const label=e=>e.id?'#'+e.id: e.classList.length? e.tagName.toLowerCase()+'.'+[...e.classList].slice(0,2).join('.'):e.tagName.toLowerCase();
 let node;while(node=walker.nextNode()){
  const e=node.parentElement;if(!e||!node.textContent.trim()||e.closest('[aria-hidden=true],style,script,svg,.nx-sr,.ob-sr'))continue;
  const c=getComputedStyle(e);if(c.visibility!=='visible'||c.display==='none')continue;
  const rg=document.createRange();rg.selectNodeContents(node);
  const rects=[...rg.getClientRects()].filter(r=>r.width>2&&r.height>2&&r.top>=header+2&&r.bottom<innerHeight-2&&r.right>=0&&r.left<innerWidth);
  if(!rects.length)continue;
  let opacity=1;for(let a=e;a;a=a.parentElement)opacity*=parseFloat(getComputedStyle(a).opacity);
  if(opacity<.8)continue;
  let path=[];for(let a=e;a&&path.length<4;a=a.parentElement){path.unshift(label(a));if(a.id)break;}
  rects.forEach(r=>{const hit=document.elementFromPoint(Math.max(0,Math.min(innerWidth-1,r.x+r.width/2)),r.y+r.height*.5);
    if(!hit||!(hit.contains(e)||e.contains(hit)||e.closest('label')?.contains(hit)))return;
    out.push({s:path.join(' > '),text:node.textContent.trim().slice(0,55),rgba:c.color,fs:parseFloat(c.fontSize),fw:parseInt(c.fontWeight)||400,op:opacity,
    r:[r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100)});});
 }return out;
}"""
def bgcheck(page):
    """Quantify composited text contrast with text masked only for sampling. 25 backgrounds per inline range."""
    import io,math,re
    from PIL import Image
    def lin(x): return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    def lum(rgb):
        v=[lin(x/255) for x in rgb];return .2126*v[0]+.7152*v[1]+.0722*v[2]
    def contrast(a,b):return (max(a,b)+.05)/(min(a,b)+.05)
    page.emulate_media(reduced_motion='reduce')
    descent=page.locator('#descent-canvas')
    ready=None
    if descent.count():
        scroll(page,'#descent',-85);page.locator('#descent-canvas[data-descent-ready="true"]').wait_for(timeout=14000)
        ready=descent.evaluate('e=>({width:e.width,height:e.height,...e.dataset})')
    alt=page.add_style_tag(content='body.qa-inkoff,body.qa-inkoff * ,body.qa-inkoff *::before,body.qa-inkoff *::after {-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important;caret-color:transparent!important;}')
    stats={};issues={};measured=0
    height,whole=page.evaluate('([innerHeight,document.scrollingElement.scrollHeight])')
    for y in list(range(0,whole,round(height*.70)))+[whole]:
        page.evaluate('n=>scrollTo({top:n,behavior:"instant"})',y);page.wait_for_timeout(120)
        boxes=page.evaluate(TEXTBOXES)
        page.evaluate('document.body.classList.add("qa-inkoff")')
        im=Image.open(io.BytesIO(page.screenshot(scale='css',animations='allow'))).convert('RGB')
        page.evaluate('document.body.classList.remove("qa-inkoff")')
        for b in boxes:
            rgb=[float(x) for x in re.findall(r'-?\d*\.?\d+',b['rgba'])]
            if len(rgb)<3: continue
            alpha=(rgb[3] if len(rgb)==4 else 1)*b['op'];x,y0,w,h=b['r'];rat=[]
            for px in [.05,.27,.50,.73,.95]:
                for py in [.23,.35,.5,.65,.77]:
                    xx=max(0,min(im.width-1,round(x+w*px)));yy=max(0,min(im.height-1,round(y0+h*py)))
                    bg=im.getpixel((xx,yy));fg=[rgb[k]*alpha+bg[k]*(1-alpha) for k in range(3)]
                    rat.append(contrast(lum(fg),lum(bg)))
            rat.sort();req=3 if b['fs']>=24 or (b['fs']>=18.66 and b['fw']>=700) else 4.5
            stat={'selector':b['s'],'text':b['text'],'range':b['r'],'y':y,'fontPx':b['fs'],'fg':b['rgba'],'p10':round(rat[2],2),'median':round(rat[12],2),'p90':round(rat[-3],2),'required':req}
            key=b['s']+'::'+b['text']
            if key not in stats or stats[key]['median']>stat['median']:stats[key]=stat
            if rat[12]<req-.03 and (key not in issues or issues[key]['median']>stat['median']):issues[key]=stat
            measured+=1
    alt.evaluate('e=>e.remove()')
    return {'descentReady':ready,'descentSamples':[s for s in stats.values() if 'descent' in s['selector']],'sampledRanges':measured,'uniqueText':len(stats),'underMedian':sorted(issues.values(),key=lambda t:t['median']),'close':sorted([s for s in stats.values() if s['median']>=s['required']-.03 and s['p10']<s['required']-.1],key=lambda i:i['p10'])[:25]}
def more(args):
    ap=argparse.ArgumentParser();ap.add_argument('--label',default='r1-extra');ap.add_argument('--profiles',default='mobile,desktop,network,interaction');ap.add_argument('--extra',action='store_true')
    args=ap.parse_args(args);result={'utc':datetime.now(timezone.utc).isoformat(),'sourceBefore':source_signature(),'profiles':{}}
    motionCases={'travel1','travel4','cached4','instant4','localized4','desktop1','desktop2','desktopwarm2','desktoplocal2','desktoplocalwarm2'}
    urlhandler=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)));Thread(target=urlhandler.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{urlhandler.server_port}/';dest=OUT/f'access-perf-{args.label}.json'
    try:
        with sync_playwright() as pw:
            browser=launch_chromium(pw);result['browser']=browser.version
            for name in args.profiles.split(','):
                print('start',name,flush=True)
                options={'viewport':{'width':(320 if name=='handoff320' else (393 if name in ['mobile','network','forced','handoff393','motion4x'] else 1440)),'height':(690 if name=='handoff320' else (852 if name in ['mobile','network','forced','handoff393','motion4x'] else 900))},'device_scale_factor':1,'is_mobile':name in ['mobile','network','forced','handoff320','handoff393','motion4x'],'has_touch':name in ['mobile','network','forced','handoff320','handoff393','motion4x']}
                if name in motionCases and not name.startswith('desktop'):options.update(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,device_scale_factor=1)
                if name=='forced':options.update(forced_colors='active')
                ctx=browser.new_context(**options);ctx.add_init_script(START)
                p=ctx.new_page();item={'options':options};result['profiles'][name]=item
                cdp=ctx.new_cdp_session(p);cdp.send('Performance.enable')
                try:
                    if name=='motion4x' or (name in motionCases and name not in ('travel1','desktop1')):cdp.send('Emulation.setCPUThrottlingRate',{'rate':2 if name.startswith('desktop') else 4})
                    if name in motionCases:
                        ctx.add_init_script("window.qaTravelLoAF=[];if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'))new PerformanceObserver(l=>window.qaTravelLoAF.push(...l.getEntries().map(e=>({start:Math.round(e.startTime),ms:Math.round(e.duration),render:Math.round(e.renderStart),style:Math.round(e.styleAndLayoutStart),scripts:e.scripts.map(s=>[s.sourceURL.split('/').pop(),s.sourceFunctionName,Math.round(s.duration),Math.round(s.forcedStyleAndLayoutDuration)])})))).observe({type:'long-animation-frame',buffered:true});")
                        if name in ('localized4','desktoplocal2','desktoplocalwarm2'):
                            # Diagnostic A/B: same visual meter, but prevent unused inherited values
                            # being invalidated through hundreds of unrelated descendants on each scroll.
                            ctx.add_init_script("const orig=CSSStyleDeclaration.prototype.setProperty;CSSStyleDeclaration.prototype.setProperty=function(k,v,q){if(k==='--journey'){const meter=document.querySelector('.scroll-meter span');if(meter)meter.style.transform='scaleX('+v+')';return}if(['--section-progress','--descent-progress'].includes(k))return;return orig.call(this,k,v,q)};")
                    if name=='network':
                        cdp.send('Network.enable');cdp.send('Network.emulateNetworkConditions',{'offline':False,'latency':150,'downloadThroughput':200000,'uploadThroughput':95000,'connectionType':'cellular4g'})
                        cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
                        ctx.add_init_script("""window.qaLoAF=[];if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'))new PerformanceObserver(l=>window.qaLoAF.push(...l.getEntries().map(e=>[Math.round(e.startTime),Math.round(e.duration),e.scripts.map(s=>[s.sourceURL.split('/').pop(),s.sourceFunctionName,s.invoker,Math.round(s.duration)])]))).observe({type:'long-animation-frame',buffered:true});""")
                        cdp.send('Profiler.enable');cdp.send('Profiler.start')
                    p.goto(url,wait_until='domcontentloaded',timeout=30000);p.evaluate('document.fonts.ready');p.wait_for_timeout(700)
                    if name not in motionCases and name not in ('network','motion4x','handoff320','handoff393','handoff1440'):
                        for container,mount in [('#nexus-demo','.nx-window'),('#bridge-demo','.ob-shell')]:
                            if not p.locator(mount).count():
                                scroll(p,container,-80);p.locator(mount).wait_for(timeout=18000)
                    if name in ['mobile','desktop']:item['contrast']=bgcheck(p);print('contrast',name,len(item['contrast']['underMedian']),flush=True)
                    elif name=='network':
                        p.wait_for_timeout(500);item['first']=p.evaluate(SRC);item['loaf']=p.evaluate('window.qaLoAF')
                        profile=cdp.send('Profiler.stop')['profile'];nodes={n['id']:n for n in profile['nodes']};h={}
                        for sample,dt in zip(profile.get('samples',[]),profile.get('timeDeltas',[])):
                            f=nodes[sample]['callFrame'];key=(f['url'].split('/')[-1],f['functionName']);h[key]=h.get(key,0)+dt/1000
                        item['topCpu']=[[k[0],k[1],round(t)] for k,t in sorted(h.items(),key=lambda kv:kv[1],reverse=True)[:28]]
                    elif name in motionCases:
                        if name in ('cached4','desktopwarm2','desktoplocalwarm2'):
                            reveal(p);scroll(p,'.bridge-hero');p.wait_for_timeout(700);scroll(p,'#orbit');p.wait_for_timeout(800)
                        if name=='instant4':p.add_style_tag(content='html{scroll-behavior:auto!important}')
                        link=p.locator('.hero-actions a[href="#offlinebridge"]')
                        link.focus();p.wait_for_timeout(580)
                        p.evaluate('''() => {window.qaTravel={};document.addEventListener('click',e=>{if(!e.target.closest('a[href="#offlinebridge"]'))return;const t0=performance.now(),a=qaTravel;a.t0=t0;a.frames=[];a.before=scrollY;function frame(t){a.frames.push([Math.round(t-t0),Math.round(scrollY)]);if(t-t0<2350)requestAnimationFrame(frame)}requestAnimationFrame(frame)},{once:true,capture:true})}''')
                        cdp.send('Profiler.enable');cdp.send('Profiler.start')
                        m1={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
                        p.keyboard.press('Enter');p.wait_for_timeout(2500)
                        m2={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
                        prof=cdp.send('Profiler.stop')['profile'];nd={n['id']:n for n in prof['nodes']};hot={}
                        for sample,dt in zip(prof.get('samples',[]),prof.get('timeDeltas',[])):
                            f=nd[sample]['callFrame'];key=(f['url'].split('/')[-1],f['functionName']);hot[key]=hot.get(key,0)+dt/1000
                        item['topCpu']=[[k[0],k[1],round(t)] for k,t in sorted(hot.items(),key=lambda kv:kv[1],reverse=True)[:18]]
                        tr=p.evaluate('qaTravel');fs=tr.get('frames',[]);di=[(z[0]-a[0],z[1]) for a,z in zip(fs,fs[1:]) if a[1]!=z[1]];ds=sorted(i[0] for i in di)
                        item.update({'coarse':p.evaluate("matchMedia('(pointer:coarse)').matches"),'nativeBehavior':p.evaluate('getComputedStyle(document.documentElement).scrollBehavior'),'hash':p.evaluate('location.hash'),'endOffset':p.locator('#offlinebridge').evaluate('e=>Math.round(e.getBoundingClientRect().top)'), 'sampledMovingFrames':len(ds),'spanMs':max([a[0] for a,b in zip(fs,fs[1:]) if a[1]!=b[1]],default=0),'p95Ms':ds[int(.95*len(ds))] if ds else None,'maxMs':max(ds,default=None),'firstFrame':fs[0] if fs else None,
                            'mainThread':{k:round((m2.get(k,0)-m1.get(k,0))*(1000 if k.endswith('Duration') else 1),1) for k in ('TaskDuration','ScriptDuration','RecalcStyleDuration','LayoutDuration','RecalcStyleCount','LayoutCount')},
                            'LoAF':p.evaluate('n=>qaTravelLoAF.filter(x=>x.start>=n-2)',tr.get('t0',0))})
                    elif name=='motion4x':
                        item['cpuEmulation']=4
                        p.evaluate('''() => {window.qaTrail=[];let start=performance.now();window.qaTrailT=start;function frame(t){window.qaTrail.push([Math.round(t-start),Math.round(scrollY)]);if(t-start<5000)requestAnimationFrame(frame);}requestAnimationFrame(frame)}''')
                        t0=p.evaluate('performance.now()');p.locator('.hero-actions a[href="#offlinebridge"]').click();p.wait_for_timeout(2100)
                        item['hash']=p.evaluate('location.hash');item['endOffset']=p.locator('#offlinebridge').evaluate('e=>Math.round(e.getBoundingClientRect().top)')
                        trail=p.evaluate('qaTrail');diff=[(z[0]-a[0],z[1]) for a,z in zip(trail,trail[1:]) if a[1]!=z[1]]
                        ds=sorted(x[0] for x in diff);item['movingFrameCount']=len(ds);item['p95Ms']=ds[int(len(ds)*.95)] if ds else None;item['slowestMovingFrames']=sorted(diff,reverse=True)[:5]
                        item['longTasks']=p.evaluate('n=>qaCounters.long.filter(x=>x[0]>n)',t0)
                    elif name=='history':
                        def pos():return p.evaluate("()=>({y:Math.round(scrollY),viewport:innerHeight,hash:location.hash,target:Math.round(document.querySelector(location.hash||'#orbit').getBoundingClientRect().top),type:performance.getEntriesByType('navigation')[0]?.type})")
                        p.goto(url+'#bridge-sample',wait_until='load');p.wait_for_timeout(2200);item['fresh']=pos()
                        p.mouse.wheel(0,375);p.wait_for_timeout(750);item['userPosition']=pos()
                        p.reload(wait_until='load');p.wait_for_timeout(2100);item['reload']=pos()
                        p.mouse.wheel(0,245);p.wait_for_timeout(600);item['beforeLeaving']=pos()
                        p.goto('about:blank');p.go_back(wait_until='load');p.wait_for_timeout(2000);item['historyBack']=pos()
                    elif name=='resize':
                        for key,width,z in [('rootfont200',1280,2),('WCAGTextSpacing320',320,1)]:
                            p.set_viewport_size({'width':width,'height':800});p.emulate_media(reduced_motion='reduce')
                            css=':root {font-size:'+str(z*100)+'%!important}' if key=='rootfont200' else '* {line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important} p{margin-bottom:2em!important}'
                            st=p.add_style_tag(content=css)
                            p.wait_for_timeout(380);item[key]={'layout':p.evaluate(LAYOUT),'clipped':p.evaluate('''() => {let a=[...document.querySelectorAll('a,button,input,h1,h2,h3,p')];return a.filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2&&['hidden','clip'].includes(getComputedStyle(e).overflowX)).map(e=>[e.tagName,e.className,e.innerText?.slice(0,55),e.clientWidth,e.scrollWidth]);}''')}
                            st.evaluate('s=>s.remove()')
                        pn=p.locator('.site-footer .button');pn.scroll_into_view_if_needed();p.keyboard.press('Tab');pn.focus();p.wait_for_timeout(360)
                        item['lightFocus']=pn.evaluate("e=>({outline:getComputedStyle(e).outlineColor,style:getComputedStyle(e).outlineStyle,offset:getComputedStyle(e).outlineOffset,back:getComputedStyle(e.closest('footer')).backgroundColor})")
                    elif name.startswith('handoff'):
                        # Natural entrance into the first demo. Do not pre-initialize the far-off receiving panel.
                        item['bridgeAtLoad']=bool(p.locator('.ob-shell').count());scroll(p,'.nexus-frame',-75)
                        p.locator('.nx-window').wait_for(timeout=15000);p.locator('[data-star="ridge"]').click();p.wait_for_timeout(350)
                        item['bridgeImmediatelyBeforeCarry']=bool(p.locator('.ob-shell').count());item['beforeCarry']=p.evaluate(FOCUS);item['hashBefore']=p.evaluate('location.hash')
                        carry=p.locator('[data-nx="carry"]');carry.scroll_into_view_if_needed();p.wait_for_timeout(700);carry.focus();p.keyboard.press('Enter')
                        p.wait_for_timeout(1050);item['afterCarry']=p.evaluate(FOCUS);item['hashAfter']=p.evaluate('location.hash');item['files']=p.locator('.ob-toggle:checked').evaluate_all('(a)=>a.map(e=>e.labels[0].innerText)')
                        item['banner']=p.locator('.ob-carry').inner_text(timeout=5000);item['tabAfterCarry']=None
                        p.go_back(wait_until='domcontentloaded');p.wait_for_timeout(750);item['back']={'hash':p.evaluate('location.hash'),'focus':p.evaluate(FOCUS),'record':p.evaluate('Math.round(scrollY)')}
                        p.go_forward(wait_until='domcontentloaded');p.wait_for_timeout(750);item['forward']={'hash':p.evaluate('location.hash'),'focus':p.evaluate(FOCUS)}
                        p.keyboard.press('Tab');p.wait_for_timeout(850);item['tabAfterCarry']=p.evaluate(FOCUS)
                        item['stages']=[]
                        for a in ['offer','accept','toggle','cancel','new']:
                            btn=p.locator('[data-ob-action="'+a+'"]')
                            if not btn.count():continue
                            btn.scroll_into_view_if_needed();p.wait_for_timeout(500);btn.focus();p.wait_for_timeout(300)
                            before=p.evaluate(FOCUS);p.keyboard.press('Enter');p.wait_for_timeout(550)
                            after=p.evaluate(FOCUS);item['stages'].append([a,before,after])
                        item['samePage']=p.url
                    elif name=='interaction':
                        # Navigate at a realistic pace, and wait for actual native smooth scrolling to settle before checking visibility.
                        p.emulate_media(reduced_motion='no-preference');p.locator('.skip-link').focus();item['settled']=[]
                        for _ in range(80):
                            p.keyboard.press('Tab');p.wait_for_timeout(75)
                            f=p.evaluate(FOCUS)
                            if f['blockedBy'] or f['external'] or f['visible']!='1':
                                p.wait_for_timeout(760);f=p.evaluate(FOCUS)
                            item['settled'].append(f)
                            if f['el']=='BODY' or f['cls']=='skip-link':break
                        scroll(p,'.nexus-frame',-70);p.wait_for_timeout(500)
                        p.locator('[data-star="ridge"]').focus();p.keyboard.press('Enter');p.locator('[data-nx="edit"]').focus();p.keyboard.press('Enter')
                        item['editing']=p.evaluate(FOCUS);p.keyboard.type('QA-only note');p.keyboard.press('Escape');item['cancelEdit']=p.evaluate(FOCUS)
                        p.locator('[data-ob-action="offer"]').focus();p.keyboard.press('Enter');item['offerFocus']=p.evaluate(FOCUS)
                        p.locator('[data-ob-action="accept"]').focus();p.keyboard.press('Enter');item['acceptFocus']=p.evaluate(FOCUS)
                        p.locator('[data-ob-action="toggle"]').focus();p.keyboard.press('Space');item['pausedFocus']=p.evaluate(FOCUS)
                        p.locator('[data-ob-action="cancel"]').focus();p.keyboard.press('Enter');item['canceledFocus']=p.evaluate(FOCUS)
                    elif name=='forced':
                        for key,sel in [('hero','#orbit'),('atlas','.nx-chart-wrap'),('bridge','.bridge-frame'),('woodland','.bridge-hero')]:
                            scroll(p,sel,-75);p.wait_for_timeout(400);p.screenshot(path=OUT/f'access-perf-{args.label}-forced-{key}.png')
                        p.add_script_tag(url='/__qa__/axe.min.js');item['axe']=compact_axe(p)
                except Exception as e:
                    import traceback
                    item['error']=traceback.format_exc();print('error',e,flush=True)
                finally:ctx.close();result['sourceAfter']=source_signature();dest.write_text(json.dumps(result,indent=2))
            browser.close()
    finally:urlhandler.shutdown();urlhandler.server_close();dest.write_text(json.dumps(result,indent=2))
if __name__=='__main__':
    sys.exit(more(sys.argv[1:]) if '--extra' in sys.argv[1:] else main())
