#!/usr/bin/env python3
"""Deterministically inline canonical local styles for resilient first paint."""
import argparse
from pathlib import Path
import re
ROOT=Path(__file__).resolve().parents[1]
BEGIN='<!-- BEGIN GENERATED INLINE CSS -->'
END='<!-- END GENERATED INLINE CSS -->'
p=argparse.ArgumentParser();p.add_argument('--check',action='store_true');a=p.parse_args()
for page,css_files,asset_base in [('index.html',['site.css','nexus-demo.css','bridge-demo.css','cut-showcase.css'],'assets/'),('404.html',['site.css'],'/assets/')]:
    path=ROOT/page;source=path.read_text()
    text=[]
    for name in css_files:
        css=(ROOT/'css'/name).read_text().replace('../assets/',asset_base)
        if '</style' in css.lower():raise ValueError('Unexpected style end in '+name)
        text.append('/* Canonical: css/'+name+' */\n'+css)
    generated=BEGIN+'\n<style id="portfolio-inline-css">\n'+'\n'.join(text)+'</style>\n'+END
    updated,n=re.subn(re.escape(BEGIN)+r'.*?'+re.escape(END),lambda _:generated,source,flags=re.S)
    if n!=1:raise RuntimeError('Missing/ambiguous generated marker in '+page)
    if a.check:
        if updated!=source:raise SystemExit(page+' embedded CSS is stale')
    elif updated!=source:path.write_text(updated)
print('Embedded portfolio styles match canonical local CSS.')
