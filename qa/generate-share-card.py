#!/usr/bin/env python3
"""Render the original Common Ground social poster. Development only.

Requires Python 3.9+, Playwright for Python, and Chromium. No network access,
npm dependencies, pre-rendered art or user data are used. Set CHROME_BIN to
an executable if system Chromium is not on PATH.
"""
from __future__ import annotations

import base64
import math
import os
from pathlib import Path
import random
import shutil

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
W, H = 1200, 630


def num(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".")


def path(points: list[tuple[float, float]], close: bool = False) -> str:
    return "M" + " ".join(f"{num(x)},{num(y)}" for x, y in points) + ("Z" if close else "")


def interp(x: float, stops: list[tuple[float, float]]) -> float:
    if x <= stops[0][0]:
        return stops[0][1]
    for (a, ya), (b, yb) in zip(stops, stops[1:]):
        if x <= b:
            t = (x - a) / (b - a)
            return ya * (1 - t) + yb * t
    return stops[-1][1]


def terrain(stops: list[tuple[float, float]], amp: float, seed: int) -> list[tuple[float, float]]:
    rng = random.Random(seed)
    waves = [(rng.uniform(0, 6.283), 0.0132, 0.54),
             (rng.uniform(0, 6.283), 0.0350, 0.28),
             (rng.uniform(0, 6.283), 0.0870, 0.12)]
    result = []
    for x in range(-8, W + 12, 4):
        noise = sum(math.sin(x * freq + phase) * weight for phase, freq, weight in waves)
        y = interp(x, stops) + amp * (noise + 0.16 * rng.uniform(-1, 1))
        result.append((x, y))
    return result


def pine(x: float, y: float, height: float, rng: random.Random) -> str:
    """A small asymmetrical engraved conifer, not a repeated symbol."""
    w = height * rng.uniform(0.15, 0.235)
    tilt = rng.uniform(-0.075, 0.075) * height
    top_x, top_y = x + tilt, y - height
    points = [(top_x, top_y)]
    branch_count = max(5, min(12, round(height / 6)))
    for side in (1, -1):
        arm = []
        for j in range(1, branch_count + 1):
            f = j / (branch_count + 1)
            at = top_x - tilt * f
            fwidth = (f ** 0.68) * w * rng.uniform(0.74, 1.16)
            drop = rng.uniform(0.02, 0.067) * height
            arm.extend([(at + side * fwidth * 0.35, top_y + height * f - drop),
                        (at + side * fwidth * rng.uniform(.64, .94), top_y + height * f),
                        (at + side * fwidth, top_y + height * f + drop)])
        arm.append((x + side * max(.4, w * .10), y + 1))
        points.extend(arm if side == 1 else reversed(arm))
    return path(points, True)


def poster() -> str:
    rng = random.Random(16603)
    svg = ['''<svg viewBox="0 0 1200 630" width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="sky" x1=".04" y1="0" x2=".92" y2="1" gradientUnits="objectBoundingBox">
    <stop stop-color="#090c12"/><stop offset=".45" stop-color="#101a22"/><stop offset=".75" stop-color="#334b50"/><stop offset="1" stop-color="#7b8d7f"/>
  </linearGradient>
  <radialGradient id="mist" cx=".84" cy=".71" r=".7"><stop stop-color="#bebd9d" stop-opacity=".56"/><stop offset=".34" stop-color="#91a89d" stop-opacity=".2"/><stop offset=".85" stop-color="#799b97" stop-opacity="0"/></radialGradient>
  <radialGradient id="ember"><stop stop-color="#ffebb9" stop-opacity=".85"/><stop offset=".14" stop-color="#f4dcad" stop-opacity=".47"/><stop offset=".45" stop-color="#d8b273" stop-opacity=".2"/><stop offset="1" stop-color="#ccb387" stop-opacity="0"/></radialGradient>
  <linearGradient id="left" x1="0" x2="1"><stop stop-color="#080f13" stop-opacity=".92"/><stop offset=".35" stop-color="#0b1216" stop-opacity=".78"/><stop offset=".52" stop-color="#0b1418" stop-opacity=".35"/><stop offset=".72" stop-color="#111c20" stop-opacity="0"/></linearGradient>
  <linearGradient id="gorge" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#6b8273"/><stop offset="1" stop-color="#3a6257"/></linearGradient>
  <pattern id="press" width="120" height="120" patternUnits="userSpaceOnUse"><filter id="grain" x="0%" y="0%" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".71" numOctaves="3" seed="17" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="120" height="120" filter="url(#grain)" opacity=".35"/></pattern>
</defs>
<rect width="1200" height="630" fill="url(#sky)"/><rect width="1200" height="630" fill="url(#mist)"/>''']
    # Fine, sparsely populated sky with extra glints near the calibrated orbit.
    for _ in range(330):
        x, y = rng.uniform(0, W), rng.uniform(0, 500)
        attenuation = (0.68 if x < 580 else 1.0) * (1 - 0.76 * (y / 500) ** 2)
        alpha = rng.uniform(.22, .84) * attenuation
        rad = .28 + rng.random() ** 4 * .95
        svg.append(f'<circle cx="{num(x)}" cy="{num(y)}" r="{num(rad)}" fill="#ebeadd" opacity="{num(alpha)}"/>')
    svg.append('''<g transform="translate(0 25)"><g transform="rotate(-24 921 183)" fill="none" stroke="#c2d1c9">
      <ellipse cx="919" cy="178" rx="246" ry="85" stroke-width=".8" opacity=".34"/>
      <path d="M674 178a246 85 0 0 1 430-57" stroke="#f0eee0" stroke-width="1.1" opacity=".43"/>
      <ellipse cx="919" cy="178" rx="191" ry="104" stroke-width=".75" opacity=".17"/>
      <ellipse cx="919" cy="178" rx="263" ry="107" stroke-width=".5" opacity=".19" stroke-dasharray="1 8"/>
    </g>
    <path d="M686 249 749 203 812 215 886 142 971 162 1038 116 1128 141 M749 203 733 140 M812 215 858 266 942 219 971 162 M1038 116 1025 83" fill="none" stroke="#ced5c9" stroke-width=".85" opacity=".46"/>
    <path d="M858 266 906 299 942 219 M971 162 1039 207 1128 141" fill="none" stroke="#ced5c9" stroke-width=".85" opacity=".18"/>''')
    nodes = [(686,249,1.8), (749,203,2.2), (812,215,2.2), (886,142,3.0),
             (971,162,2.4), (1038,116,2.1), (1128,141,1.7), (733,140,1.3),
             (858,266,1.9), (942,219,1.5), (1025,83,1.3), (906,299,1.0), (1039,207,1.1)]
    for x, y, r in nodes:
        svg.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#ececdc"/>')
    # A single brass registration star, reprised in the footbridge handrail.
    svg.append('''<g transform="translate(886 142)"><circle r="33" fill="url(#ember)"/>
      <circle r="12" fill="none" stroke="#cdbb90" stroke-width=".7" opacity=".61"/>
      <path d="M-20 0 -3.3 -1.2 0 -18 1.15 -2 20 0 2.3 1.35 0 18 -1.1 2.4Z" fill="#ead6ad" opacity=".93"/>
      <circle r="2.5" fill="#fff9dd"/></g></g>''')
    # Draw the far ridges; each layer has its own spatial frequency and silhouettes.
    ridges = [
        ([(0,470),(170,439),(290,446),(410,419),(525,441),(628,399),(721,414),(808,376),(910,394),(1017,348),(1128,362),(1200,317)],16,19,"#607570",.83,.18,9),
        ([(0,498),(190,451),(298,466),(470,445),(577,455),(666,430),(770,457),(845,442),(948,407),(1037,410),(1120,367),(1200,357)],17,21,"#4e6961",.96,.38,14),
        ([(0,498),(190,471),(296,495),(446,459),(569,486),(664,464),(765,489),(846,476),(970,442),(1049,429),(1117,399),(1200,392)],18,28,"#344f49",1,.58,20)
    ]
    for stops, amp, seed, color, opacity, tree_density, tallest in ridges:
        ls = terrain(stops, amp, seed)
        floor = [*ls, (1212, 636), (-8,636)]
        svg.append(f'<g fill="{color}" opacity="{opacity}"><path d="{path(floor, True)}"/>')
        for x in range(0, 1200, 3):
            if rng.random() < tree_density:
                xx = x + rng.uniform(-3,3); y = interp(xx, ls)
                h = rng.uniform(.18,1) * tallest
                svg.append(f'<path d="{pine(xx, y+1, h, rng)}"/>')
        svg.append("</g>")
    # Water winds through a cut in the foreground bluffs.
    svg.append('''<path d="M766 507Q895 465 1000 449L1110 433 1205 405 1205 637H640Z" fill="url(#gorge)"/>''')
    for _ in range(156):
        yy = rng.uniform(447,645)
        xx = 1020 - (yy-447)*1.29 + math.sin(yy*.048)*16 + rng.uniform(-64,64)
        length = rng.uniform(2,19) * (1 + (yy-447)/280)
        svg.append(f'<path d="M{num(xx)} {num(yy)}q{num(length*.4)} -1 {num(length)} -.3" stroke="#bfd0b2" stroke-width="{num(rng.uniform(.38,1.1))}" opacity="{num(rng.uniform(.13,.48))}"/>')
    left = terrain([(0,490),(142,493),(288,474),(422,489),(536,484),(623,497),(691,519),(738,528),(765,556),(780,584),(801,638)],9,91)
    right = terrain([(800,657),(833,629),(853,590),(909,542),(950,486),(1008,453),(1057,429),(1103,420),(1151,415),(1200,397)],8,136)
    left = [(x,y) for x,y in left if x <= 804]
    right = [(x,y) for x,y in right if x >= 796]
    banks = [(left, "#203d35", 0), (right, "#213e34", 1)]
    for stops,color,n in banks:
        floor = [*stops, (stops[-1][0], 675), (stops[0][0],675)]
        d = path(floor, True)
        svg.append(f'<defs><clipPath id="bank{n}"><path d="{d}"/></clipPath></defs><path d="{d}" fill="{color}"/>')
        # Topographic engraving follows the slope; all marks stay on the land.
        svg.append(f'<g clip-path="url(#bank{n})" fill="none" stroke="#a0ae83" stroke-width=".65">')
        for k in range(1,25):
            xx = stops[0][0] + rng.randint(0,28)
            while xx < stops[-1][0]:
                run = rng.uniform(20,110)
                pts = []
                for j in range(0, math.ceil(run), 4):
                    at = xx + j
                    yy = interp(at, stops) + k*5.8 + 1.85*math.sin(at*.042+k*.64) + ((k/10)**1.4)*math.sin(at*.017)*4
                    pts.append((at,yy))
                if len(pts)>1:
                    svg.append(f'<path d="{path(pts)}" opacity="{num(rng.uniform(.075,.22))}"/>')
                xx += run+rng.uniform(7,51)
        svg.append('</g>')
        # Leave the bridge's anchor clear; cluster trees, giving odd shapes room.
        for i in range(160):
            xx = rng.uniform(stops[0][0], stops[-1][0]); yy=interp(xx,stops)
            if (n==0 and xx>683) or (n==1 and xx<1080):
                continue
            available = .5+.45*math.sin(xx*.063)
            if rng.random()>available: continue
            ht = rng.uniform(8,39)*(1.1 if n else .9)
            svg.append(f'<path d="{pine(xx,yy+1,ht,rng)}" fill="{color}"/>')
    # An original near-to-far footbridge: curved sagging deck, taper, cables,
    # timber towers and fine cross ties. Every section shares the same projection.
    def project(t, side=0, level=0):
        w = 13.5*(1-t)+5.5*t
        return (708 + (1056-708)*t + side*w*.29,
                520+(429-520)*t+13*4*t*(1-t)+side*w*.40-level)
    ts=[i/64 for i in range(65)]
    def rail(t): return 29*(1-t)+15*t - 8*4*t*(1-t)
    def upper(t): return 45*(1-t)+24*t - 18*4*t*(1-t)
    def points(side, z):
        return [project(t,side,z(t) if callable(z) else z) for t in ts]
    deck=points(1,0)+list(reversed(points(-1,0)))
    svg.append(f'<path d="{path(deck,True)}" fill="#9b8660" stroke="#293e34" stroke-width="2"/>')
    for i in range(36):
        t=i/35
        a=project(t,-1); b=project(t,1)
        svg.append(f'<path d="{path([a,b])}" stroke="#493f2e" stroke-width="{num(1.1-t*.55)}"/>')
    for side in (-1,1):
        svg.append(f'<path d="{path(points(side,0))}" fill="none" stroke="#d7c494" stroke-width=".95"/>')
        for i in range(12):
            t=i/11
            a=project(t,side); b=project(t,side,rail(t))
            svg.append(f'<path d="{path([a,b])}" fill="none" stroke="#a5956c" stroke-width="{num(1.7-.9*t)}"/>')
        svg.append(f'<path d="{path(points(side,rail))}" fill="none" stroke="#d3c39a" stroke-width="1.35"/>')
        svg.append(f'<path d="{path(points(side,upper))}" fill="none" stroke="#a99d78" stroke-width=".9"/>')
        for t in (0,1):
            a=project(t,side,-4); b=project(t,side,upper(t)+3)
            svg.append(f'<path d="{path([a,b])}" stroke="#574937" stroke-width="{num(4.5-1.65*t)}"/><path d="{path([b,project(t,side,upper(t)-2)])}" stroke="#c7b388" stroke-width="1.8"/>')
    for t in (0,1):
        a,b=project(t,-1,upper(t)),project(t,1,upper(t))
        svg.append(f'<path d="{path([a,b])}" stroke="#aa926e" stroke-width="2.5"/>')
    # Near edge: a few foreground trees at actual relative scales, not repeated stamps.
    for side, placements in [('r',[(1143,473,68),(1174,476,101),(1199,450,114),(1131,475,40),(1171,470,48)]),
                             ('l',[(485,566,53),(512,558,70),(548,566,46),(643,545,36),(661,547,50)])]:
        for x,y,h in placements:
            svg.append(f'<path d="{pine(x,y,h,rng)}" fill="#182f29"/>')
    svg += ['<rect width="1200" height="630" fill="url(#left)"/>',
            '<rect width="1200" height="630" fill="url(#press)" opacity=".16" style="mix-blend-mode:soft-light"/>',
            '</svg>']
    return "".join(svg)


def page_html() -> str:
    def face(family, file):
        content=base64.b64encode((ROOT/"assets"/"fonts"/file).read_bytes()).decode("ascii")
        return "@font-face{font-family:'%s';src:url(data:font/woff2;base64,%s) format('woff2');font-style:normal;font-display:block}"%(family,content)
    fonts = "".join([face("Instrument","serif.woff2"),face("Inter","inter.woff2"),face("Plex","mono.woff2")])
    return """<!doctype html><html lang="en"><meta charset="utf-8"><style>""" + fonts + """
      *{box-sizing:border-box}html,body{width:1200px;height:630px;overflow:hidden;margin:0;background:#0b0e13}
      body{position:relative;color:#f0eee5;font-family:Inter,sans-serif}
      #art{position:absolute;inset:0}#art svg{display:block}
      .brand{position:absolute;left:64px;top:52px;display:flex;align-items:center;gap:10px;font-size:22px;letter-spacing:-.052em;font-weight:600}
      .brand b{color:#cbaa72;font-weight:inherit}.brand svg{width:34px;height:34px}
      .folio{position:absolute;right:64px;top:64px;display:flex;align-items:center;gap:15px;
        color:#d0d4c5;font:12px/1 Plex,monospace;letter-spacing:.14em}
      .folio i{display:inline-block;width:39px;height:1px;background:#bec8b4;opacity:.7}
      .title{position:absolute;left:65px;top:158px;margin:0;font:normal 124px/.86 Instrument,Georgia,serif;letter-spacing:-.035em}
      .title span{display:block;margin-top:4px;color:#d7d4c5;font-style:italic}
      .caption{position:absolute;left:72px;top:424px;display:flex;align-items:baseline;gap:10px;font:500 25px/1.3 Inter,sans-serif;color:#ecece2;letter-spacing:-.04em}
      .amp{font:italic 28px/1 Instrument,Georgia,serif;color:#c5af83}
      .projects{position:absolute;left:72px;bottom:56px;display:flex;align-items:center;gap:17px;color:#d4d9c9;font:12px/1 Plex,monospace;letter-spacing:.1em}
      .projects i{width:26px;height:1px;background:#8f9d8b;display:block}.projects i:after{content:"";display:block;width:4px;height:4px;transform:translate(12px,-1.5px) rotate(45deg);background:#cfad74}
      </style><body><div id="art">""" + poster() + """</div>
      <div class="brand"><svg viewBox="0 0 48 48" width="34" height="34" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="24" cy="24" r="19" stroke="#e8e7d8" opacity=".46"/><circle cx="24" cy="24" r="11.5" stroke="#e8e7d8" opacity=".72"/>
      <path d="M4 33 43 16" stroke="#e8e7d8" stroke-width="1.65"/><circle cx="34" cy="20" r="3.3" fill="#cba970"/></svg>
      <div>geminert6<b>.</b></div></div>
      <div class="folio">FIELD ATLAS <i></i> 01 / 03</div>
      <h1 class="title">From orbit<span>to underfoot.</span></h1>
      <div class="caption">NEXUS <span class="amp">·</span> OfflineBridge <span class="amp">·</span> CUT</div>
      <div class="projects">COMMON GROUND <i></i> OPEN-SOURCE SOFTWARE</div></body></html>"""


def main() -> None:
    output = ROOT / "assets" / "share-card.png"
    executable = os.environ.get("CHROME_BIN") or shutil.which("chromium") or shutil.which("google-chrome")
    options = {"executable_path": executable} if executable else {}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, **options)
        page = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        page.set_content(page_html(), wait_until="load")
        page.evaluate("document.fonts.ready")
        if not page.evaluate("['Instrument','Plex','Inter'].every(f=>document.fonts.check('22px '+f))"):
            raise RuntimeError("Poster fonts did not load")
        page.screenshot(path=str(output), type="png", omit_background=False)
        browser.close()
    print(f"{output.name}: {W} × {H}, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
