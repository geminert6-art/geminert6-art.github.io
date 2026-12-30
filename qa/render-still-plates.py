#!/usr/bin/env python3
"""Export the site's original procedural canvases for the no-script presentation.

Uses the same renderers as the actual site, in a fresh reduced-motion browser.
No third-party assets, personal data or network access outside loopback.
Requires Python Playwright and Chromium; set CHROME_BIN if needed.
"""
import base64
import functools
import http.server
import os
from pathlib import Path
import shutil
import socketserver
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets'/'plates'
OUT.mkdir(parents=True, exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

with socketserver.TCPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT))) as srv:
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{srv.server_address[1]}/'
    with sync_playwright() as p:
        executable=os.environ.get('CHROME_BIN') or shutil.which('chromium')
        opts={'executable_path':executable} if executable else {}
        browser=p.chromium.launch(**opts,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        for form,width,height in [('wide',1440,900),('tall',393,852)]:
            ctx=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce',device_scale_factor=1,has_touch=form=='tall',is_mobile=form=='tall')
            page=ctx.new_page()
            page.goto(url,wait_until='networkidle')
            for scene,selector,ready in [
                ('orbit','#space-canvas',None),
                ('descent','#descent-canvas','canvas[data-descent-ready="true"]'),
                ('woodland','#woodland-canvas','canvas[data-woodland-ready="true"]')]:
                page.locator(selector).evaluate('(el)=>el.parentElement.scrollIntoView({block:"start"})')
                if ready: page.locator(ready).wait_for(timeout=15000)
                else: page.wait_for_timeout(2200)
                result=page.locator(selector).evaluate("(c)=>({w:c.width,h:c.height,data:c.toDataURL('image/webp',.84)})")
                assert result['w']>100 and result['h']>100 and result['data'].startswith('data:image/webp;base64,')
                file=OUT/f'{scene}-{form}.webp'
                file.write_bytes(base64.b64decode(result['data'].split(',',1)[1]))
                print(file.name,result['w'],result['h'],file.stat().st_size,flush=True)
            ctx.close()
        browser.close()
    srv.shutdown()
