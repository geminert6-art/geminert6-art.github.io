/**
 * A small original natural-history plate: a hanging footbridge over a fir gorge.
 * Everything in the picture is drawn locally, from seeded paths. The geography
 * and paper grain are painted once per size. Only the moving light and three
 * small patches of water are touched while the plate is on screen.
 */
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const curve = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));
const noop = () => {};
const emptyHandle = () => ({ setProgress: noop, setActive: noop, resize: noop, destroy: noop });

function random(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed);
    n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n;
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}
function hash(x, seed) {
  let n = Math.imul((x | 0) ^ seed, 1597334677);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function noise(x, seed = 0) {
  const i = Math.floor(x);
  return mix(hash(i, seed), hash(i + 1, seed), ease(x - i)) * 2 - 1;
}
function interpolated(stops, t, column = 1, smoothing = 0.25) {
  if (t <= stops[0][0]) return stops[0][column];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i];
      const f = (t - a[0]) / (b[0] - a[0]);
      return mix(a[column], b[column], mix(f, ease(f), smoothing));
    }
  }
  return stops[stops.length - 1][column];
}
function surface(doc, w = 1, h = 1) {
  if(!doc || typeof doc.createElement!=='function') return new OffscreenCanvas(w,h);
  const c = doc.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function linear(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}
function line(ctx, pts, stroke, width) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; ++i) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke();
}
function polygon(ctx, pts, color) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; ++i) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
}

/* Each fir has a distinct taper, trunk lean and asymmetrical boughs. A few
 * silhouettes at the foreground carry lit boughs; distant ones read as texture. */
// A scanline representation of the hillside is enough to plant trees without
// synchronizing browser Canvas/GPU state for every candidate trunk position.
function occupancy(poly, h) {
  const pitch=1.35, bins=Array.from({length:Math.ceil(h*1.21/pitch)+3},()=>[]);
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=poly[(i+1)%poly.length];
    if(a[1]===b[1])continue;
    const lo=Math.max(0,Math.ceil(Math.min(a[1],b[1])/pitch)),
          hi=Math.min(bins.length,Math.ceil(Math.max(a[1],b[1])/pitch));
    for(let j=lo;j<hi;j++) bins[j].push(mix(a[0],b[0],(j*pitch-a[1])/(b[1]-a[1])));
  }
  for(const row of bins) if(row.length>1)row.sort((a,b)=>a-b);
  return (x,y)=>{
    const row=bins[Math.round(y/pitch)];
    if(!row)return false;
    for(let i=0;i+1<row.length;i+=2)if(x>=row[i] && x<=row[i+1])return true;
    return false;
  };
}
const firVocabulary = new Map();
function firShape(seed, levels) {
  const variant = (seed >>> 0) % 19, key = variant + levels * 19;
  if (firVocabulary.has(key)) return firVocabulary.get(key);
  const r = random(401 + variant * 317 + levels * 7);
  const rad = mix(.135, .211, r()), lean = (r() - .46) * .13;
  const trunk = mix(.07, .16, r()), body = 1 - trunk;
  const spine = t => lean * (1 - t) * (1 - t);
  const ink = new Path2D(), lit = new Path2D(), sides = [];
  for (const sign of [-1, 1]) {
    const side = [];
    for (let j = 1; j <= levels; j++) {
      const t = j / levels, c = spine(t), y = -1 + body * t, band = body / levels;
      const rr = rad * Math.pow(t, .82) * (1-.1*t) * mix(.75,1.19,r());
      side.push([c+sign*rr*.31,y-band*.84],[c+sign*rr*.7,y-band*mix(.10,.40,r())],
        [c+sign*rr*.88,y-band*mix(.08,.26,r())],[c+sign*rr,y-band*mix(-.10,.12,r())],
        [c+sign*rr*.50,y-band*.14]);
      if(sign>0 && j>1 && (r()>.22)) {
        lit.moveTo(c+.003,y-band*.67);
        lit.quadraticCurveTo(c+rr*.28,y-band*.27,c+rr*.70,y-band*.18);
      }
    }
    sides.push(side);
  }
  ink.moveTo(lean,-1);
  for(const p of sides[0]) ink.lineTo(p[0],p[1]);
  ink.lineTo(0,-trunk+.011);
  for(let i=sides[1].length-1;i>=0;i--) ink.lineTo(sides[1][i][0],sides[1][i][1]);
  ink.closePath();
  ink.moveTo(-.007,-trunk-.07);ink.lineTo(.007,-trunk-.07);
  ink.lineTo(.010,.003);ink.lineTo(-.008,.003);ink.closePath();
  const shape={ink,lit};firVocabulary.set(key,shape);return shape;
}
const firStrips = new WeakMap();
const treeCellW = 49, treeCellH = 96, treeInkH = 88, treeVariants = 15;
function firStrip(doc, color) {
  let library = firStrips.get(doc);
  if(!library){ library = new Map(); firStrips.set(doc,library); }
  if(library.has(color)) return library.get(color);
  // Original silhouettes are printed once to a small strip and stamped. This
  // avoids rerasterizing thousands of needle edges when the viewport changes.
  const strip=surface(doc,treeCellW*treeVariants,treeCellH);
  const c=strip.getContext('2d');
  for(let i=0;i<treeVariants;i++){
    const {ink,lit}=firShape(17*i+3,11);
    c.setTransform(treeInkH,0,0,treeInkH,i*treeCellW+treeCellW/2,treeCellH-3);
    c.fillStyle=color;c.fill(ink);
    c.lineWidth=.007;c.strokeStyle='rgba(202,212,169,.17)';c.stroke(lit);
  }
  library.set(color,strip); return strip;
}
function fir(ctx,x,y,h,seed,color,details=false) {
  if(h<=0)return;
  if(h>=73 && details) {
    const {ink,lit}=firShape(seed,12);
    ctx.save();ctx.translate(x,y);ctx.scale(h,h);ctx.fillStyle=color;ctx.fill(ink);
    ctx.lineWidth=.008;ctx.strokeStyle='rgba(208,215,171,.22)';ctx.stroke(lit);ctx.restore();
    return;
  }
  const atlas=firStrip(ctx.canvas.ownerDocument || globalThis,color), i=(seed>>>0)%treeVariants, sc=h/treeInkH;
  ctx.drawImage(atlas,i*treeCellW,0,treeCellW,treeCellH,x-treeCellW*.5*sc,y-(treeCellH-3)*sc,treeCellW*sc,treeCellH*sc);
}
function alder(ctx,x,y,h,seed,color) {
  const r=random(seed), lean=(r()-.55)*h*.11;
  ctx.save();ctx.lineCap='round';
  const twig='rgba(105,111,86,.88)';
  line(ctx,[[x,y],[x+lean*.25,y-h*.25],[x+lean,y-h*.85]],twig,h*.023);
  for(let b=0;b<5;b++){
    const f=b/5,cx=x+(b%2?1:-1)*h*(1-f)*mix(.11,.20,r())+lean,
      cy=y-h*(.55+f*.36),rx=h*mix(.10,.14,r()),ry=rx*mix(1.07,1.5,r());
    line(ctx,[[x+lean*.35,y-h*(.26+f*.36)],[cx,cy]],twig,h*(.013-.006*f));
    ctx.beginPath();const a0=r()*6.28;
    for(let j=0;j<16;j++){
      const a=a0+2*Math.PI*j/16, q=mix(.78,1.08,r()), px=cx+Math.cos(a)*rx*q,py=cy+Math.sin(a)*ry*q;
      if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
    ctx.fillStyle='rgba(198,198,137,'+(.13+.07*r())+')';ctx.fill();
    ctx.beginPath();ctx.moveTo(cx-rx*.13,cy-ry*.43);
    ctx.quadraticCurveTo(cx+rx*.29,cy-ry*.73,cx+rx*.45,cy-ry*.47);
    ctx.lineWidth=.7;ctx.strokeStyle='rgba(219,217,158,.26)';ctx.stroke();
  }
  ctx.restore();
}
function snag(ctx,x,y,h,seed) {
  const r=random(seed), slant=(r()-.42)*h*.16;
  const c='rgba(107,110,85,.94)';
  ctx.save();ctx.lineCap='round';
  line(ctx,[[x,y],[x-.014*h,y-.33*h],[x+.016*h+slant*.4,y-h*.66],[x+slant,y-h*.86],[x+slant*1.18,y-h]],c,.022*h);
  for(let j=0;j<7;j++){
    const t=.2+.092*j,s=j%2?1:-1,stem=x+slant*t*t,yy=y-h*t,l=h*(1-t)*mix(.17,.31,r());
    line(ctx,[[stem,yy],[stem+s*l*.48,yy-h*.022],[stem+s*l,yy-l*.58]],c,(1-t)*h*.016);
    if(j%3===0) line(ctx,[[stem+s*l*.48,yy-h*.022],[stem+s*l*.55,yy-l*.47]],c,h*.006);
  }
  ctx.restore();
}
function mountain(ctx, w, h, stops, conf) {
  const { seed, color, foot, roughness, trees = 0, cut = false } = conf;
  const ry = n => (interpolated(stops, n, 1, 0.26)
      + roughness * (noise(n * 28, seed) * 0.67 + noise(n * 103, seed + 7) * 0.27
                   + noise(n * 234, seed + 3) * 0.12)) * h;
  const shape = new Path2D(); shape.moveTo(-2, ry(0));
  const step = Math.max(1.1, w / 1150);
  for (let x = 0; x <= w + step; x += step) shape.lineTo(x, ry(x / w));
  shape.lineTo(w + step, h + 2); shape.lineTo(-2, h + 2); shape.closePath();
  ctx.fillStyle = foot ? linear(ctx, 0, h * 0.24, w * 0.08, h * 0.96, [[0, color],[1, foot]]) : color;
  ctx.fill(shape);
  const r = random(seed * 131 + 13);
  if (cut) {
    // Paired lithographic drifts on the lee face, not an outline on every peak.
    ctx.save(); ctx.clip(shape); ctx.lineCap = 'round';
    for (let band = 0; band < 7; band++) {
      const peak = mix(0.23, 0.98, r()), summit = ry(peak);
      const run = w * mix(0.035, 0.105, r()), fall = h * mix(0.08, 0.16, r());
      for (let strand = 0; strand < 11; strand++) {
        const q = r(), bx = peak*w + (q - 0.5) * w * 0.052;
        const by = summit + (1 - q) * h * 0.046 + r()*6;
        ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.bezierCurveTo(bx - run*0.15, by + fall*0.36, bx - run*0.92, by + fall*0.64,
                          bx - run*(0.67+0.28*r()), by + fall*mix(0.7,1.1,r()));
        ctx.lineWidth = mix(0.5, 1.35, r());
        ctx.strokeStyle = r() > 0.37 ? 'rgba(246,244,222,.14)' : 'rgba(59,88,82,.10)';
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  if (trees) {
    const scale = clamp(w / 1000, 0.59, 1.4);
    let x = -15;
    while (x < w + 12) {
      const n = x / w;
      const t = (0.58 + 0.42 * noise(n * 21 + 2, seed)) * mix(0.42, 1.20, r());
      const height = trees * scale * (0.28 + t);
      const base = ry(n) + Math.max(1.1, height * 0.16);
      fir(ctx, x, base, height, Math.floor(r()*1e5), color);
      x += Math.max(1.25, height * mix(0.15, 0.33, r()));
    }
  }
}

/* Width is not a cropped desktop canvas: the river meander and bridge endpoints
 * are recomposed for portrait. The ridgeline remains low in the reading area. */
function geography(w, h) {
  const compact = 1 - curve(0.77, 1.65, w / h);
  const start = mix(0.444, 0.245, compact) * w;
  const span = mix(0.421, 0.565, compact) * w;
  const unit = clamp(Math.min(w / 1010, h / 680), 0.47, 1.24);
  const banks = [
    [0.47,0.808,0.809],[0.506,0.744,0.745],[0.535,0.786,0.797],
    [0.563,0.692,0.749],[0.588,0.714,0.818],[0.618,0.653,0.935],
    [0.646,0.492,0.999],[0.675,0.356,0.978],[0.706,0.168,1.062],
    [0.745,0.004,1.127],[0.770,-0.024,1.127],[0.812,0.038,1.038],
    [0.866,-0.054,0.919],[0.928,-0.344,0.944],[1.015,-0.667,1.178],[1.14,-0.914,1.422],
  ];
  function shore(y, right) {
    const rough = (noise(y * 129, right ? 81 : 42) * 0.0048 +
                   noise(y * 414, right ? 44 : 31) * 0.0019) * curve(0.47, 0.9, y);
    const nearFrame = compact * curve(.757, 1.04, y) * (right ? -.163 : .211) * w;
    return { x: start + span * (interpolated(banks, y, right ? 2 : 1, 0.80) + rough) + nearFrame, y: y * h };
  }
  function lip(y, right) {
    const edge = shore(y, right);
    const outcrop = .68 + .28*noise(y*19,right?12:91) + .16*noise(y*38,right?24:114);
    const rock = outcrop * (right ? 0.053 : 0.059) * (1 - .25*compact) * curve(0.50, 0.74, y)
      * (0.77 + 0.23 * noise(y*16, right ? 63 : 54)) * h
      + h * 0.003 * curve(0.465, 0.56, y);
    return { x: edge.x + (right ? 1 : -1) * rock * 0.33, y: edge.y - rock };
  }
  const a = lip(0.755, false), b = lip(0.644, true);
  a.x -= 4.1*unit; b.x += 4.2*unit;
  const deck = t => ({
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t) + (0.0148 * h + (b.x - a.x) * 0.008) * (4*t*(1-t)),
  });
  const depth = t => mix(9.8, 4.6, t) * unit;
  const rail = t => mix(20,12.5,t)*unit;
  const crown = t => mix(48,32,t)*unit;
  const cable = t => {
    const p=deck(t);
    const sag = Math.sin(Math.PI*t);
    return {x:p.x, y:p.y - mix(crown(t),rail(t)+2.3*unit,sag)};
  };
  return {w,h,compact,unit,shore,lip,a,b,deck,depth,rail,crown,cable};
}

function waterAndRock(ctx, geo) {
  const {w,h,shore,lip,unit} = geo;
  const right = [], left = [];
  const rows = 230;
  for (let i=0;i<=rows;i++) {
    const yy=mix(0.52,1.14,i/rows); right.push(shore(yy,true)); left.push(shore(yy,false));
  }
  const surface = new Path2D(); surface.moveTo(left[0].x, left[0].y);
  for (const p of left) surface.lineTo(p.x,p.y);
  for (let i=right.length-1;i>=0;i--) surface.lineTo(right[i].x,right[i].y);
  surface.closePath();
  ctx.fillStyle = linear(ctx,0,h*.50,0,h*1.02,
    [[0,'#c6cab0'],[.22,'#c4c9ad'],[.48,'#acbfaa'],[1,'#6d978d']]);
  ctx.fill(surface);
  ctx.save(); ctx.clip(surface);
  const r = random(723);
  // Broken, uneven reflections follow three separate water currents; dark
  // undercut banks and a pale central reflection read as water before detail.
  for(let band=0;band<5;band++) {
    const ribbon=new Path2D(), outer=[],inner=[];
    for(let j=0;j<=135;j++){
      const row=mix(.519,1.06,j/135), l=shore(row,false), b=shore(row,true);
      const t=.09+band*.175+.055*noise(row*9+band,52), wd=.022+.02*noise(row*12,72+band);
      outer.push([mix(l.x,b.x,t-wd),row*h]);inner.push([mix(l.x,b.x,t+wd),row*h]);
    }
    ribbon.moveTo(outer[0][0],outer[0][1]);for(const p of outer)ribbon.lineTo(p[0],p[1]);
    for(let k=inner.length-1;k>=0;k--)ribbon.lineTo(inner[k][0],inner[k][1]);
    ribbon.closePath();ctx.fillStyle=band%2?'rgba(77,113,99,.048)':'rgba(248,238,192,.081)';ctx.fill(ribbon);
  }
  for (let i=0;i<470;i++) {
    const y=mix(.522,1.01,r()), l=shore(y,false), rr=shore(y,true);
    const band=(i%5)*.175+.095+.05*noise(y*10+(i%5),84);
    const at=clamp(band+(r()-.5)*mix(.035,.24,r()),.008,.99);
    const x=mix(l.x,rr.x,at), width=(rr.x-l.x)*Math.pow(r(),2.4)*.108 + 1.2;
    const fraction=curve(.51,1.02,y), pale = r()>.40;
    ctx.beginPath(); ctx.moveTo(x-width*.4,y*h);
    ctx.bezierCurveTo(x-width*.14,y*h-.42*unit,x+width*.18,y*h+.4*unit,x+width*.6,y*h-.65*unit*fraction);
    ctx.lineWidth=(.28+fraction*.65)*unit;
    ctx.strokeStyle = pale ? 'rgba(245,242,206,.34)' : 'rgba(44,86,76,.15)';
    ctx.stroke();
  }
  // Three river stones break the reflection. They are drawn from bank geometry
  // so portrait and desktop share the same small marks at different scale.
  for(const [row,across,size] of [[.797,.19,5.1],[.803,.215,2.4],[.864,.78,6.8],[.873,.802,2.3],[.940,.34,4.7]]) {
    const l=shore(row,false),b=shore(row,true),x=mix(l.x,b.x,across),y=row*h,q=size*unit;
    ellipse(ctx,x+q*.12,y+q*.32,q*1.65,q*.21,'rgba(51,85,72,.20)');
    polygon(ctx,[[x-q,y+.2*q],[x-q*.57,y-.42*q],[x+q*.22,y-.67*q],[x+q*.81,y-.24*q],[x+q,y+.24*q]],'#768c77');
    polygon(ctx,[[x-q*.57,y-.42*q],[x+q*.22,y-.67*q],[x+q*.81,y-.24*q],[x+q*.18,y-.10*q]],'#9ea88a');
    ctx.beginPath();ctx.moveTo(x-q*2.6,y+q*.29);ctx.quadraticCurveTo(x-q*.26,y+q*.63,x+q*1.7,y+q*.30);
    ctx.lineWidth=.55*unit;ctx.strokeStyle='rgba(238,232,199,.76)';ctx.stroke();
  }
  ctx.restore();

  [false,true].forEach(side => {
    const cliff = new Path2D();
    const l0=lip(.52,side); cliff.moveTo(l0.x,l0.y);
    for (let i=0;i<=rows;i++) {
      const y=mix(.52,1.14,i/rows), p=lip(y,side); cliff.lineTo(p.x,p.y);
    }
    const edge=side?right:left;
    for (let i=edge.length-1;i>=0;i--) cliff.lineTo(edge[i].x,edge[i].y);
    cliff.closePath();
    ctx.fillStyle = linear(ctx,0,h*.48,0,h, side
      ? [[0,'#afbc9f'],[.5,'#7f9782'],[1,'#496c60']]
      : [[0,'#c7c9a8'],[.5,'#a2ad8c'],[1,'#7b957d']]);
    ctx.fill(cliff);
    ctx.save(); ctx.clip(cliff);
    const seed=random(side?981:205);
    // Fracture bands are tied to the cliff geometry, not a screen-space pattern.
    for (let i=0;i<110;i++) {
      const anchor=mix(.482,1.09,seed()), q=seed(), length=mix(.01,.09,seed());
      ctx.beginPath();
      for(let j=0;j<9;j++) {
        const row=anchor+length*j/8, top=lip(row,side), foot=shore(row,side);
        const f=clamp(q+(noise(j*.58, i+42)*.066)+j*.004,0,1);
        const xx=mix(top.x,foot.x,f), yy=mix(top.y,foot.y,f);
        if(!j) ctx.moveTo(xx,yy); else ctx.lineTo(xx,yy);
      }
      ctx.lineWidth=(.4+seed()*1.1)*unit;
      ctx.strokeStyle=seed()>.46?'rgba(245,236,197,.32)':'rgba(46,72,60,.22)'; ctx.stroke();
    }
    ctx.restore();
  });
}
function forestFloor(ctx,geo) {
  const {w,h,shore,lip,unit,compact,a,b}=geo;
  const paintOverWater=[];
  [false,true].forEach(right=>{
    const n=185, head=.520, mouth=lip(head,right), limit=right?w+4:-4, reach=limit-mouth.x;
    const crest=x=>{
      const t=clamp((x-mouth.x)/reach,0,1);
      return mouth.y + h*curve(0,.31,t)*(
        (right?-.102:-.022)*t + (right?.029:.024)*noise(t*3.7,right?142:77)
        + .012*noise(t*13.1,right?17:91) + (right?.003:.0025)*noise(t*67,199));
    };
    const field=new Path2D(), vertices=[[mouth.x,mouth.y]];
    for(let i=1;i<=n;i++){const p=lip(mix(head,1.14,i/n),right);vertices.push([p.x,p.y]);}
    vertices.push([limit,h*1.2],[limit,crest(limit)]);
    for(let i=n-1;i>=0;i--){const x=mouth.x+reach*i/n;vertices.push([x,crest(x)]);}
    field.moveTo(vertices[0][0],vertices[0][1]);
    for(let i=1;i<vertices.length;i++)field.lineTo(vertices[i][0],vertices[i][1]);field.closePath();
    ctx.fillStyle=linear(ctx,0,h*.44,0,h*1.015,
      [[0,'#99ae99'],[.18,'#91aa93'],[.41,'#71917b'],[.66,'#52765f'],[1,'#335c49']]);
    ctx.fill(field);
    const belongs=occupancy(vertices,h);
    const seed=random(right?1337:782);
    ctx.save();ctx.clip(field);
    // Interlocking spurs meet at the headwater. The shaded sides of these
    // actual contours give the woodland depth before a single tree is planted.
    for(const [layer,rel] of [[1,.18],[2,.36]]){
      const high=new Path2D(), steps=105;
      high.moveTo(mouth.x,mouth.y);
      for(let j=1;j<=steps;j++){
        const t=j/steps,x=mouth.x+reach*t;
        const row=mouth.y+h*(Math.pow(t, .83)*rel +
          Math.sin(t*(right?5.2:6.6)+layer)*.047*Math.sqrt(t)
          + noise(t*6.2,layer+(right?34:95))*.024*curve(0,.28,t)
          + noise(t*44,layer+45)*.0033*t);
        high.lineTo(x,row);
      }
      high.lineTo(limit,h*1.19);high.lineTo(mouth.x,h*1.19);high.closePath();
      // Transparent ink lets the directional sky light carry through both slopes.
      ctx.fillStyle=right?
        (layer===1?'rgba(42,80,59,.105)':'rgba(29,66,50,.12)'):
        (layer===1?'rgba(179,187,139,.135)':'rgba(43,78,54,.105)');
      ctx.fill(high);
    }
    // Raking light breaks the slopes into hummocks, not flat color cutouts.
    for(let i=0;i<8;i++) {
      const cx=mix(0,w,seed()),cy=mix(.55,.99,seed())*h,rr=(.05+.085*seed())*h;
      const wash=ctx.createRadialGradient(cx,cy,0,cx,cy,rr);
      wash.addColorStop(0,i%3?'rgba(33,69,52,.14)':'rgba(225,226,179,.16)');
      wash.addColorStop(1,i%3?'rgba(33,69,52,0)':'rgba(225,226,179,0)');
      ctx.fillStyle=wash;ctx.fillRect(cx-rr,cy-rr,2*rr,2*rr);
    }
    // Flecks of sunlit grass emerge between densely planted contours.
    for(let i=0;i<Math.min(800,Math.round(w*.45));i++) {
      const x=seed()*w,y=mix(.48,1.02,seed())*h,d=(2+seed()*8)*unit;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+d*.35,y-.45*unit);ctx.lineTo(x+d,y-.05*unit);
      ctx.lineWidth=unit*.48;ctx.strokeStyle=i%3?'rgba(52,86,63,.20)':'rgba(197,203,155,.32)';ctx.stroke();
    }
    ctx.restore();
    const group=[], origin=right?b:a, forestU=unit+(1-unit)*compact*.35;
    function add(x,y,ht,s,tone,skeleton=false){
      if(ht<2.4 || x< -ht*.3 || x>w+ht*.3 || y<0 || y>h+ht || !belongs(x,y))return;
      const approach=Math.abs(x-origin.x)/(unit*37)+Math.abs(y-origin.y)/(unit*17);
      if(approach<1.32 && ht>7)return;
      group.push({x,y,h:ht,s,tone,skeleton});
    }
    // Fine trees thicken into stands at the ridge edges, framing the light river mouth.
    for(let x=Math.min(mouth.x,limit); x<=Math.max(mouth.x,limit);) {
      const dist=Math.abs((x-mouth.x)/reach), t=curve(.02,.94,dist), y=crest(x);
      const ht=(1+t*(right?26:15))*(.60+.4*noise(x/w*21,19))*mix(.44,1.36,seed())*forestU;
      add(x,y+1.1*unit,ht,Math.floor(seed()*6e4),.055+.17*t+.09*seed());
      x+=Math.max(1.5,ht*.31);
    }
    // Grow the rest in clumps; the axis follows the winding sides of the valley.
    // The method uses cached original fir paths rather than one bitmap repeated.
    const stands=Math.min(185,Math.max(70,Math.ceil(w*.114)));
    for(let i=0;i<stands;i++) {
      const row=mix(.54,1.13,seed()), p=lip(row,right), sign=right?1:-1, rel=Math.pow(seed(),1.15);
      const across=rel*w*(right?.47:.87), gx=p.x+sign*across;
      const gy=p.y-across/w*h*.135+noise(rel*17,51)*h*.015;
      const near=curve(.50,1.03,row), tall=((5.2+near*41)*mix(.61,1.29,seed())*forestU);
      const pieces=5+Math.floor(seed()*9);
      for(let j=0;j<pieces;j++){
        const x=gx+(seed()-.50)*tall*mix(1.7,4.1,seed()),y=gy+(seed()-.5)*tall*.49;
        add(x,y,tall*mix(.44,1.31,seed()),Math.floor(seed()*8e4),
          clamp(near*.76+distFromMouth(x,mouth.x,w)*.12+seed()*.19,0,1));
      }
    }
    // Much larger, individually placed specimens at the edges lend both scale
    // and the characteristic ragged silhouette of mature forest.
    const specimens=right?[
      [.973,.714,102],[.955,.707,76],[.932,.665,54],[.996,.728,93],
      [.986,.897,118],[.947,.886,84],[.913,.897,73],[.926,.807,66],[.961,.761,64],
      [.904,.775,46],[.947,.724,68,1]
    ]:[
      [.012,.855,105],[.032,.842,79],[.062,.862,86],[.007,.793,81],[.104,.834,59],
      [.118,.848,43],[.056,.766,76],[.025,.752,52],[.083,.768,58,1],
      [.173,.772,47],[.151,.761,36],[.224,.755,42],[.242,.753,35],
    ];
    for(const [px,py,hh,dead] of specimens) {
      const zoom=1-.12*compact;
      add(px*w,py*h,hh*forestU*zoom,Math.floor(seed()*8e4),.88+seed()*.10,Boolean(dead));
    }
    group.sort((p,q)=>p.y-q.y);
    const palette=['#8ca48b','#809d84','#73967c','#65886e','#577d63','#4a725a','#3d6650','#335e49','#28543f','#214b39','#1e4534'];
    paintOverWater.push(()=>{
    for(const t of group) {
      const at=clamp(Math.floor(t.tone*10),0,palette.length-1);
      if(t.skeleton)snag(ctx,t.x,t.y,t.h,t.s);
      else if(t.h>19 && (t.s%29===4 || t.s%41===13))alder(ctx,t.x,t.y,t.h*.86,t.s,palette[Math.max(0,at-1)]);
      else fir(ctx,t.x,t.y,t.h,t.s,palette[at],t.h>25);
    }
    // A shallow footpath winds through the nearest trees, thinning into grass.
    if(!right){
      const px=origin.x-w*(.122+.040*compact),py=origin.y+h*.031;
      const bed=new Path2D();bed.moveTo(px,py);
      bed.bezierCurveTo(origin.x-w*.070,origin.y,origin.x-w*.050,origin.y+h*.021,origin.x,origin.y+1.4*unit);
      bed.bezierCurveTo(origin.x-w*.050,origin.y+h*.032,origin.x-w*.076,origin.y+h*.001,px,py+unit*1.4);
      bed.closePath();ctx.fillStyle='#9aa688';ctx.fill(bed);
    }else{
      ctx.beginPath();ctx.moveTo(origin.x,origin.y+unit);
      ctx.bezierCurveTo(origin.x+14*unit,origin.y-2*unit,origin.x+20*unit,origin.y+2*unit,origin.x+33*unit,origin.y-5*unit);
      ctx.lineWidth=unit*1.8;ctx.strokeStyle='#a1ac8c';ctx.stroke();
    }
    });
  });
  return ()=>{for(const draw of paintOverWater)draw();};
}
function distFromMouth(x,mouth,width){return clamp(Math.abs(x-mouth)/width,0,1);}

function bridge(ctx, geo) {
  const {unit:u,a,b,deck,depth,rail,crown,cable}=geo;
  const timbers='#3f493c', wire='#344a41', sunlit='#989478';
  ctx.save(); ctx.lineCap='round'; ctx.lineJoin='round';
  const span=b.x-a.x, back=(p,t)=>[p.x-2.2*u,p.y-depth(t)];
  function curveLine(fn,color,weight,backside=false) {
    const pts=[];
    for(let i=0;i<=70;i++) { const t=i/70,p=fn(t); pts.push(backside?back(p,t):[p.x,p.y]); }
    line(ctx,pts,color,weight);
  }
  // Stone abutments seat the timbers into each bank.
  for(const t of [0,1]){
    const p=deck(t), sign=t?1:-1, z=(t?.72:1)*u;
    polygon(ctx,[[p.x-7*z,p.y+1*z],[p.x+7*z,p.y+z],[p.x+6*z,p.y+6.7*z],[p.x-7.3*z,p.y+7.4*z]],'#617262');
    polygon(ctx,[[p.x-7*z,p.y+z],[p.x-9*z,p.y-4*z],[p.x+4.7*z,p.y-4.2*z],[p.x+7*z,p.y+z]],'#9da58b');
    line(ctx,[[p.x-4*z,p.y+4*z],[p.x+3*z,p.y+3.7*z]],'rgba(212,211,171,.71)',.54*z);
    const at=p.x+sign*(t?28:44)*u;
    polygon(ctx,[[at-3.8*z,p.y+3.5*u],[at-2.4*z,p.y+.1*u],[at+2.3*z,p.y-.4*u],[at+4*z,p.y+3.7*u]],'#71816c');
  }
  const count=clamp(Math.round(span/(15.7*u)),9,31);
  const railPt=t=>{const p=deck(t);return{x:p.x,y:p.y-rail(t)}};
  // Far face: back cable and hanging rods appear through the open railing.
  curveLine(cable,'#70806b',1.1*u,true);
  for(let n=1;n<count;n++) {
    const t=n/count; line(ctx,[back(cable(t),t),back(deck(t),t)],'rgba(79,98,77,.84)',.72*u);
  }
  curveLine(railPt,'#6d775f',1.18*u,true);
  const deckPoints=[],underside=[];
  for(let i=0;i<=72;i++){const t=i/72,p=deck(t);deckPoints.push(back(p,t));underside.push([p.x,p.y]);}
  polygon(ctx,deckPoints.concat(underside.slice().reverse()),'#a29978');
  const rng=random(119);
  const planks=clamp(Math.floor(span/(3.6*u)),32,170);
  for(let n=1;n<planks;n++) {
    const t=n/planks,p=deck(t),q=back(p,t); 
    line(ctx,[[q[0]+.65*u,q[1]],[p.x+.5*u,p.y]],n%5===0?'rgba(237,216,165,.61)':'rgba(65,70,50,.44)',mix(.35,.75,rng())*u);
  }
  curveLine(t=>{const p=deck(t);p.y+=1.65*u;return p},'#455445',3.1*u);
  curveLine(t=>{const p=deck(t);p.y+=.15*u;return p},'#b1a884',.82*u);
  const post=(base, t, backside=false)=>{
    const away=backside?-1:0;
    const x=base.x+away*2.2*u, y=base.y+away*depth(t);
    const tall=crown(t), thick=mix(4.9,3.15,t)*u;
    polygon(ctx,[[x-thick*.60,y+6*u],[x-thick*.39,y-tall-2.8*u],[x+thick*.36,y-tall-2.8*u],[x+thick*.61,y+5*u]],backside?'#65715d':timbers);
    line(ctx,[[x+thick*.24,y-tall-1.6*u],[x+thick*.35,y+2*u]],sunlit,.77*u);
    line(ctx,[[x-thick*.58,y-tall+5*u],[x+thick*.49,y-tall+5.7*u]],'#333f35',1.15*u);
  };
  for(const t of [0,1]) {
    const p=deck(t), sign=t?1:-1, d=t?28:44, q=cable(t), bk=back(q,t);
    line(ctx,[[p.x+sign*d*u,p.y+3*u],[q.x,q.y]],wire,1.35*u);
    line(ctx,[[p.x+sign*(d+2)*u-1.4*u,p.y-depth(t)+2*u],bk],'#697663',.85*u);
    post(p,t,true);
    line(ctx,[[bk[0],bk[1]-2*u],[q.x,q.y-2*u]],'#606955',2.3*u);
  }
  curveLine(cable,wire,1.75*u);
  curveLine(t=>{const p=cable(t);p.y-=.37*u;return p},'rgba(203,202,164,.65)',.58*u);
  for(let n=1;n<count;n++) {
    const t=n/count,p=deck(t),q=cable(t);
    line(ctx,[[q.x,q.y],[p.x,p.y+.48*u]],'rgba(53,73,57,.87)',(n%3===0?1.06:.72)*u);
    if(n%3===0) {
      const q2=railPt(t);
      line(ctx,[[q2.x-.5*u,q2.y-.65*u],[p.x,p.y+1.2*u]],'#58634f',1.18*u);
    }
  }
  curveLine(railPt,'#596652',1.24*u);
  post(a,0); post(b,1);
  ctx.restore();
}

function grain(ctx,doc,w,h) {
  const g=surface(doc,139,119), c=g.getContext('2d');
  if(!c) return;
  const pixels=c.createImageData(g.width,g.height), r=random(70767), a=pixels.data;
  for(let i=0;i<a.length;i+=4) {
    const light=r()>.51; a[i]=light?255:49; a[i+1]=light?251:51; a[i+2]=light?227:37;
    a[i+3]=Math.floor(Math.pow(r(),1.5)*(light?19:10));
  }
  c.putImageData(pixels,0,0);
  const texture=ctx.createPattern(g,'repeat');
  if(texture){ctx.fillStyle=texture;ctx.fillRect(-1,-1,w+2,h+2);}
  g.width=g.height=1;
}

function backdrop(ctx,geo,doc) {
  const {w,h,compact,unit}=geo;
  ctx.fillStyle=linear(ctx,0,0,w*.05,h*.85,[[0,'#eeede2'],[.42,'#e7e6d6'],[.68,'#dddcc5'],[1,'#c4d0b9']]);
  ctx.fillRect(0,0,w,h);
  // Sun sits very low in the pale morning. No lettering or effects compete with the page.
  const sx=w*mix(.842,.785,compact), sy=h*mix(.31,.357,compact);
  const sun=Math.min(h*.048,w*.045);
  const halo=ctx.createRadialGradient(sx,sy,0,sx,sy,Math.max(1,sun*4.8));
  halo.addColorStop(0,'rgba(248,242,207,.78)'); halo.addColorStop(.43,'rgba(247,240,206,.36)');
  halo.addColorStop(1,'rgba(247,240,206,0)'); ctx.fillStyle=halo;
  ctx.fillRect(sx-sun*4.9,sy-sun*4.9,sun*9.8,sun*9.8);
  ellipse(ctx,sx,sy,sun,sun,'rgba(249,245,222,.89)');
  mountain(ctx,w,h,[[0,.57],[.09,.544],[.19,.566],[.24,.53],[.35,.505],[.40,.474],[.44,.495],
    [.52,.405],[.557,.446],[.61,.379],[.67,.43],[.74,.402],[.797,.331],[.824,.364],[.85,.35],[.91,.425],[.975,.36],[1,.386]],
    {seed:353,color:'#c7cdb9',foot:'#d6d9c3',roughness:.0115,cut:true});
  mountain(ctx,w,h,[[0,.604],[.08,.57],[.15,.591],[.28,.526],[.36,.53],[.43,.483],[.51,.532],[.59,.475],
    [.65,.49],[.715,.437],[.775,.454],[.825,.415],[.869,.443],[.94,.395],[1,.44]],
    {seed:109,color:'#aebfab',foot:'#c6ccb3',roughness:.009,cut:true});
  mountain(ctx,w,h,[[0,.594],[.085,.578],[.17,.611],[.268,.561],[.353,.583],[.43,.533],[.54,.565],
    [.65,.517],[.717,.524],[.77,.508],[.857,.532],[.923,.471],[1,.466]],
    {seed:85,color:'#94ad99',foot:'#b5c3aa',roughness:.008,trees:6.4});
  mountain(ctx,w,h,[[0,.595],[.12,.588],[.245,.631],[.331,.602],[.41,.62],[.492,.575],[.591,.599],
    [.663,.556],[.731,.574],[.803,.526],[.87,.517],[.948,.463],[1,.475]],
    {seed:133,color:'#7e9d88',foot:'#8eaa92',roughness:.009,trees:9.1});
  // Veils of morning haze lie across the lowest, most distant ridge.
  const veil=linear(ctx,0,h*.457,0,h*.638,[[0,'rgba(223,224,197,0)'],[.53,'rgba(221,221,192,.48)'],[1,'rgba(221,221,192,0)']]);
  ctx.fillStyle=veil;ctx.fillRect(0,h*.457,w,h*.181);
  const trees=forestFloor(ctx,geo);
  waterAndRock(ctx,geo);trees();
  bridge(ctx,geo);
  // Two distant swifts set the scale of the valley. They become ink specks on mobile.
  const birds=[[.688,.373,1],[.703,.366,.73]];
  for(const [nx,ny,f] of birds) {
    const x=nx*w,y=ny*h,ss=unit*f;
    ctx.beginPath();ctx.moveTo(x-3.1*ss,y+.7*ss);
    ctx.quadraticCurveTo(x-1.5*ss,y-1.1*ss,x,y+.4*ss);
    ctx.quadraticCurveTo(x+1.8*ss,y-2.0*ss,x+3.5*ss,y-1.3*ss);
    ctx.strokeStyle='rgba(74,94,80,.76)';ctx.lineWidth=.8*ss;ctx.stroke();
  }
  grain(ctx,doc,w,h);
}
// Rendering a new edition of the print can take appreciable time on an ordinary
// phone. On same-origin HTTPS/localhost pages this module also serves as its own
// private, network-free art worker. An image bitmap crosses back to the UI.
// Older browsers, restrictive CSPs, and local-file previews use the same drawing
// functions on the main thread; no drawing API is required to read the page.
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope
    && globalThis.name === 'woodland-natural-history-plate') {
  globalThis.addEventListener('message', event=>{
    const p=event.data;
    if(!p || p.kind!=='print' || !Number.isInteger(p.id) || !Number.isFinite(p.w) || !Number.isFinite(p.h))return;
    try {
      if(!(p.w>=2 && p.h>=2 && p.pw>0 && p.ph>0 && p.pw<=5000 && p.ph<=5000 && p.pw*p.ph<2940000))throw new Error('Invalid plate');
      const art=surface(null,p.pw,p.ph), c=art.getContext('2d',{alpha:false});
      const h=700,w=h*p.w/p.h;
      c.setTransform(p.pw/w,0,0,p.ph/h,0,0);
      backdrop(c,geography(w,h),null);
      const bitmap=art.transferToImageBitmap();
      globalThis.postMessage({kind:'edition',id:p.id,bitmap},[bitmap]);
      art.width=art.height=1;
    }catch{globalThis.postMessage({kind:'unavailable',id:p.id});}
  });
}
function restore(ctx, bg, boxes, sx, sy) {
  ctx.setTransform(1,0,0,1,0,0);
  for(const rect of boxes) {
    const x=clamp(Math.floor((rect[0]-1.5)*sx),0,bg.width), y=clamp(Math.floor((rect[1]-1.5)*sy),0,bg.height);
    const x2=clamp(Math.ceil((rect[2]+1.5)*sx),0,bg.width), y2=clamp(Math.ceil((rect[3]+1.5)*sy),0,bg.height);
    if(x2>x && y2>y) ctx.drawImage(bg,x,y,x2-x,y2-y,x,y,x2-x,y2-y);
  }
}

export function mountWoodlandScene(canvas, options = {}) {
  if(!canvas || typeof canvas.getContext!=='function') return emptyHandle();
  const doc=canvas.ownerDocument;
  if(!doc || !doc.defaultView || typeof Path2D==='undefined') return emptyHandle();
  const win=doc.defaultView;
  const ctx=canvas.getContext('2d');
  if(!ctx) return emptyHandle();
  canvas.setAttribute('aria-hidden','true');
  const bg=surface(doc), bgCtx=bg.getContext('2d',{alpha:false});
  if(!bgCtx) return emptyHandle();
  const media=typeof win.matchMedia==='function'?win.matchMedia('(prefers-reduced-motion: reduce)'):null;
  let reduced=typeof options.reducedMotion==='boolean'?options.reducedMotion:Boolean(media?.matches);
  let active=options.active!==false, gone=false, frame=0, resizeFrame=0, observer;
  let last=0, elapsed=0, progress=.43, geo, boxes=[], sx=1,sy=1, cw=0,ch=0,cdpr=0;
  let plate=bg, artWorker=null, busy=false, desired=null, edition=0, watchdog=0, near=true, lookahead;
  let firstPaint=()=>{};
  const ready=new Promise(resolve=>{firstPaint=resolve;});
  function decorate() {
    if(!geo || gone) return;
    restore(ctx,plate,boxes,sx,sy); boxes=[]; ctx.setTransform(sx,0,0,sy,0,0);
    const u=geo.unit, ink=Math.max(.69,u);
    const phase=reduced ? .53 : (.355+elapsed/21400+progress*.12)%1;
    const t=reduced ? .56 : mix(.024,.976,ease(clamp((phase-.03)/.94,0,1)));
    const p=geo.deck(t), x=p.x-1.15*u,y=p.y-geo.depth(t)*.48-5.25*u;
    const a=reduced?1:Math.min(curve(.012,.065,phase),1-curve(.93,.989,phase));
    if(a>.001) {
      const r=(9.6+(reduced?0:Math.sin(elapsed/1350)*.72))*ink;
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(232,182,95,'+(.52*a)+')');g.addColorStop(.42,'rgba(220,171,87,'+(.23*a)+')');g.addColorStop(1,'rgba(219,169,87,0)');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
      ellipse(ctx,x,y,3.05*ink,3.05*ink,'rgba(107,84,52,'+(.76*a)+')');
      ellipse(ctx,x,y,2.25*ink,2.25*ink,'rgba(244,205,126,'+a+')');
      ellipse(ctx,x-.42*ink,y-.44*ink,.85*ink,.85*ink,'rgba(255,240,186,'+(.90*a)+')');
      boxes.push([x-r,y-r,x+r,y+r]);
    }
    if(!reduced) {
      for(let k=0;k<3;k++) {
        const yy=[.673,.794,.918][k],l=geo.shore(yy,false),r=geo.shore(yy,true);
        const ph=elapsed/(1300+370*k)+k*1.7+progress*.31;
        const mid=mix(l.x,r.x,[.43,.58,.38][k])+Math.sin(ph*.46)*(1.5+k)*u;
        const width=(7+4*k+1.7*Math.sin(ph*.66))*u;
        const py=yy*geo.h+.35*Math.cos(ph)*u;
        line(ctx,[[mid-width,py],[mid+width*.12,py-.22*u],[mid+width,py+.1*u]],'rgba(242,237,201,'+(.24+.105*Math.sin(ph))+')',Math.max(.44,.72*u));
        boxes.push([mid-width-1,py-2,mid+width+1,py+2]);
      }
    }
  }
  function stop(){ if(frame) win.cancelAnimationFrame(frame); frame=0; last=0; }
  function mayAnimate(){ return !gone && active && near && !reduced && !doc.hidden && geo; }
  function tick(ts) {
    frame=0; if(!mayAnimate()) return;
    if(!last) last=ts;
    if(ts-last>=1000/24){ elapsed+=Math.min(ts-last,100);last=ts;decorate(); }
    frame=win.requestAnimationFrame(tick);
  }
  function run(){ if(mayAnimate() && !frame) frame=win.requestAnimationFrame(tick); }
  function complete(dim,bitmap,mode){
    if(gone || !desired || dim.id!==desired.id){bitmap?.close?.();return;}
    const pw=dim.pw,ph=dim.ph,logicalH=700,logicalW=logicalH*dim.w/dim.h;
    if(plate!==bg)plate.close?.();
    plate=bitmap || bg;
    geo=geography(logicalW,logicalH);sx=pw/logicalW;sy=ph/logicalH;
    canvas.setAttribute('data-woodland-ready','pending');
    if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;
    try{ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(plate,0,0);boxes=[];decorate();run();}
    catch(error){stop();geo=null;canvas.setAttribute('data-scene-failed','true');canvas.removeAttribute('data-woodland-ready');firstPaint(false);firstPaint=noop;win.console?.warn?.('Decorative woodland plate unavailable:',error?.message||String(error));return;}
    canvas.setAttribute('data-woodland-ready','true');
    canvas.setAttribute('data-woodland-renderer',mode);
    firstPaint(true);firstPaint=noop;
  }
  function inline(dim){
    if(gone || !dim)return;
    const logicalH=700,logicalW=logicalH*dim.w/dim.h;
    if(bg.width!==dim.pw)bg.width=dim.pw;if(bg.height!==dim.ph)bg.height=dim.ph;
    bgCtx.setTransform(dim.pw/logicalW,0,0,dim.ph/logicalH,0,0);
    backdrop(bgCtx,geography(logicalW,logicalH),doc);complete(dim,null,'inline');
  }
  function fallback(){
    if(watchdog)win.clearTimeout(watchdog);watchdog=0;
    if(artWorker){artWorker.terminate();artWorker=null;}
    busy=false;if(!gone && desired)inline(desired);
  }
  function sendEdition(dim){
    busy=true;
    try {
      artWorker.postMessage({kind:'print',...dim});
      if(watchdog)win.clearTimeout(watchdog);
      // CSP and older worker implementations can fail without a usable event.
      watchdog=win.setTimeout(fallback,3500);
    }catch{fallback();}
  }
  try {
    const url=new URL(import.meta.url);
    if((url.protocol==='https:' || url.protocol==='http:') && url.origin===win.location.origin &&
       typeof win.Worker==='function' && typeof win.OffscreenCanvas==='function'){
      artWorker=new win.Worker(url,{type:'module',name:'woodland-natural-history-plate'});
      artWorker.onmessage=e=>{
        if(watchdog)win.clearTimeout(watchdog);watchdog=0;busy=false;
        const m=e.data;
        if(gone || !desired){m?.bitmap?.close?.();return;}
        if(!m || m.kind!=='edition' || !m.bitmap){fallback();return;}
        if(m.id===desired.id)complete(desired,m.bitmap,'worker');
        else {m.bitmap.close?.();sendEdition(desired);}
      };
      artWorker.onerror=e=>{e.preventDefault?.();fallback();};
      artWorker.onmessageerror=fallback;
    }
  }catch{artWorker=null;}
  function resize() {
    if(gone) return;
    // Ordinary layout changes while the page is chapters away are intentionally
    // ignored. The look-ahead observer requests the exact live size on approach.
    if(!near)return;
    const rect=canvas.getBoundingClientRect();
    const w=Math.round(rect.width),h=Math.round(rect.height);
    if(w<2 || h<2){stop();geo=null;desired=null;edition++;cw=ch=0;return;}
    const dpr=Math.min(Math.max(1,win.devicePixelRatio||1),1.75,Math.sqrt(2920000/(w*h)),5000/w,5000/h);
    if(w===cw && h===ch && Math.abs(dpr-cdpr)<.005 && desired){run();return;}
    cw=w;ch=h;cdpr=dpr;
    const pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));
    desired={id:++edition,w,h,pw,ph};
    if(!geo)canvas.setAttribute('data-woodland-ready','pending');
    if(artWorker){if(!busy)sendEdition(desired);}else inline(desired);
  }
  function queueResize(){ if(!gone && !resizeFrame) resizeFrame=win.requestAnimationFrame(()=>{resizeFrame=0;resize();}); }
  function setActive(value){
    if(gone)return;active=Boolean(value);if(!active)stop();else run();
  }
  function setProgress(value){
    if(gone || !Number.isFinite(value))return;
    progress=clamp(value,0,1);
  }
  function preference(){
    if(typeof options.reducedMotion==='boolean')return;
    reduced=Boolean(media?.matches);stop();decorate();run();
  }
  function visibility(){ if(doc.hidden) stop();else run(); }
  doc.addEventListener('visibilitychange',visibility);
  if(media?.addEventListener)media.addEventListener('change',preference);
  else media?.addListener?.(preference);
  if(win.ResizeObserver){ observer=new win.ResizeObserver(queueResize);observer.observe(canvas); }
  win.addEventListener('resize',queueResize,{passive:true});
  if(win.IntersectionObserver){
    const r=canvas.getBoundingClientRect(),padding=Math.max(400,win.innerHeight*.82);
    near=r.bottom>=-padding && r.top<=win.innerHeight+padding;
    lookahead=new win.IntersectionObserver(entries=>{
      const e=entries[entries.length-1];if(!e || gone)return;
      near=e.isIntersecting;
      if(near){resize();run();}else stop();
    },{rootMargin:'85% 0px',threshold:0});
    lookahead.observe(canvas);
  }
  resize();
  return {ready,setActive,setProgress,resize,destroy(){
    if(gone)return;gone=true;stop();if(resizeFrame)win.cancelAnimationFrame(resizeFrame);
    observer?.disconnect();lookahead?.disconnect();win.removeEventListener('resize',queueResize);doc.removeEventListener('visibilitychange',visibility);
    if(media?.removeEventListener)media.removeEventListener('change',preference);
    else media?.removeListener?.(preference);
    // Leave the last visible plate intact. The private full-size cache can go.
    if(watchdog)win.clearTimeout(watchdog);artWorker?.terminate();artWorker=null;
    if(plate!==bg)plate.close?.();firstPaint(false);firstPaint=noop;
    bg.width=bg.height=1;boxes=[];geo=null;desired=null;
  }};
}
