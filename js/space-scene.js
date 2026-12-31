/* Common Ground — plate I. An original, seeded drawing; no images, WebGL or data access. */
const TAU = Math.PI * 2;
const HOME = 8;
// Plate coordinates, brightness (relative stellar magnitude), connectivity is drawn separately.
const STARS = [
  [-.96, .09, 1.12], [-.71, .16, 1.40], [-.62,-.10, .96], [-.45,-.24, 1.35],
  [-.36, .11, 1.67], [-.44, .38, 1.06], [-.20, .29, 1.34], [-.22,-.44, 1.55],
  [ .035,-.072, 1.98], [ .23,-.34, 1.06], [ .48,-.48, 1.43], [ .70,-.60, .94],
  [ .45,-.01, 1.25], [ .67, .14, 1.66], [ .40, .37, 1.14], [ .04, .48, 1.28],
];
const LINKS = [[0,1],[1,2],[1,4],[2,3],[3,7],[4,5],[4,6],[4,8],
  [6,15],[7,9],[8,9],[9,10],[10,11],[8,12],[12,13],[13,14]];
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = t => t*t*(3-2*t);
const lerp = (a,b,t) => a+(b-a)*t;
function seed(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
function sheet(doc, w, h) {
  const el = doc.createElement('canvas');
  el.width = w; el.height = h;
  return el;
}

// A nearly edge-on barred spiral. Two ragged light-bearing arms, a dust lane and granular
// attenuation are sampled once onto a small reusable print, never in the animation loop.
function prepareGalaxyPrint(doc, w) {
  const h = Math.round(w * .46), a = sheet(doc, w, h);
  const ctx = a.getContext('2d');
  if (!ctx) return {image:a, step:()=>true};
  const pixels = ctx.createImageData(w,h), data = pixels.data, rnd = seed(0x821013), lattice = new Float32Array(64*64);
  for (let i=0; i<lattice.length; ++i) lattice[i] = rnd();
  const noise = (x,y) => {
    let ix = Math.floor(x), iy = Math.floor(y), fx=x-ix, fy=y-iy;
    ix &= 63; iy &= 63; fx=smooth(fx); fy=smooth(fy);
    const k=iy<<6, l=((iy+1)&63)<<6, j=(ix+1)&63;
    return lerp(lerp(lattice[k+ix],lattice[k+j],fx),lerp(lattice[l+ix],lattice[l+j],fx),fy);
  };
  let nextRow = 0;
  function step(rows = h) {
    const end = Math.min(h, nextRow + rows);
    for (let j=nextRow,q=4*w*nextRow; j<end; j++) {
      const y=(j+.5-h*.5)/w*3.25;
      for (let i=0; i<w; ++i,q+=4) {
        const x=(i+.5-w*.5)/w*3.25;
        const mid=.045*Math.sin(x*3.35) + .022*Math.sin(x*6.2-.6), v=(y-mid)/.30;
        const r=Math.sqrt(x*x+v*v), edge=1-smooth(clamp((r-1.05)/.56));
        if (!edge) continue;
        const n1=noise(x*4.3+11,v*3.9+19), n2=noise(x*13.1+37,v*10.7+4), n3=noise(x*46+5,v*33+17);
        const fractal = .55*n1+.29*n2+.16*n3;
        const phase = 2*Math.atan2(v,x) + 4.5*Math.log(1+1.55*r) + (fractal-.5)*1.8;
        const arm=Math.pow(.5+.5*Math.cos(phase-.58),3.2);
        const grit=(rnd()-.5)*.08;
        const fall=Math.exp(-1.82*r), bulge=Math.exp(-6.15*Math.sqrt(x*x*.94+(v*.93)*(v*.93)));
        const gritCloud=clamp((fractal-.25)*1.74+grit,.05,1.55);
        // The near-side dust cuts across the core and softens into an uneven lip at both ends.
        const laneY=y-(mid + .034 + .055*Math.sin(x*2.75+.87) + (n2-.5)*.016);
        const lane=Math.exp(-laneY*laneY/(.00023+.00038*Math.exp(-r)))*clamp((1.2-r)*1.08)*(.55+.56*fractal);
        let light=(fall*(.105+.55*arm)*gritCloud+bulge*.48) * (1-.84*lane);
        light *= edge * (.86+.20*n3);
        // Pigment is silver-blue at the rim and parchment-silver in the old galactic centre.
        const warm=clamp(bulge*1.32 + .10*arm);
        data[q]=Math.round(lerp(119,223,warm)); data[q+1]=Math.round(lerp(142,220,warm));
        data[q+2]=Math.round(lerp(156,209,warm)); data[q+3]=Math.round(255*clamp(light));
      }
    }
    nextRow=end;
    if (end<h) return false;
    ctx.putImageData(pixels,0,0);
    return true;
  }
  return {image:a,step};
}
function shape(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x,y-size); ctx.lineTo(x+size*.42,y-size*.29); ctx.lineTo(x+size,y);
  ctx.lineTo(x+size*.38,y+size*.28); ctx.lineTo(x,y+size); ctx.lineTo(x-size*.34,y+size*.28);
  ctx.lineTo(x-size,y); ctx.lineTo(x-size*.38,y-size*.25); ctx.closePath(); ctx.fill();
}
function layout(w,h) {
  // Match the page's stacked-copy breakpoint, not device orientation: an 820 px portrait
  // tablet still has a right-hand illustration, while a 390 px phone has art under its CTA.
  const portrait = w <= 700, tablet = !portrait && w < 1001;
  const r = portrait ? Math.min(w*.397, h*.228) : Math.min(w*(tablet ? .211 : .251), h*.444);
  const cx=portrait?w*.512:w*(tablet ? .790 : .748), cy=portrait?h*.754:h*.492;
  const project = ([x,y]) => [cx+x*r, cy+y*r];
  const home=project(STARS[HOME]);
  const route=[home,[cx+r*.40,cy+r*.44],[w*(portrait ? .605 : .80),h*.82],[w*(portrait ? .47 : .62),h+1]];
  return {w,h,r,cx,cy,portrait,project,route};
}
function sampleRoute(route,t) {
  const f=1-t;
  return [0,1].map(k => f*f*f*route[0][k]+3*f*f*t*route[1][k]+3*f*t*t*route[2][k]+t*t*t*route[3][k]);
}
function stroke(ctx,x1,y1,x2,y2) {ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();}

function printBase(ctx,g,dpr,texture) {
  const {w,h,r,cx,cy,portrait,project,route}=g;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  // The plate fades very gradually into ordinary page ink, leaving all copy on the left quiet.
  const sky=ctx.createLinearGradient(0,0,w*.12,h);
  sky.addColorStop(0,'#0b0e13'); sky.addColorStop(.63,'#0c1016'); sky.addColorStop(1,'#10161c');
  ctx.fillStyle=sky; ctx.fillRect(0,0,w,h);
  const haze=ctx.createRadialGradient(cx,cy,0,cx,cy,r*1.64);
  haze.addColorStop(0,'rgba(79,99,113,.22)'); haze.addColorStop(.52,'rgba(49,66,81,.15)'); haze.addColorStop(1,'rgba(24,34,47,0)');
  ctx.fillStyle=haze; ctx.fillRect(0,0,w,h);

  let rnd=seed(0x7b25ce6);
  const farCount=Math.round(clamp(w*h/4800,54,240));
  for(let i=0;i<farCount;i++) {
    const x=rnd()*w,y=rnd()*h,rad=.25+.51*rnd()**3;
    const quiet=portrait?smooth(clamp(y/h*1.5-.10)):smooth(clamp(x/w*1.55-.30));
    ctx.fillStyle=`rgba(209,216,218,${(.10+.32*rnd())*(.51+.49*quiet)})`;
    ctx.beginPath();ctx.arc(x,y,rad,0,TAU);ctx.fill();
  }
  // Distant star islands give the broad night sky depth without a screen of equally bright dots.
  const angle=-.385;
  ctx.save(); ctx.translate(cx+.025*r,cy-.045*r);ctx.rotate(angle);
  ctx.drawImage(texture,-r*1.625,-r*.7475,r*3.25,r*1.495);
  rnd=seed(0x495441);
  const powder=portrait?810:1420, groups=Array.from({length:8},()=>new Path2D());
  for(let i=0;i<powder;i++) {
    const t=rnd()*TAU, rho=(-Math.log(.012+rnd()*.988))**.83*.38;
    const x=Math.cos(t)*rho, y=Math.sin(t)*rho*.29 + .04*Math.sin(x*3.35);
    if(Math.abs(x)>1.48 || Math.abs(y)>.65)continue;
    const mag=rnd(),size=.31+.75*mag**4,opacity=(.045+.39*mag**3)*Math.min(1,1.72-rho);
    groups[Math.min(7,Math.floor(opacity*18))].rect(x*r-size/2,y*r-size/2,size,size);
  }
  for(let i=0;i<groups.length;i++){ctx.fillStyle=`rgba(206,212,211,${.034+i/18})`;ctx.fill(groups[i]);}
  ctx.restore();

  // Engraved orbits: deliberately incomplete and off-register, as in a printed celestial atlas.
  ctx.lineCap='round';ctx.lineWidth=.77;
  ctx.strokeStyle='rgba(168,182,184,.29)';
  ctx.beginPath();ctx.ellipse(cx,cy,r*1.045,r*.68,angle-.09,-2.95,1.60);ctx.stroke();
  ctx.strokeStyle='rgba(154,171,177,.18)';
  ctx.beginPath();ctx.ellipse(cx,cy,r*1.045,r*.68,angle-.09,1.80,2.99);ctx.stroke();
  ctx.strokeStyle='rgba(142,156,158,.14)';
  ctx.beginPath();ctx.ellipse(cx+.02*r,cy+.04*r,r*1.36,r*.78,angle+.43,-2.42,-.30);ctx.stroke();
  ctx.strokeStyle='rgba(139,155,156,.18)';
  ctx.beginPath();ctx.ellipse(cx+.04*r,cy+.01*r,r*1.23,r*.49,angle-.27,.22,2.49);ctx.stroke();
  // A short span of ticks, not a full instrument dial.
  ctx.save();ctx.translate(cx,cy);ctx.rotate(angle-.09);
  for(let i=0;i<=30;i++) {
    const t=-2.79+i*.052,dx=Math.cos(t),dy=Math.sin(t),x=r*1.045*dx,y=r*.68*dy;
    const len=(i%5===0?4.5:1.8)*(portrait ? .78 : 1),nx=dx/1.045,ny=dy/.68,nd=Math.hypot(nx,ny);
    ctx.strokeStyle=i%5===0?'rgba(192,197,189,.43)':'rgba(176,187,185,.25)';
    stroke(ctx,x+nx/nd*2,y+ny/nd*2,x+nx/nd*(2+len),y+ny/nd*(2+len));
  }
  ctx.restore();
  // A single fine path carries the selected point down toward the ground chapter.
  const line=ctx.createLinearGradient(0,route[0][1],0,h);
  line.addColorStop(0,'rgba(196,169,118,.27)');line.addColorStop(.48,'rgba(180,157,114,.14)');line.addColorStop(1,'rgba(190,168,126,.31)');
  ctx.strokeStyle=line;ctx.lineWidth=.86;
  ctx.beginPath();ctx.moveTo(...route[0]);ctx.bezierCurveTo(...route[1],...route[2],...route[3]);ctx.stroke();

  const pts=STARS.map(project);
  // A clear graph is a handful of well-chosen relationships rather than a triangular mesh.
  ctx.lineWidth=portrait ? .76 : .87;
  for(const [i,j] of LINKS) {
    const near=i===HOME||j===HOME;
    ctx.strokeStyle=near?'rgba(213,217,207,.54)':'rgba(181,193,194,.38)';
    const [x1,y1]=pts[i],[x2,y2]=pts[j],dx=x2-x1,dy=y2-y1,dist=Math.hypot(dx,dy),gap=portrait?3.5:4.6;
    if(dist>2*gap)stroke(ctx,x1+gap*dx/dist,y1+gap*dy/dist,x2-gap*dx/dist,y2-gap*dy/dist);
  }
  const nodeScale=portrait ? .88 : 1.0;
  for(let i=0;i<STARS.length;i++) {
    const [x,y]=pts[i],size=STARS[i][2]*nodeScale;
    ctx.fillStyle='rgba(196,211,218,.078)';ctx.beginPath();ctx.arc(x,y,size*3.1,0,TAU);ctx.fill();
    ctx.fillStyle=i===HOME?'#e0d8be':(i%3===1?'#ecebdf':'#c5d0d0');
    if((i===3||i===10||i===13) && !portrait)shape(ctx,x,y,size*1.40);
    else {ctx.beginPath();ctx.arc(x,y,size,0,TAU);ctx.fill();}
  }
  // Plain-language plate labels reference real NEXUS object types; nothing here is a control.
  ctx.font=`${portrait?8.5:10}px ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace`;
  ctx.textBaseline='middle';ctx.lineWidth=.67;
  const legend=(i,text,sx,sy,ink) => {
    const [x,y]=pts[i],f=portrait ? .66 : 1,dx=sx*f,dy=sy*f;
    ctx.strokeStyle='rgba(164,180,183,.32)';ctx.beginPath();ctx.moveTo(x+Math.sign(dx)*4,y+Math.sign(dy)*3);
    ctx.lineTo(x+dx*.70,y+dy);ctx.lineTo(x+dx,y+dy);ctx.stroke();
    ctx.fillStyle=ink;ctx.textAlign=dx<0?'right':'left';ctx.fillText(text,x+dx+Math.sign(dx)*4,y+dy+.5);
  };
  legend(7,'NOTE',-19,-15,'#9da9a9');legend(13,'FILE',20,14,'#9da9a9');legend(HOME,'PROJECT',18,-17,'#c6b28c');
  ctx.textAlign='start';
}

/** Mount the decorative orbit plate. The containing page supplies normalized scroll progress.
 * No events are captured from visitors. Optional { reducedMotion: true } forces the static plate.
 * Returns { setProgress(0…1), resize(), setActive(boolean), destroy() }. All calls are
 * idempotent; call destroy() before remounting on the same canvas. */
export function mountSpaceScene(canvas, options = {}) {
  const noop=()=>{};
  const empty={setProgress:noop,resize:noop,setActive:noop,destroy:noop};
  if (!canvas || typeof canvas.getContext !== 'function') return empty;
  const doc=canvas.ownerDocument,win=doc.defaultView,ctx=canvas.getContext('2d',{alpha:false});
  if (!ctx || !win || typeof win.Path2D !== 'function') return empty;
  canvas.setAttribute('aria-hidden','true');
  canvas.setAttribute('data-space-ready','pending');
  const mq=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reduced=Boolean(options.reducedMotion)||Boolean(mq?.matches),active=true,dead=false,progress=0,g=null;
  let base=null,texture=null,textureCompact=null,dpr=1,previous=null,clock=0,last=0;
  let frame=0,timer=0,resizeFrame=0,observer=null,building=null,idle=0,sizeDirty=true,sized=false;
  function cancelTick() {if(frame) win.cancelAnimationFrame(frame); if(timer) win.clearTimeout(timer);frame=timer=0;last=0;}
  function cancelPrint() {
    if(!idle)return;
    if(win.cancelIdleCallback)win.cancelIdleCallback(idle);else win.clearTimeout(idle);
    idle=0;
  }
  // A modest first-pass print is in the very first paint. Higher-frequency dust is developed
  // in small idle slices, so following a link or opening the menu never waits on the galaxy.
  function queuePrint() {
    if(idle||!building||dead||!active||reduced||!sized||doc.hidden)return;
    const work=deadline=>{
      idle=0;if(!building||dead||!active||reduced||!sized||doc.hidden)return;
      const budget=deadline?Math.min(7,Math.max(2,deadline.timeRemaining()-1)):5,start=win.performance.now();
      do {
        if(building.step(3)){
          if(texture)texture.width=texture.height=1;
          texture=building.image;building=null;redrawPlate();return;
        }
      }while(win.performance.now()-start<budget);
      queuePrint();
    };
    if(win.requestIdleCallback)idle=win.requestIdleCallback(work,{timeout:175});
    else idle=win.setTimeout(()=>work(null),18);
  }
  function running() {return !dead && sized && active && !reduced && !doc.hidden && g;}
  function schedule() {
    if (!running() || timer || frame) return;
    // The motion covers just one tiny area. No full-canvas animation loop on a phone.
    timer=win.setTimeout(()=>{timer=0; if(running()) frame=win.requestAnimationFrame(tick);},50);
  }
  function tick(t) {
    frame=0;if(!running())return;
    if(last) clock+=Math.min(t-last,140); last=t;
    paintMark();schedule();
  }
  function restorePatch(p) {
    const pad=Math.ceil(18*dpr+2),sx=Math.max(0,Math.floor(p[0]*dpr)-pad),sy=Math.max(0,Math.floor(p[1]*dpr)-pad);
    const sw=Math.max(0,Math.min(base.width-sx,2*pad+2)),sh=Math.max(0,Math.min(base.height-sy,2*pad+2));
    if (sw && sh) {ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(base,sx,sy,sw,sh,sx,sy,sw,sh);}
  }
  function paintMark() {
    if(!g || !base || !sized || dead)return;
    if(previous)restorePatch(previous);
    const t = reduced?0:smooth(clamp((progress-.42)/.58));
    const point=sampleRoute(g.route,t),[x,y]=point,pulse=reduced ? .5 : .5+.5*Math.sin(clock/2600);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const radius=g.portrait?11.5:14;
    const glow=ctx.createRadialGradient(x,y,0,x,y,radius);
    glow.addColorStop(0,`rgba(224,192,125,${.23+.035*pulse})`);glow.addColorStop(.30,'rgba(215,181,120,.11)');glow.addColorStop(1,'rgba(196,157,96,0)');
    ctx.fillStyle=glow;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    ctx.fillStyle='#d5b378';shape(ctx,x,y,(g.portrait?4.4:5.0)+.26*pulse);
    ctx.fillStyle='#fff5d7';ctx.beginPath();ctx.arc(x,y,1.2,0,TAU);ctx.fill();previous=point;
  }
  function redrawPlate(){
    if(!base||!texture||!g||dead)return;
    try {
      const buffer=base.getContext('2d',{alpha:false});if(!buffer)throw Error('Space art surface unavailable');
      previous=null;printBase(buffer,g,dpr,texture);
      ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(base,0,0);paintMark();
      canvas.setAttribute('data-space-ready','true');
    } catch(error) {
      canvas.setAttribute('data-scene-failed','true');
      canvas.removeAttribute('data-space-ready');
      destroy();
      win.console?.warn?.('Decorative space plate unavailable:',error?.message||String(error));
    }
  }
  function resize() {
    if(dead)return;
    if(!active||doc.hidden){sizeDirty=true;return;}
    sizeDirty=false;
    const bounds=canvas.getBoundingClientRect();const w=Math.round(bounds.width),h=Math.round(bounds.height);
    if(w<2||h<2){sized=false;cancelTick();cancelPrint();return;}
    sized=true;
    // The megapixel budget also handles unusually large/ultrawide displays.
    const nextDpr=Math.min(win.devicePixelRatio||1,w<760?1.5:1.65,Math.sqrt(2_600_000/(w*h)));
    if(g && w===g.w && h===g.h && Math.abs(dpr-nextDpr)<.001){queuePrint();schedule();return;}
    dpr=nextDpr;g=layout(w,h);previous=null;
    const bw=Math.max(1,Math.floor(w*dpr)),bh=Math.max(1,Math.floor(h*dpr));
    canvas.setAttribute('data-space-ready','pending');canvas.width=bw;canvas.height=bh;
    if(!base)base=sheet(doc,bw,bh);else {base.width=bw;base.height=bh;}
    if(!texture || textureCompact!==g.portrait){
      cancelPrint();if(texture)texture.width=texture.height=1;
      if(building)building.image.width=building.image.height=1;
      const quick=prepareGalaxyPrint(doc,reduced?(g.portrait?206:304):(g.portrait?126:160));quick.step();texture=quick.image;textureCompact=g.portrait;
      building=prepareGalaxyPrint(doc,g.portrait?340:546);
    }
    redrawPlate();queuePrint();schedule();
  }
  function requestResize() {if(!dead&&!resizeFrame)resizeFrame=win.requestAnimationFrame(()=>{resizeFrame=0;resize();});}
  function visit() {if(doc.hidden){cancelTick();cancelPrint();return;}if(active){if(sizeDirty)resize();paintMark();queuePrint();schedule();}}
  function prefChange() {reduced=Boolean(options.reducedMotion)||Boolean(mq?.matches);cancelTick();cancelPrint();if(active)paintMark();queuePrint();schedule();}
  function setActive(value) {if(dead)return;const next=Boolean(value);if(next===active)return;active=next;
    if(!active){cancelTick();cancelPrint();}else{if(sizeDirty)resize();paintMark();queuePrint();schedule();}}
  function setProgress(value) {
    if(dead || !Number.isFinite(value))return;
    const p=clamp(value);if(Math.abs(p-progress)<.0001)return;progress=p;
    if(active && !reduced && !doc.hidden)paintMark();
  }
  function destroy() {
    if(dead)return;dead=true;cancelTick();cancelPrint();if(resizeFrame)win.cancelAnimationFrame(resizeFrame);
    observer?.disconnect();win.removeEventListener('resize',requestResize);doc.removeEventListener('visibilitychange',visit);
    if(mq?.removeEventListener)mq.removeEventListener('change',prefChange);else mq?.removeListener?.(prefChange);
    if(base)base.width=base.height=1;if(texture)texture.width=texture.height=1;
    if(building)building.image.width=building.image.height=1;
    g=base=texture=previous=building=null;
  }
  doc.addEventListener('visibilitychange',visit);win.addEventListener('resize',requestResize,{passive:true});
  if(win.ResizeObserver){observer=new win.ResizeObserver(requestResize);observer.observe(canvas);}
  if(mq?.addEventListener)mq.addEventListener('change',prefChange);else mq?.addListener?.(prefChange);
  try{resize()}catch(error){destroy();throw error;}
  return {setProgress,resize,setActive,destroy};
}
