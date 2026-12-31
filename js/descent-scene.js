/**
 * Original atlas plate: a cold crescent of atmosphere, an engraved alpine
 * massif and an inversion rolling into daylight. This illustration is static;
 * the surrounding chapter owns the travel line. No scroll render loop.
 */
const cap=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const mix=(a,b,k)=>a+(b-a)*k;
const smooth=t=>t*t*(3-2*t);
const curve=(a,b,x)=>smooth(cap((x-a)/(b-a),0,1));
const empty=()=>{};
function rand(seed){return()=>{seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function hash(i,s){let n=Math.imul(i^s,1597334677);n=Math.imul(n^n>>>16,2246822507);return((n^n>>>13)>>>0)/4294967296;}
function noise(x,s=0){let n=Math.floor(x);return 2*mix(hash(n,s),hash(n+1,s),smooth(x-n))-1;}
function gr(ctx,x0,y0,x1,y1,stops){const g=ctx.createLinearGradient(x0,y0,x1,y1);for(const [n,c]of stops)g.addColorStop(n,c);return g;}
function interpolation(knots,x){
  if(x<=0)return knots[0][1];
  for(let i=1;i<knots.length;i++)if(x<=knots[i][0]){
    const a=knots[i-1],b=knots[i],p=(x-a[0])/(b[0]-a[0]);
    // Small rounded saddles between still genuinely knife-edged arêtes.
    return mix(a[1],b[1],mix(p,smooth(p),.18));
  }
  return knots[knots.length-1][1];
}
function disc(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function shape(c,pts,color){c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);c.closePath();c.fillStyle=color;c.fill();}
function stroke(c,pts,color,size){c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);c.lineWidth=size;c.strokeStyle=color;c.stroke();}
function softWash(c,x,y,rx,ry,stops){
  c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);
  for(const [n,col]of stops)g.addColorStop(n,col);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function cloth(c,doc,w,h){
  const b=doc?doc.createElement('canvas'):new OffscreenCanvas(127,139);b.width=127;b.height=139;
  const q=b.getContext('2d');if(!q)return;
  const im=q.createImageData(127,139),r=rand(1597);
  for(let i=0;i<im.data.length;i+=4){
    const light=r()>.47,k=light?234:24;im.data[i]=k;im.data[i+1]=light?234:34;im.data[i+2]=light?211:39;
    im.data[i+3]=Math.floor(Math.pow(r(),1.7)*(light?8:13));
  }
  q.putImageData(im,0,0);const pat=c.createPattern(b,'repeat');if(pat){c.fillStyle=pat;c.fillRect(0,0,w,h);}
  b.width=b.height=1;
}
function atmosphere(c,w,h,portrait) {
  c.fillStyle=gr(c,0,0,w*.022,h,[[0,'#0b0e13'],[.17,'#0d141c'],[.32,'#11202b'],[.48,'#1c333f'],[.64,'#3b555f'],[.79,'#889c9e'],[.94,'#ced6c8'],[1,'#e8e9da']]);
  c.fillRect(0,0,w,h);
  // Low-angle dawn grazing one edge of the atmosphere, rather than a luminous
  // orb or full-width band. The left-hand sky remains naturally unlit.
  softWash(c,w*.90,h*(.46+portrait*.13),w*.54,h*.33,[
    [0,'rgba(195,193,155,.43)'],[.38,'rgba(129,154,145,.22)'],[1,'rgba(116,151,145,0)']]);
  const star=rand(899);
  const count=cap(Math.round(w*.13),45,180);
  for(let i=0;i<count;i++){
    const x=star()*w, ny=.04+Math.pow(star(),1.1)*.435;
    const a=(.09+.38*Math.pow(star(),1.5))*(1-curve(.2,.495,ny))*(.57+.43*curve(.35,.81,x/w));
    const r=(.32+Math.pow(star(),3)*.75)*cap(w/1250,.79,1.15);
    if(a>.025)disc(c,x,ny*h,r,'rgba(221,229,224,'+a+')');
  }
  const limb=x=>{
    const u=x/w;
    return h*(.333+.11*portrait+.126*Math.pow((u-.78)/.73,2)-.023*u);
  };
  const steps=150;
  for(const [rel,weight,opacity] of [[0,8,.034],[-.0008,3.3,.065],[0,.8,.56],[.006,.6,.11],[.015,.5,.08]]){
    const pts=[];for(let i=0;i<=steps;i++){
      const x=w*i/steps;pts.push([x,limb(x)+h*rel]);
    }
    const g=gr(c,0,0,w,0,[[0,'rgba(153,184,183,0)'],[.27,'rgba(153,184,183,'+(opacity*.075)+')'],
      [.55,'rgba(160,191,187,'+(opacity*.50)+')'],[.77,'rgba(217,211,170,'+opacity+')'],
      [1,'rgba(175,198,190,'+(opacity*.35)+')']]);
    stroke(c,pts,g,weight);
  }
  // Delicate anomalous cloud decks break up the long smooth atmospheric arc.
  for(let j=0;j<6;j++){
    const xx=mix(.47,.98,hash(j,131))*w,yy=limb(xx)+(.036+j*.013)*h,rx=w*(.065+hash(j,18)*.09);
    softWash(c,xx,yy,rx,h*(.008+.009*hash(j,34)),[[0,'rgba(189,202,186,.10)'],[1,'rgba(189,202,186,0)']]);
  }
}
const distant=[[0,.756],[.074,.738],[.147,.758],[.221,.697],[.26,.709],[.312,.67],[.346,.684],[.385,.643],[.414,.667],[.464,.611],[.50,.631],[.55,.572],[.585,.597],[.633,.536],[.659,.55],[.698,.50],[.733,.532],[.775,.455],[.800,.487],[.828,.462],[.872,.530],[.903,.505],[.943,.54],[.972,.496],[1,.51]];
const massif=[[0,.836],[.046,.813],[.115,.833],[.154,.791],[.218,.814],[.276,.754],[.317,.774],[.355,.748],[.413,.79],[.46,.722],[.484,.729],[.531,.679],[.554,.706],[.589,.650],[.62,.625],[.64,.593],[.661,.610],[.682,.56],[.697,.534],[.708,.547],[.724,.496],[.739,.509],[.759,.446],[.772,.454],[.789,.401],[.798,.414],[.81,.46],[.824,.473],[.839,.515],[.857,.5],[.881,.556],[.9,.544],[.924,.587],[.952,.581],[.977,.54],[1,.553]];
const middle=[[0,.843],[.065,.792],[.095,.81],[.151,.782],[.186,.796],[.254,.828],[.302,.801],[.357,.819],[.397,.794],[.452,.843],[.517,.821],[.566,.774],[.606,.785],[.637,.733],[.675,.75],[.722,.699],[.755,.72],[.806,.661],[.842,.68],[.869,.638],[.901,.652],[.946,.596],[.972,.618],[1,.588]];
const close=[[0,.827],[.051,.812],[.079,.828],[.132,.81],[.192,.846],[.232,.832],[.294,.876],[.365,.851],[.417,.889],[.493,.868],[.545,.85],[.608,.867],[.66,.817],[.699,.828],[.754,.792],[.799,.798],[.84,.767],[.873,.785],[.909,.738],[.939,.749],[.977,.711],[1,.719]];
function noise2(x,y,seed) {
  const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
  const a=hash(ix,seed+iy*8191),b=hash(ix+1,seed+iy*8191),
    d=hash(ix,seed+(iy+1)*8191),e=hash(ix+1,seed+(iy+1)*8191);
  return 2*mix(mix(a,b,fx),mix(d,e,fx),fy)-1;
}
/* A real 2.5D relief study for the main summit. Heights, surface normals,
 * local light occlusion and the front-to-back horizon are all computed on
 * the same eroded field. A razor ridge casts a shadow; it is not an extrusion
 * of a two-dimensional silhouette. Small plates keep it cheap to resize. */
function massifRelief(c,w,h,portrait,getY,seed){
  const doc=c.canvas.ownerDocument;
  const imageW=Math.round(cap(Math.min(c.canvas.width,1152),290,1152));
  const pixelScale=imageW/w, yTop=Math.floor(h*(.35+.11*portrait)*pixelScale), yBottom=Math.ceil(h*.971*pixelScale);
  const imageH=Math.max(2,yBottom-yTop), steps=cap(Math.round(imageW*.185),89,195), stride=steps+1;
  const count=imageW*stride, terrain=new Float32Array(count), damp=new Float32Array(count);
  const xs=new Float32Array(imageW),foot=new Float32Array(imageW);
  for(let x=0;x<imageW;x++){
    const u=x/(imageW-1);xs[x]=u;foot[x]=.895+.035*noise(u*6.7,seed+97)+.013*noise(u*27.3,seed+15);
  }
  for(let x=0;x<imageW;x++){
    const u=xs[x], orig=getY(u)/h;
    for(let j=0;j<=steps;j++){
      const t=j/steps, env=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.76), k=x*stride+j;
      // The eye follows a fan of side spurs and hollows towards the valley.
      const physicalU=cap(u+.090*t-.062*(u-.74)*t+.016*Math.sin(t*4.8+u*13.1)*env,0,1);
      const top=getY(physicalU)/h;
      const broad=noise2(u*10.4+t*1.35,t*3.7-u*2.25,seed+51);
      const low=noise2(u*17.7+t*5.4+broad*.66,t*6.8-u*3.4,seed+72);
      const mid=noise2(u*43.0+low*1.33+t*5.4,t*15.2-u*10.1,seed+80);
      const high=noise2(u*111+low*2.1+t*12.0,t*40.6-u*13.7,seed+23);
      const rough=noise2(u*241+t*23.1,t*88.7+u*13,seed+113);
      // Absolute noise creates sharp divides between tributaries. Finer erosion
      // stacks along those divides rather than turning the slope into pebbles.
      const incision=(Math.abs(low)-.41)*.066+(Math.abs(mid)-.40)*.024+
        (Math.abs(high)-.40)*.0085+rough*.0024+broad*.034;
      const y=mix(mix(orig,top,curve(0,.18,t)),foot[x],Math.pow(t,.91))+env*incision;
      terrain[k]=y;damp[k]=low*.63+mid*.39+high*.16;
    }
  }
  const plate=doc?doc.createElement('canvas'):new OffscreenCanvas(imageW,imageH);
  plate.width=imageW;plate.height=imageH;const pc=plate.getContext('2d'),pix=pc.createImageData(imageW,imageH),rgba=pix.data;
  const sky=[167,181,166], shadow=[42,64,72],stone=[121,139,132],lit=[191,195,167],snow=[211,212,185];
  const lightDirection=.88;
  for(let x=0;x<imageW;x++){
    const u=xs[x],litSide=.60+.40*curve(.38,.89,u),xl=Math.max(0,x-1),xr=Math.min(imageW-1,x+1);
    let limit=imageH,oldR=0,oldG=0,oldB=0,had=false;
    for(let j=steps;j>=0;j--){
      const at=x*stride+j,y=terrain[at],project=y*h*pixelScale-yTop,first=cap(Math.floor(project),0,imageH),v=j/steps;
      if(first>=limit)continue;
      const gx=(terrain[xr*stride+j]-terrain[xl*stride+j])*imageW/(xr-xl||1)*(h/w);
      const zlo=Math.max(0,j-1),zhi=Math.min(steps,j+1);
      // Ground elevation slopes away from the eye; sky position includes
      // perspective descent itself, which is not part of the surface normal.
      const gy=((terrain[x*stride+zhi]-terrain[x*stride+zlo])*steps/(zhi-zlo||1) - .31)*2.25;
      const inv=1/Math.sqrt(1+gx*gx+gy*gy), nx=gx*inv,ny=-gy*inv,nz=inv;
      let direct=cap((nx*.71+ny*.31+nz*.61+.22)*.91,0,1.07);
      let occ=0;
      for(const d of [4,12,29]){
        const xx=Math.min(imageW-1,x+d),jj=Math.max(0,j-(d>>2));
        const rising=(y-terrain[xx*stride+jj])*h/(w*d/imageW+.01);
        occ=Math.max(occ,cap((rising-lightDirection)*.37,0,.62));
      }
      direct*=1-occ;const mineral=damp[at],ambient=.13+.07*mineral;
      const value=cap((direct*.85+ambient)*litSide,0,1);
      const highlight=curve(.47,.94,value),body=curve(.06,.56,value), haze=.14+.19*(1-v);
      // Snow prefers the cold, shallow, sheltered pockets of the upper face.
      const cold=1-curve(.465+.15*portrait,.661+.11*portrait,y);
      const frost=cap((mineral*.71+direct*.53+.27*nz-.25)*cold*litSide,.0,.76);
      let rr=mix(mix(shadow[0],stone[0],body),lit[0],highlight),
        gg=mix(mix(shadow[1],stone[1],body),lit[1],highlight),
        bb=mix(mix(shadow[2],stone[2],body),lit[2],highlight);
      rr=mix(mix(rr,snow[0],frost),sky[0],haze);gg=mix(mix(gg,snow[1],frost),sky[1],haze);bb=mix(mix(bb,snow[2],frost),sky[2],haze);
      for(let py=first;py<limit;py++){
        const a=(py-first)/(limit-first),blend=had?Math.min(.78,a):0,ix=(py*imageW+x)*4;
        rgba[ix]=mix(rr,oldR,blend);rgba[ix+1]=mix(gg,oldG,blend);rgba[ix+2]=mix(bb,oldB,blend);
        // Antialias only the final horizon: overwritten rows are filled at the
        // next nearer slice, and untouched air remains transparent.
        rgba[ix+3]=255;
      }
      limit=first;oldR=rr;oldG=gg;oldB=bb;had=true;
    }
    if(limit<imageH)rgba[(limit*imageW+x)*4+3]=196;
  }
  pc.putImageData(pix,0,0);c.drawImage(plate,0,yTop/pixelScale,w,imageH/pixelScale);plate.width=plate.height=1;
  // Print a scattering of broken geological hatches along the actual surface.
  const ink=rand(seed+345),n=Math.min(850,Math.round(w*.50));
  function sample(u,v){
    const x=cap(Math.round(u*(imageW-1)),0,imageW-1),j=cap(Math.round(v*steps),0,steps);
    return [x*w/(imageW-1),terrain[x*stride+j]*h];
  }
  for(let i=0;i<n;i++){
    const u=mix(.23,.99,ink()),v=mix(.035,.57,ink()),d=mix(.020,.069,ink()),s=(ink()-.56)*.011;
    const pts=[];for(let z=0;z<=6;z++){const f=z/6;pts.push(sample(u+s*f,v+d*f));}
    stroke(c,pts,i%3?'rgba(41,66,68,.13)':'rgba(228,224,191,.21)',cap(w/1500,.33,.62));
  }
}
function mountain(c,w,h,portrait,conf){
  const {knots,seed,rug,detail,base,shade,sun,foot,kind}=conf;
  const unit=cap(Math.min(w/1030,h/720),.55,1.25);
  const samples=Math.max(500,Math.min(1500,Math.round(w))),r=rand(seed*211);
  const skyline=new Float32Array(samples+1);
  const getY=u=>{
    const s=cap(u,0,1)*samples,i=Math.min(samples-1,s|0);return mix(skyline[i],skyline[i+1],s-i);
  };
  for(let i=0;i<=samples;i++){
    const u=i/samples,world=.225*portrait+(1-.245*portrait)*u,k=interpolation(knots,world);
    const relief=(noise(world*27.4,seed)*.54+noise(world*71.6+1,seed+2)*.29+noise(world*173,seed+41)*.124+noise(world*467,seed+8)*.063);
    // Move high peaks down, not off the picture, for a true portrait edition.
    skyline[i]=h*(k + rug*relief + portrait*(1-k)*(kind==='massif'?.32:kind==='distant'?.27:.12));
  }
  if(kind==='massif'){massifRelief(c,w,h,portrait,getY,seed);return;}
  const body=new Path2D();body.moveTo(-1,skyline[0]);for(let i=0;i<=samples;i++)body.lineTo(i*w/samples,skyline[i]);
  body.lineTo(w+1,h+1);body.lineTo(-1,h+1);body.closePath();
  c.fillStyle=gr(c,0,h*.37,0,h,[[0,base],[1,foot]]);c.fill(body);
  c.save();c.clip(body);
  // A family of branching, folded flowlines defines the front face. Fold
  // exposure is signed against the dawn light, so hatching stays on the
  // physical slope that produced it, rather than floating across the sky.
  const strips=cap(Math.round(w*(kind==='massif'?.58:.31)),148,668),verts=17;
  const fu=new Float32Array(strips+1),fy=new Float32Array(strips+1),fall=new Float32Array(strips+1),
    drift=new Float32Array(strips+1),ridge=new Float32Array(strips+1),exposure=new Float32Array(strips+1);
  for(let j=0;j<=strips;j++){
    const u=j/strips;fu[j]=u;fy[j]=getY(u);
    fall[j]=Math.max(h*.083,h*(kind==='massif'?.87:kind==='distant'?.78:.94)-fy[j])+h*.035*(1+noise(u*9+1,seed+3));
    drift[j]=w*(.055*noise(u*5.4,seed+7)+.015*noise(u*13,seed+21)-.054)*(kind==='massif'?1:.67);
    ridge[j]=h*(.019*noise(u*21,seed+11)+.008*noise(u*51,seed+43));
    const d=(getY(u+.0035)-getY(u-.0035))/(w*.007);
    exposure[j]=cap(d*.89 + .64*noise(u*51.3,seed+42)+.27*noise(u*107,seed+37),-1.35,1.35);
  }
  function point(j,t){
    const q=Math.sin(Math.PI*t);
    const u=fu[j], tributaries=h*(.041*noise(u*8.2+t*1.8,seed+103) + .019*noise(u*23.1-t*2.4,seed+62)
      + .0072*noise(u*65+t*4.9,seed+83));
    return [u*w+drift[j]*t*(.88+.12*t)+w*.013*Math.sin(t*5+u*18)*q,
      fy[j]+fall[j]*t+(ridge[j]*.44+tributaries)*q];
  }
  function along(u,t) {
    const v=cap(u,0,.999999)*strips,i=v|0,f=v-i,aa=point(i,t),bb=point(i+1,t);
    return [mix(aa[0],bb[0],f),mix(aa[1],bb[1],f)];
  }
  const inkA=kind==='massif'?.39:kind==='distant'?.14:kind==='near'?.24:.23;
  const glowA=kind==='massif'?.34:kind==='distant'?.16:.19;
  const sunward=u=>.23+.77*curve(.39,.84,u);
  for(let j=0;j<strips;j++){
    const u=fu[j],e=exposure[j]*.83+exposure[j+1]*.17,p=[];
    for(let k=0;k<=verts;k++)p.push(point(j,k/verts));
    for(let k=verts;k>=0;k--)p.push(point(j+1,k/verts));
    const g=c.createLinearGradient(0,fy[j],0,fy[j]+fall[j]);
    for(const t of [0,.14,.31,.52,.74,1]){
      const left=point(Math.max(0,j-1),t),right=point(Math.min(strips,j+1),t);
      const slope=cap((right[1]-left[1])/(Math.max(w/strips*.3,Math.abs(right[0]-left[0]))),-2.1,2.1);
      const light=mix(e,slope*.69+noise(u*35+t*3,seed+19)*.27,curve(.015,.49,t));
      const a=Math.min(.47,Math.abs(light)*(light>0?glowA*sunward(u):inkA))*(1-.83*curve(.10,.95,t));
      g.addColorStop(t,'rgba('+(light>0?sun:shade)+','+a+')');
    }
    shape(c,p,g);
  }
  if(detail){
    const marks=Math.min(kind==='massif'?1190:480,Math.round(w*(kind==='massif'?.84:.31)));
    for(let j=0;j<marks;j++) {
      const u=r(),d=cap(u*strips|0,0,strips),upper=r()*.66, len=mix(.022,.139,Math.pow(r(),1.5));
      const pts=[],sgn=r()>.64?-1:1,lean=(exposure[d]>0?-1:1)*mix(.004,.019,r())+(r()-.5)*.005;
      for(let k=0;k<=5;k++){
        const f=k/5, t=upper+len*f, nudge=lean*f+.00085*noise(f*6,j)*f;
        pts.push(along(u+nudge,t));
      }
      const dark=exposure[d]<.25 && sgn===1, a=mix(.09,kind==='massif'?.39:.23,r())*sunward(u);
      stroke(c,pts,'rgba('+(dark?shade:sun)+','+a+')',(.30+.52*r())*unit);
    }
    // Short cross-grain seams on isolated buttresses, not a contour-map overlay.
    const seams=kind==='massif'?64:18;
    for(let s=0;s<seams;s++){
      const u=mix(.40,.995,r()),t=mix(.065,.45,r()),span=mix(.003,.014,r()),bands=2+Math.floor(r()*3);
      for(let k=0;k<bands;k++){
        const pts=[];for(let q=0;q<8;q++)pts.push(along(u+span*q/7,t+k*.0105+(q/7)*.021+.004*noise(q+.2,k+s)));
        stroke(c,pts,'rgba('+sun+','+(.11+.025*r())+')',.41*unit);
      }
    }
  }
  c.restore();
  if(kind==='near'){
    const rng=rand(187), groves=new Path2D();
    for(let x=-1;x<w+2;){
      const n=x/w, y=getY(n), accent=curve(.42,.95,n);
      const ht=(2+accent*8.5)*mix(.44,1.58,rng())*(.68+.36*noise(n*28,22))*unit,hw=ht*mix(.13,.19,rng());
      const lean=(rng()-.47)*ht*.12;
      groves.moveTo(x+lean,y-ht);
      for(let k=1;k<=4;k++){let f=k/4;groves.lineTo(x-hw*f*.47,y-ht+ht*f-ht*.15);groves.lineTo(x-hw*f,y-ht+ht*f);}
      for(let k=4;k>0;k--){let f=k/4;groves.lineTo(x+hw*f,y-ht+ht*f+.22*unit);groves.lineTo(x+hw*f*.49,y-ht+ht*f-ht*.14);}
      groves.closePath();x+=Math.max(1.2,ht*mix(.17,.41,rng()));
    }
    c.fillStyle='#354f51';c.fill(groves);
  }
}
function fog(c,w,h,portrait) {
  // Narrow mist pours between the slopes in several long, irregular banks.
  const r=rand(993);
  for(let i=0;i<14;i++){
    const cx=w*(i%3===0?mix(.08,.60,r()):mix(.55,1.1,r()));
    const yy=mix(.74,.90,r())*h,rx=w*mix(.065,.24,r()), ry=h*mix(.009,.029,r());
    softWash(c,cx,yy,rx,ry,[[0,'rgba(200,210,188,'+mix(.075,.17,r())+')'],[1,'rgba(200,210,188,0)']]);
  }
  // A broad gradient from the unlit valley protects the white editorial copy.
  // It follows the terrain and viewpoint, without any rectangular text scrim.
  softWash(c,-w*.05,h*.53,w*(.95+.2*portrait),h*(.41+.10*portrait),[
    [0,'rgba(9,24,32,.86)'],[.54,'rgba(10,29,36,.68)'],[.78,'rgba(10,28,34,.36)'],[1,'rgba(10,28,34,0)']]);
  const lower=gr(c,0,h*.76,0,h,[[0,'rgba(239,237,224,0)'],[.17,'rgba(222,226,207,.11)'],
    [.36,'rgba(224,228,209,.29)'],[.62,'rgba(235,235,219,.73)'],[.84,'rgba(241,238,227,.965)'],[1,'#f1eee3']]);
  c.fillStyle=lower;c.fillRect(0,h*.76,w,h*.24+1);
}
function paint(c,w,h,doc){
  const portrait=1-curve(.80,1.55,w/h);
  atmosphere(c,w,h,portrait);
  mountain(c,w,h,portrait,{knots:distant,seed:422,rug:.034,base:'#536b70',foot:'#a7b5a7',shade:'58,82,85',sun:'204,205,175',kind:'distant',detail:false});
  softWash(c,w*.79,h*(.603+.07*portrait),w*.43,h*.052,
    [[0,'rgba(195,202,179,.22)'],[.48,'rgba(184,195,176,.10)'],[1,'rgba(184,195,176,0)']]);
  mountain(c,w,h,portrait,{knots:massif,seed:381,rug:.037,base:'#627b7d',foot:'#97aba0',shade:'26,51,62',sun:'224,217,179',kind:'massif',detail:true});
  const pale=gr(c,0,h*.709,0,h*.85,[[0,'rgba(171,188,173,0)'],[.50,'rgba(180,196,177,.14)'],[1,'rgba(180,196,177,0)']]);
  c.fillStyle=pale;c.fillRect(0,h*.709,w,h*.141);
  mountain(c,w,h,portrait,{knots:middle,seed:287,rug:.031,base:'#526c6b',foot:'#82988b',shade:'29,59,63',sun:'172,183,151',kind:'middle',detail:true});
  softWash(c,w*.61,h*.805,w*.38,h*.034,[[0,'rgba(201,211,188,.24)'],[1,'rgba(201,211,188,0)']]);
  mountain(c,w,h,portrait,{knots:close,seed:931,rug:.0195,base:'#354f51',foot:'#59766b',shade:'25,49,52',sun:'153,171,140',kind:'near',detail:false});
  fog(c,w,h,portrait);cloth(c,doc,w,h);
  // Match adjacent paper exactly at the boundary, including when canvas is
  // viewed edge-to-edge without a CSS gradient on top.
  c.fillStyle=gr(c,0,h*.968,0,h,[[0,'rgba(241,238,227,0)'],[1,'#f1eee3']]);c.fillRect(0,h*.968,w,h*.032+1);
}
function drawPlate(c,d,doc){
  const h=760,w=h*d.w/d.h;
  c.setTransform(d.pw/w,0,0,d.ph/h,0,0);paint(c,w,h,doc);c.setTransform(1,0,0,1,0,0);
}
const workerName='folio-descent-engraving';
if(typeof WorkerGlobalScope!=='undefined' && globalThis instanceof WorkerGlobalScope && globalThis.name===workerName){
  globalThis.onmessage=e=>{
    const d=e.data;
    try{
      if(!d || !Number.isInteger(d.id) || !(d.w>1 && d.h>1 && d.pw>=1 && d.ph>=1 && d.pw<=4320 && d.ph<=4320 && d.pw*d.ph<2600000))throw Error('invalid plate');
      const c=new OffscreenCanvas(d.pw,d.ph),cx=c.getContext('2d',{alpha:false});
      drawPlate(cx,d,null);const bitmap=c.transferToImageBitmap();
      globalThis.postMessage({id:d.id,bitmap},[bitmap]);c.width=c.height=1;
    }catch{globalThis.postMessage({id:d?.id,error:true});}
  };
}

export function mountDescent(canvas){
  const doc=canvas?.ownerDocument,win=doc?.defaultView;
  if(!win || typeof canvas.getContext!=='function' || typeof Path2D==='undefined')return empty;
  const c=canvas.getContext('2d');if(!c)return empty;
  canvas.setAttribute('aria-hidden','true');
  const url=new URL(import.meta.url), sameOrigin=/^https?:$/.test(url.protocol)&&url.origin===win.location.origin;
  let canWorker=sameOrigin && typeof win.Worker==='function' && typeof win.OffscreenCanvas==='function';
  let next=0,desired=null,inflight=0,worker=null,timer=0,raf=0,ro,io,dead=false,near=true,lastW=0,lastH=0,lastRatio=0;
  function closeWorker(){if(timer)win.clearTimeout(timer);timer=0;worker?.terminate();worker=null;inflight=0;}
  function mark(d,mode){
    canvas.setAttribute('data-descent-ready','true');canvas.setAttribute('data-descent-renderer',mode);
    canvas.setAttribute('data-descent-edition',String(d.id));
  }
  function size(d){canvas.setAttribute('data-descent-ready','pending');if(canvas.width!==d.pw)canvas.width=d.pw;if(canvas.height!==d.ph)canvas.height=d.ph;}
  function inline(){
    closeWorker();canWorker=false;if(dead || !desired)return;
    try{size(desired);drawPlate(c,desired,doc);mark(desired,'inline');}catch(error){canvas.setAttribute('data-scene-failed','true');canvas.removeAttribute('data-descent-ready');win.console?.warn?.('Decorative descent plate unavailable:',error?.message||String(error));}
  }
  function issue(d){
    if(!canWorker){inline();return;}
    try{
      if(!worker){
        worker=new win.Worker(url,{type:'module',name:workerName});
        worker.onerror=e=>{e.preventDefault?.();inline();};
        worker.onmessageerror=inline;
        worker.onmessage=e=>{
          if(timer)win.clearTimeout(timer);timer=0;inflight=0;
          const m=e.data;
          if(dead || !desired){m?.bitmap?.close?.();closeWorker();return;}
          if(!m || m.error || !m.bitmap){inline();return;}
          if(m.id!==desired.id){m.bitmap.close?.();issue(desired);return;}
          try{size(desired);c.setTransform(1,0,0,1,0,0);c.drawImage(m.bitmap,0,0);mark(desired,'worker');}catch(error){canvas.setAttribute('data-scene-failed','true');canvas.removeAttribute('data-descent-ready');win.console?.warn?.('Decorative descent plate unavailable:',error?.message||String(error));}finally{m.bitmap.close?.();}
          // The static artwork has no further use for a running browser worker.
          closeWorker();
        };
      }
      inflight=d.id;worker.postMessage(d);timer=win.setTimeout(inline,3500);
    }catch{inline();}
  }
  function measure(){
    raf=0;if(dead || !near)return;
    const rect=canvas.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);
    if(w<2 || h<2){desired=null;lastW=lastH=0;return;}
    const ratio=Math.min(win.devicePixelRatio||1,1.55,Math.sqrt(2480000/(w*h)),4300/w,4300/h);
    if(w===lastW && h===lastH && Math.abs(ratio-lastRatio)<.005)return;
    lastW=w;lastH=h;lastRatio=ratio;
    desired={id:++next,w,h,pw:Math.max(1,Math.round(w*ratio)),ph:Math.max(1,Math.round(h*ratio))};
    if(!inflight)issue(desired);
  }
  function schedule(){if(!dead && near && !raf)raf=win.requestAnimationFrame(measure);}
  if(win.IntersectionObserver){
    const y=canvas.getBoundingClientRect(),pad=Math.max(400,win.innerHeight*.95);
    near=y.bottom>=-pad && y.top<=win.innerHeight+pad;
    io=new win.IntersectionObserver(entries=>{const e=entries[entries.length-1];if(e && !dead){near=e.isIntersecting;if(near)schedule();}},{rootMargin:'95% 0px'});
    io.observe(canvas);
  }
  if(win.ResizeObserver){ro=new win.ResizeObserver(schedule);ro.observe(canvas);}
  win.addEventListener('resize',schedule,{passive:true});schedule();
  return ()=>{if(dead)return;dead=true;desired=null;if(raf)win.cancelAnimationFrame(raf);closeWorker();io?.disconnect();ro?.disconnect();win.removeEventListener('resize',schedule);};
}
