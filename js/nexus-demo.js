/*
 * NEXUS / Atlas — an original, bounded demonstration of the native star map.
 * All eight objects are fictional. Nothing is read from disk, persisted,
 * requested from a server, or inferred about the visitor.
 */
const STARS = Object.freeze([
  {id:'atlas', name:'Field atlas', kind:'project', tag:'fieldwork', at:[.469,.493], tagLine:'One small edition, from first light to tree line.', body:'A field guide assembled from walks, observations and photographs. Each star holds one piece of the edition.'},
  {id:'ridge', name:'Ridge notes', kind:'note', tag:'observations', at:[.266,.338], tagLine:'From the field journal', body:'At the ridge the trail goes quiet. Three pale marks on the birch line up exactly with the notch in the hill.'},
  {id:'contour', name:'contours.csv', kind:'file', tag:'terrain', at:[.133,.202], tagLine:'Sample file preview', body:'Three points from the ridge survey.', table:[['point','elevation'],['R01','184 m'],['R02','216 m'],['R03','197 m']]},
  {id:'hour', name:'Blue hour', kind:'idea', tag:'light', at:[.636,.258], tagLine:'An idea for the next edition', body:'Arrange the pictures by the last color to leave the sky, rather than by the time they were taken.'},
  {id:'sound', name:'Sound journal', kind:'note', tag:'listening', at:[.814,.362], tagLine:'A listening note', body:'A finch, two dry branches, the creek below the bridge. Keep a full breath of silence between each sound.'},
  {id:'frame', name:'Choose a frame', kind:'task', tag:'editing', at:[.736,.651], tagLine:'Editorial task', body:'Choose a closing photograph that leaves enough sky for the final line.'},
  {id:'walk', name:'Night walks', kind:'idea', tag:'wayfinding', at:[.477,.764], tagLine:'A route worth returning to', body:'Walk the same path twice: once by sound, once by the shapes the trees leave against the stars.'},
  {id:'trail', name:'Trace the trail', kind:'task', tag:'mapping', at:[.222,.625], tagLine:'Mapping task', body:'Connect the three survey points to the hand-drawn route in the field journal.'}
]);
const EDGES = [
  ['atlas','ridge','Project note'],['atlas','hour','Research idea'],['atlas','frame','Project task'],
  ['atlas','trail','Project task'],['ridge','contour','Survey source'],['contour','trail','Route coordinates'],
  ['hour','sound','Field reference'],['sound','frame','Editorial reference'],['frame','walk','Related idea'],
  ['walk','trail','Wayfinding'],['trail','ridge','Field reference']
];
const BY_ID = new Map(STARS.map(star=>[star.id,star]));
const ADJ = new Map(STARS.map(s=>[s.id,[]]));
EDGES.forEach(([a,b,why])=>{ADJ.get(a).push([b,why]);ADJ.get(b).push([a,why]);});
const KIND = {project:'Project',note:'Note',idea:'Idea',file:'File',task:'Task'};
const ICON = {
  map:'<circle cx="12" cy="12" r="2.4"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-34 12 12)"/>',
  index:'<path d="M7 6h13M7 12h13M7 18h13"/><path d="M3.5 6h.1m-.1 6h.1m-.1 6h.1"/>',
  filter:'<path d="M3 7h8m4 0h6M3 17h3m4 0h11"/><circle cx="13" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  search:'<circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4.4 4.4"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
  fit:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  arrow:'<path d="M5 12h13m-5-5 5 5-5 5"/>',
  chevron:'<path d="m8 10 4 4 4-4"/>',
  close:'<path d="m6 6 12 12m0-12L6 18"/>',
  pin:'<path d="M7.5 4h9v16l-4.5-3-4.5 3z"/>',
  reset:'<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  project:'<path d="m3.5 7 3-2h4l2 2h8v12h-17z"/>',
  note:'<path d="M6 3.5h9l3 3V21H6zM9 11h6m-6 3h6"/>',
  idea:'<path d="m12 3 2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z"/>',
  task:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 2.7 2.7 5.5-6"/>',
  file:'<path d="M6 3.5h8l4 4V21H6zM14 3.5V8h4M9 12h6m-6 3h4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',edit:'<path d="m4 20 5-1L20 8l-4-4L5 15zm9-13 4 4"/>'
};
function ico(k){return '<svg class="nx-icon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+(ICON[k]||'')+'</svg>';}
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const no = n=>String(n).padStart(2,'0');
const ordinal = id=>no(STARS.findIndex(s=>s.id===id)+1);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const SVG_NS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs,parent){const el=document.createElementNS(SVG_NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(parent)parent.appendChild(el);return el;}
// A small, deterministic photographic plate. A single paint, no image
// download, no animation loop and no high-resolution render target on phones.
function renderEmulsion(canvas){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{return;}
  if(!ctx)return;
  const width=360,height=216;canvas.width=width;canvas.height=height;
  let seed=92477;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const fields=[5,13,31,74].map(cols=>{
    const rows=Math.ceil(cols*.7),cols1=cols+1,values=new Float32Array(cols1*(rows+1));
    for(let i=0;i<values.length;i++)values[i]=rand();
    return (x,y)=>{const ax=clamp(x,0,.99999)*cols,ay=clamp(y,0,.99999)*rows,ix=Math.floor(ax),iy=Math.floor(ay),i=ix+iy*cols1;
      let a=ax-ix,b=ay-iy;a=a*a*(3-2*a);b=b*b*(3-2*b);
      return (values[i]+(values[i+1]-values[i])*a)*(1-b)+(values[i+cols1]+(values[i+cols1+1]-values[i+cols1])*a)*b;};
  });
  const image=ctx.createImageData(width,height),pixels=image.data;
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=(i+.5)/width,y=(j+.5)/height;
    const n=.43*fields[0](x,y)+.32*fields[1](x,y)+.17*fields[2](x,y)+.08*fields[3](x,y);
    const center=.73-.53*x+.058*Math.sin(6*x)-.027*Math.cos(4.1*x);
    const d=(y-center+.29*(n-.48))/.135,band=Math.exp(-d*d);
    const split=(y-center+.043+.115*(fields[1](x,y)-.5))/.052;
    const lane=.62+.38*(1-Math.exp(-split*split));
    const luminance=7+2*n+1.2*rand()+band*lane*(2+44*Math.max(.02,n-.32));
    const k=(j*width+i)*4;
    pixels[k]=luminance*.91;pixels[k+1]=luminance+2;pixels[k+2]=luminance*1.08+5;pixels[k+3]=255;
  }
  ctx.putImageData(image,0,0);
  for(let i=0;i<930;i++){
    const x=rand(),y=i<610?.73-.53*x+.058*Math.sin(6*x)-.027*Math.cos(4.1*x)+(rand()+rand()+rand()-1.5)*.18:rand();
    const magnitude=rand();ctx.fillStyle='rgba(222,229,228,'+(.06+.37*Math.pow(magnitude,3)).toFixed(3)+')';
    const size=magnitude>.965?.85:.48;ctx.fillRect(x*width,y*height,size,size);
  }
}
function renderDust(svg) {
  let state=2718;
  const random=()=>((state=(state*1664525+1013904223)>>>0)/4294967296);
  // Batch the faint points into five paths, not hundreds of DOM nodes.
  const field=svgEl('svg',{x:0,y:0,width:'100%',height:'100%',viewBox:'0 0 960 540',preserveAspectRatio:'none','class':'nx-dust'},svg);
  const dust=['','','','',''];
  for(let i=0;i<166;i++){
    const x=(random()*960).toFixed(1),y=(random()*540).toFixed(1),band=Math.min(4,Math.floor(random()*5));
    dust[band]+='M'+x+' '+y+'h.01';
  }
  dust.forEach((d,i)=>svgEl('path',{d,fill:'none',stroke:'#e1e7ec','stroke-linecap':'round','stroke-width':.65+i*.21,opacity:.2+i*.072,'vector-effect':'non-scaling-stroke'},field));
  const grid=svgEl('g',{'class':'nx-grid-lines'},svg);
  [[.47,.48,.382,.348],[.47,.48,.253,.237],[.47,.48,.124,.116]].forEach(([cx,cy,rx,ry])=>{
    svgEl('ellipse', {cx:cx*100+'%',cy:cy*100+'%',rx:rx*100+'%',ry:ry*100+'%'},grid);
  });
  svgEl('line',{x1:'4%',y1:'48%',x2:'96%',y2:'48%'},grid);
  svgEl('line',{x1:'47%',y1:'6%',x2:'47%',y2:'92%'},grid);
  const ticks=svgEl('g',{'class':'nx-map-ticks'},svg);
  for(let i=0;i<=16;i++){
    const x=(4+i*5.75)+'%'; const y=i%4===0?9:5;
    svgEl('line',{x1:x,x2:x,y1:0,y2:y},ticks);
  }
}
let count=0;
const mounted = new WeakMap();

export function mountNexusDemo(container, {staticArtwork = false} = {}) {
  if(!container||!container.ownerDocument)return null;
  if(mounted.has(container))return mounted.get(container);
  const uid='nx-atlas-'+(++count);
  const root=document.createElement('div');
  root.className='nx-demo';
  const canCarry=Boolean(container.ownerDocument.getElementById('bridge-demo'));
  const isEmbedded=Boolean(container.closest('.demo-frame'));if(isEmbedded)root.classList.add('nx-embedded');
  const fallback=document.createDocumentFragment();
  while(container.firstChild)fallback.appendChild(container.firstChild);
  container.appendChild(root);
  const markerUrl=new URL('../assets/nexus-mark.svg',import.meta.url).href;
  root.innerHTML=`
    <div class="nx-window" role="region" aria-label="NEXUS interactive preview">
      <div class="nx-titlebar">
        <div class="nx-brand"><img src="${esc(markerUrl)}" width="31" height="31" alt="" aria-hidden="true"><b>NEXUS</b><i aria-hidden="true"></i><span>Atlas workspace</span></div>
        <span class="nx-preview-label"><i aria-hidden="true"></i>${isEmbedded?'In this tab':'Interactive preview'}</span>
      </div>
      <div class="nx-tools">
        <div class="nx-switch" role="group" aria-label="Workspace view">
          <button type="button" data-nx="map" aria-pressed="true">${ico('map')}<span>Map</span></button>
          <button type="button" data-nx="index" aria-pressed="false">${ico('index')}<span>Index</span></button>
        </div>
        <div class="nx-browse">
          <label class="nx-type">${ico('filter')}<select class="nx-filter" aria-label="Filter sample stars by type"><option value="">All types</option><option value="bookmarked">Bookmarked</option>${Object.keys(KIND).map(k=>'<option value="'+k+'">'+({project:'Projects',note:'Notes',idea:'Ideas',task:'Tasks',file:'Files'}[k])+'</option>').join('')}</select>${ico('chevron')}</label>
          <label class="nx-search">${ico('search')}<input type="search" class="nx-query" aria-label="Search sample stars" placeholder="Search stars…" autocomplete="off" spellcheck="false" maxlength="100" enterkeyhint="search"></label>
        </div>
      </div>
      <div class="nx-workspace">
        <div class="nx-chart-wrap">
          <div class="nx-chart" role="group" aria-label="Interactive constellation" aria-describedby="${uid}-hint">
            <div class="nx-atmosphere" aria-hidden="true"></div><canvas class="nx-emulsion" aria-hidden="true"></canvas>
            <svg class="nx-sky-plate" aria-hidden="true" focusable="false"></svg>
            <svg class="nx-links" aria-hidden="true" focusable="false"></svg>
            <div class="nx-stars" role="group" aria-label="Sample stars"></div>
            <span class="nx-chart-title" aria-hidden="true"><i></i> Atlas / 01</span>
            <span class="nx-north" aria-hidden="true"><b>N</b><i></i></span>
            <div class="nx-empty-map" hidden><b>No stars in view</b><span>Try another name, tag or type.</span><button type="button" data-nx="clear">Clear filters</button></div>
            <div class="nx-chart-bottom">
              <span class="nx-map-hint" id="${uid}-hint">Select a star to inspect it.</span>
              <div class="nx-zoom" role="group" aria-label="Star map zoom">
                <button type="button" data-nx="out" aria-label="Zoom out" title="Zoom out">${ico('minus')}</button>
                <span class="nx-level" aria-hidden="true">100%</span>
                <button type="button" data-nx="in" aria-label="Zoom in" title="Zoom in">${ico('plus')}</button>
                <i aria-hidden="true"></i>
                <button type="button" data-nx="fit" aria-label="Fit visible stars" title="Fit visible stars">${ico('fit')}</button>
              </div>
            </div>
          </div>
          <div class="nx-star-index" role="group" aria-label="Star index" hidden></div>
        </div>
        <div class="nx-inspector" role="region" aria-label="Star details"></div>
      </div>
      <div class="nx-foot">
        <span class="nx-tally"></span>
        <span class="nx-local">Sample data only</span>
        <button data-nx="reset" type="button">${ico('reset')}<span>Reset preview</span></button>
      </div>
      <span class="nx-sr" role="status" aria-live="polite" aria-atomic="true"></span>
    </div>`;
  const q=s=>root.querySelector(s);
  const input=q('.nx-query'), filter=q('.nx-filter'), chart=q('.nx-chart'), starsLayer=q('.nx-stars');
  const sky=q('.nx-sky-plate'), lines=q('.nx-links'), indexEl=q('.nx-star-index'), detail=q('.nx-inspector');
  renderDust(sky);
  const lineEls=EDGES.map(()=>svgEl('line',{class:'nx-edge'},lines));
  const starEls=new Map(STARS.map(star=>{
    const b=document.createElement('button');
    b.type='button'; b.className='nx-star nx-star-'+star.kind+(canCarry&&star.id==='ridge'?' nx-bridge-star':'');b.dataset.star=star.id;
    b.innerHTML='<span class="nx-star-graphic" aria-hidden="true"><i class="nx-ring"></i><i class="nx-ray"></i><i class="nx-core"></i></span><span class="nx-star-caption">'+esc(star.name)+'<small class="nx-star-kind" aria-hidden="true">'+KIND[star.kind]+'</small></span>';
    b.setAttribute('aria-label',star.name+', '+KIND[star.kind]+(canCarry&&star.id==='ridge'?'. Includes sample handoff to OfflineBridge.':''));b.title=star.name+' · '+KIND[star.kind]+(canCarry&&star.id==='ridge'?' · Sample handoff':'');starsLayer.append(b);
    return [star.id,b];
  }));
  const controller = new AbortController();
  const listen=(el,ev,fn,options={})=>el.addEventListener(ev,fn,{...options,signal:controller.signal});
  let view='map',selected='atlas',activeFocus=false,editing=false,zoom=1,camX=.5,camY=.5;
  let done=new Set(['trail']),bookmarks=new Set(),notes=new Map(),drafts=new Map(),shown=STARS.slice();
  let pan=null,suppressClick=false,resize=null,plateObserver=null,destroyed=false,tween=0,targetCamera=null;
  const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const taskIds=['trail','frame'];
  const level=q('.nx-level'), hint=q('.nx-map-hint'), empty=q('.nx-empty-map');
  const indexBtn=q('[data-nx="index"]'), mapBtn=q('[data-nx="map"]');
  function say(text){q('.nx-sr').textContent=text;}
  function visibleSet(){return new Set(shown.map(s=>s.id));}
  function bodyOf(s){return notes.has(s.id)?notes.get(s.id):s.body;}
  function projectProgress(){return taskIds.reduce((n,id)=>n+(done.has(id)?1:0),0);}
  function renderIndex(){
    if(view!=='index')return;
    const head='<div class="nx-index-top"><span>Workspace index</span><span>'+no(shown.length)+(shown.length===1?' object':' objects')+'</span></div>';
    if(!shown.length){indexEl.innerHTML=head+'<div class="nx-index-empty"><b>No matching stars</b><p>Try another name, tag or type.</p><button type="button" data-nx="clear">Clear filters</button></div>';return;}
    indexEl.innerHTML=head+'<div class="nx-index-list">'+shown.map(s=>{
      const text=s.kind==='task'?(done.has(s.id)?'Completed':'Open task'):KIND[s.kind];
      return '<button type="button" class="nx-index-row'+(canCarry&&s.id==='ridge'?' nx-bridge-star':'')+'" data-pick="'+s.id+'" aria-pressed="'+(selected===s.id)+'"><span class="nx-row-icon">'+ico(s.kind)+'</span><span><b>'+esc(s.name)+'</b><small>'+text+' <i>·</i> '+esc(s.tag)+'</small></span><span class="nx-row-no">'+ordinal(s.id)+'</span>'+ico('arrow')+'</button>';
    }).join('')+'</div>';
  }
  function relatedRows(s){
    const links=ADJ.get(s.id);
    return '<div class="nx-related"><div class="nx-ins-subhead">Connected stars <span>'+no(links.length)+'</span></div><div class="nx-related-list">'+links.map(([target,why])=>{
      const t=BY_ID.get(target);
      return '<button type="button" data-related="'+t.id+'" aria-label="Inspect '+esc(t.name)+', '+esc(why)+'" title="'+esc(why)+'">'+ico(t.kind)+'<span>'+esc(t.name)+'</span>'+ico('arrow')+'</button>';
    }).join('')+'</div></div>';
  }
  function renderDetails() {
    const s=BY_ID.get(selected);
    if(!s){detail.innerHTML='<div class="nx-ins-home"><span class="nx-ins-eyebrow">'+ico('map')+' Star inspector</span><h3 tabindex="-1">Open a star.</h3><p>Choose a point on the map or open its entry in the index.</p></div>';return;}
    const top='<div class="nx-ins-top"><span class="nx-ins-eyebrow">'+ico(s.kind)+KIND[s.kind]+' <i>/</i> '+ordinal(s.id)+'</span><button type="button" class="nx-bookmark" data-nx="bookmark" aria-label="'+(bookmarks.has(s.id)?'Remove bookmark for ':'Bookmark ')+esc(s.name)+'" aria-pressed="'+bookmarks.has(s.id)+'" title="'+(bookmarks.has(s.id)?'Remove sample bookmark':'Bookmark this sample star')+'">'+ico('pin')+'</button></div>';
    const title='<h3 tabindex="-1">'+esc(s.name)+'</h3>';
    let content='';
    if(s.kind==='project'){
      const progress=projectProgress();
      content='<p class="nx-body">'+esc(s.tagLine)+'</p><div class="nx-task-group"><div class="nx-progress-label"><span>Edition checklist</span><b>'+progress+' / '+taskIds.length+'</b></div><div class="nx-progress-bar" aria-hidden="true"><i style="width:'+100*progress/taskIds.length+'%"></i></div>'+taskIds.map(taskId=>{
        const t=BY_ID.get(taskId);
        return '<label class="nx-checkline"><input type="checkbox" data-task="'+t.id+'" '+(done.has(t.id)?'checked':'')+'><span>'+esc(t.name)+'</span></label>';
      }).join('')+'</div>';
    }else if(s.kind==='note'&&editing){
      content='<div class="nx-edit-wrap"><label for="'+uid+'-edit">Edit sample note</label><textarea id="'+uid+'-edit" maxlength="800" rows="4" aria-describedby="'+uid+'-edit-help" spellcheck="true">'+esc(drafts.has(s.id)?drafts.get(s.id):bodyOf(s))+'</textarea><p id="'+uid+'-edit-help" class="nx-edit-help">Sample edits stay in this tab and reset on reload.</p><div class="nx-note-actions"><button type="button" data-nx="save" class="nx-action nx-action-solid">'+ico('check')+'Save note</button><button type="button" data-nx="cancel-edit" class="nx-action">Cancel</button></div></div>';
    }else if(s.kind==='note'){
      content='<p class="nx-body nx-writing">'+esc(bodyOf(s))+'</p><button type="button" data-nx="edit" class="nx-action">'+ico('edit')+'Edit sample note</button>';
    }else if(s.kind==='file'){
      content='<p class="nx-body">'+esc(s.body)+'</p><table class="nx-file-table"><caption class="nx-sr">Sample contents of '+esc(s.name)+'</caption><thead><tr>'+s.table[0].map(c=>'<th scope="col">'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+s.table.slice(1).map(row=>'<tr>'+row.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    }else if(s.kind==='task'){
      content='<p class="nx-body">'+esc(s.body)+'</p><label class="nx-checkline nx-task-only"><input type="checkbox" data-task="'+s.id+'" '+(done.has(s.id)?'checked':'')+'><span>'+(done.has(s.id)?'Completed':'Mark as complete')+'</span></label>';
    }else{
      content='<p class="nx-body nx-writing">'+esc(s.body)+'</p><span class="nx-field-tag">#'+esc(s.tag)+'</span>';
    }
    const trailHint=canCarry&&s.id==='atlas'?'<small class="nx-trail-hint"><i aria-hidden="true"></i>Ridge notes leads to a sample bridge handoff.</small>':'';
    const carry=canCarry&&s.id==='ridge'&&!editing
      ? '<div class="nx-carry"><button type="button" data-nx="carry" aria-describedby="'+uid+'-carry-hint"><span class="nx-carry-point" aria-hidden="true"></span>Carry sample to the bridge '+ico('arrow')+'</button><small id="'+uid+'-carry-hint">OfflineBridge simulation. Your edits stay here.</small></div>'
      : '';
    detail.innerHTML=top+title+content+trailHint+carry+(editing?'':relatedRows(s));
  }
  function updateTally(set){
    const links=EDGES.filter(([a,b])=>set.has(a)&&set.has(b)).length;
    q('.nx-tally').textContent=shown.length+' '+(shown.length===1?'star':'stars')+' · '+links+' '+(links===1?'connection':'connections');
  }
  function draw() {
    if(destroyed)return;
    const match=visibleSet(),neighbors=new Set((ADJ.get(selected)||[]).map(v=>v[0]));
    const points=new Map();
    const w=chart.clientWidth||640,h=chart.clientHeight||365;
    const chartPadX=clamp(44/w,.045,.16),chartPadY=clamp(42/h,.065,.16);
    STARS.forEach(s=>{
      const [px,py]=s.at;
      const x=.5+(px-camX)*zoom,y=.5+(py-camY)*zoom;
      points.set(s.id,[x,y]); const node=starEls.get(s.id);
      node.style.left=(x*100).toFixed(3)+'%';node.style.top=(y*100).toFixed(3)+'%';
      const isCurrent=s.id===selected,near=neighbors.has(s.id),inSet=match.has(s.id);
      const inside=x>=chartPadX*.55&&x<=1-chartPadX*.55&&y>=Math.max(.102,chartPadY*.45)&&y<=Math.min(1-52/h,1-chartPadY*.45);
      node.hidden=!inSet||!inside;node.classList.toggle('nx-is-selected',isCurrent);
      node.classList.toggle('nx-is-muted',activeFocus&&!isCurrent&&!near);
      node.classList.toggle('nx-is-neighbor',activeFocus&&near);
      node.classList.toggle('nx-dense-label',(zoom<.86||w<316&&zoom<1.05)&&!isCurrent&&['contour','trail','frame'].includes(s.id));
      node.classList.toggle('nx-label-above',y>.68);
      node.classList.toggle('nx-label-left',x>.78);node.classList.toggle('nx-label-right',x<.19);
      node.setAttribute('aria-pressed',String(isCurrent));
    });
    EDGES.forEach(([a,b],i)=>{
      const [x1,y1]=points.get(a),[x2,y2]=points.get(b),line=lineEls[i];
      line.setAttribute('x1',x1*100+'%');line.setAttribute('y1',y1*100+'%');line.setAttribute('x2',x2*100+'%');line.setAttribute('y2',y2*100+'%');
      line.style.display=match.has(a)&&match.has(b)?'':'none';line.classList.toggle('nx-is-active',activeFocus&&(a===selected||b===selected));line.classList.toggle('nx-is-muted',activeFocus&&a!==selected&&b!==selected);
    });
    empty.hidden=shown.length!==0;hint.textContent=shown.length?activeFocus?'Follow a line to a related star.':'Select a star to inspect it.':'';
    level.textContent=Math.round(zoom*100)+'%';
    q('[data-nx="out"]').disabled=zoom<=.66||!shown.length;
    q('[data-nx="in"]').disabled=zoom>=2.39||!shown.length;
    q('[data-nx="fit"]').disabled=!shown.length;
    chart.classList.toggle('nx-can-pan',zoom>1.02);chart.classList.toggle('nx-detail-zoom',zoom>=1.35);updateTally(match);
    // Declutter the compact chart after layout/font changes. Star controls
    // remain real buttons and expose the full accessible name in the index.
    // Prioritize the selected star, then its direct connections; never make
    // a conflicting label moves above its star where possible. Its full name
    // remains available when focused or opened in the complete index.
    if(view==='map'&&chart.clientWidth>0)arrangeCaptions(points,neighbors);
  }
  function arrangeCaptions(points,neighbors){
    const chartRect=chart.getBoundingClientRect(),bottom=q('.nx-chart-bottom').getBoundingClientRect();
    const overlaps=(a,b,p=3)=>a.left<b.right+p&&a.right+p>b.left&&a.top<b.bottom+p&&a.bottom+p>b.top;
    const nodes=STARS.map(s=>({s,node:starEls.get(s.id),point:points.get(s.id)})).filter(v=>!v.node.hidden);
    const priority=v=>v.s.id===selected?0:neighbors.has(v.s.id)?1:2;
    nodes.sort((a,b)=>priority(a)-priority(b));
    const centers=nodes.map(v=>{const [x,y]=v.point,cx=chartRect.left+x*chartRect.width,cy=chartRect.top+y*chartRect.height;return {...v,cx,cy,box:{left:cx-9,right:cx+9,top:cy-9,bottom:cy+9}};});
    // Batch geometry reads before writes so an animated camera doesn't
    // force layout repeatedly for each individual star.
    const captions=centers.map(v=>{
      const cap=v.node.querySelector('.nx-star-caption'),rect=cap.getBoundingClientRect();
      return {...v,cap,w:rect.width,h:rect.height,dense:v.node.classList.contains('nx-dense-label')};
    });
    const placed=[];
    for(const item of captions){
      const {node,s,point,cap,w,h,cx,cy,dense}=item;
      const preferAbove=point[1]>.68;
      node.classList.remove('nx-label-collision');cap.style.removeProperty('--nx-caption-shift');
      if(dense)continue;
      const a=point[0]>.78?.75:point[0]<.19?.25:.5,gap=s.id===selected?21:11;
      const test=above=>{
        const baseLeft=cx-w*a,offset=Math.max(chartRect.left+6-baseLeft,0)-Math.max(baseLeft+w-chartRect.right+6,0);
        const top=above?cy-gap-h:cy+gap,r={left:baseLeft+offset,right:baseLeft+offset+w,top,bottom:top+h};
        const fit=r.top>=chartRect.top+26&&r.bottom<=bottom.top-2&&!placed.some(box=>overlaps(r,box,5))&&!centers.some(v=>v.s.id!==s.id&&overlaps(r,v.box,2));
        cap.style.setProperty('--nx-caption-shift',offset+'px');node.classList.toggle('nx-label-above',above);
        if(fit)placed.push(r);
        return fit;
      };
      if(!test(preferAbove)&&!test(!preferAbove))node.classList.add('nx-label-collision');
    }
  }
  function stopTravel(){
    if(tween)cancelAnimationFrame(tween);tween=0;targetCamera=null;
  }
  function glideTo(z,x,y){
    stopTravel();
    if(staticArtwork||reduced?.matches||document.hidden||!('requestAnimationFrame' in window)){
      zoom=z;camX=x;camY=y;draw();return;
    }
    const start=performance.now(),from=[zoom,camX,camY];targetCamera={z,x,y};
    function frame(now){
      tween=0;if(destroyed||!targetCamera)return;
      const t=clamp((now-start)/260,0,1),e=1-(1-t)*(1-t)*(1-t);
      zoom=from[0]+(z-from[0])*e;camX=from[1]+(x-from[1])*e;camY=from[2]+(y-from[2])*e;draw();
      if(t<1)tween=requestAnimationFrame(frame);else targetCamera=null;
    }
    tween=requestAnimationFrame(frame);
  }
  function updateQuery(announce=true){
    stopTravel();
    const text=input.value.trim().toLocaleLowerCase();const atoms=text.split(/\s+/).filter(Boolean);
    shown=STARS.filter(s=>{
      const hay=[s.name,s.kind,s.tag,bodyOf(s)].join(' ').toLocaleLowerCase();
      return (!filter.value||s.kind===filter.value||(filter.value==='bookmarked'&&bookmarks.has(s.id)))&&atoms.every(a=>hay.includes(a.replace(/^#/,'')));
    });
    if(!shown.some(s=>s.id===selected)){selected=shown[0]?.id||null;editing=false;activeFocus=false;}
    zoom=1;camX=.5;camY=.5;renderIndex();renderDetails();draw();
    if(announce)say(shown.length+' matching '+(shown.length===1?'star.':'stars.'));
  }
  function setFocus(id,origin='map'){
    if(!BY_ID.has(id))return;
    // A related star may sit outside the current filter; following a real
    // connection reveals that star instead of leaving a blank hidden target.
    let cleared=false;
    if(!shown.some(s=>s.id===id)){input.value='';filter.value='';shown=STARS.slice();cleared=true;}
    selected=id;activeFocus=true;editing=false;
    const s=BY_ID.get(id);
    if(zoom>1.05||targetCamera?.z>1.05){const [x,y]=s.at;glideTo(targetCamera?.z??zoom,x+(camX-x)*.24,y+(camY-y)*.24);}
    renderDetails();detail.scrollTop=0;renderIndex();draw();
    if(origin==='details')detail.querySelector('h3')?.focus({preventScroll:true});
    if(origin==='index')indexEl.querySelector('[data-pick="'+id+'"]')?.focus({preventScroll:true});
    say((cleared?'Filters cleared. ':'')+KIND[s.kind]+': '+s.name+'. '+ADJ.get(id).length+' connected stars.');
  }
  function clearInspection(focusControl=false){
    if(!selected)return;
    selected=null;activeFocus=false;editing=false;renderDetails();renderIndex();draw();
    if(focusControl)(view==='map'?mapBtn:indexBtn).focus({preventScroll:true});
    say('Selection cleared. Choose a star to inspect it.');
  }
  function changeView(next){
    if(view===next)return;
    view=next;chart.hidden=view!=='map';indexEl.hidden=view!=='index';
    mapBtn.setAttribute('aria-pressed',String(view==='map'));indexBtn.setAttribute('aria-pressed',String(view==='index'));
    renderIndex();draw();say(view==='map'?'Constellation map.':'Workspace index, '+shown.length+' stars.');
  }
  function adjustZoom(factor) {
    const base=targetCamera||{z:zoom,x:camX,y:camY};
    const next=Math.round(clamp(base.z*factor,.65,2.4)*100)/100;let x=base.x,y=base.y;
    const s=BY_ID.get(selected);
    if(factor>1&&s){x+=(s.at[0]-x)*.42;y+=(s.at[1]-y)*.42;}
    if(next<1.08)x=y=.5;
    glideTo(next,x,y);say('Map zoom '+Math.round(next*100)+' percent.');
  }
  function fit(){
    const x=shown.map(s=>s.at[0]),y=shown.map(s=>s.at[1]);if(!x.length)return;
    if(shown.length===STARS.length)glideTo(1,.5,.5);
    else{
      const l=Math.min(...x),r=Math.max(...x),t=Math.min(...y),b=Math.max(...y);
      const width=chart.clientWidth||640,pad=clamp(82/width,.12,.24);
      const z=clamp(Math.min((1-2*pad)/Math.max(.12,r-l),.63/Math.max(.1,b-t)),.65,1.75);
      glideTo(z,(l+r)/2,(t+b)/2);
    }
    say('Visible stars fitted to the map.');
  }
  function reset(){
    selected='atlas';activeFocus=false;editing=false;done=new Set(['trail']);notes=new Map();drafts=new Map();bookmarks=new Set();
    input.value='';filter.value='';if(view!=='map')changeView('map');updateQuery(false);say('The sample workspace has been reset.');
  }
  function endEditing(save){
    const textarea=detail.querySelector('textarea');
    if(save&&textarea)notes.set(selected,textarea.value.slice(0,800));
    drafts.delete(selected);editing=false;
    if(save&&input.value.trim())updateQuery(false);else renderDetails();
    (detail.querySelector('[data-nx="edit"]')||detail.querySelector('h3'))?.focus({preventScroll:true});
    say(save?'Sample note saved for this preview.':'Edit cancelled.');
  }
  listen(root,'click',event=>{
    const target=event.target.closest('button');
    if(!target){
      if(event.target.closest('.nx-chart')&&!event.target.closest('.nx-zoom,.nx-empty-map')&&!suppressClick)clearInspection();
      return;
    }
    if(!root.contains(target))return;
    if(suppressClick&&target.closest('.nx-chart')&&!target.closest('.nx-zoom')){event.preventDefault();return;}
    if(target.dataset.star)return setFocus(target.dataset.star,'map');
    if(target.dataset.pick)return setFocus(target.dataset.pick,'index');
    if(target.dataset.related)return setFocus(target.dataset.related,'details');
    switch(target.dataset.nx){
      case 'map':case 'index':return changeView(target.dataset.nx);
      case 'clear':input.value='';filter.value='';updateQuery();input.focus({preventScroll:true});return;
      case 'out':return adjustZoom(1/1.25);case 'in':return adjustZoom(1.25);case 'fit':return fit();
      case 'reset':return reset();
      case 'carry':
        if(canCarry&&selected==='ridge'&&!editing){
          // Presence of a shared static sample only. Never include the note
          // body, draft, user query, or any other user-provided value.
          container.ownerDocument.dispatchEvent(new CustomEvent('portfolio:carry-note',{detail:{id:'ridge',title:'Ridge notes'}}));
          say('Original field note selected for the OfflineBridge simulation.');
        }
        return;
      case 'bookmark':{
        if(!selected)return;
        if(bookmarks.has(selected))bookmarks.delete(selected);else bookmarks.add(selected);
        const current=BY_ID.get(selected),pinned=bookmarks.has(selected);
        target.setAttribute('aria-pressed',String(pinned));target.setAttribute('aria-label',(pinned?'Remove bookmark for ':'Bookmark ')+current.name);target.title=pinned?'Remove sample bookmark':'Bookmark this sample star';
        if(filter.value==='bookmarked'&&!pinned){updateQuery(false);filter.focus({preventScroll:true});}
        say((pinned?'Bookmarked ':'Removed bookmark for ')+current.name+'.');return;
      }
      case 'edit':editing=true;renderDetails();detail.querySelector('textarea')?.focus({preventScroll:true});return;
      case 'save':return endEditing(true);case 'cancel-edit':return endEditing(false);
    }
  });
  listen(root,'change',event=>{
    if(event.target===filter)return updateQuery();
    const id=event.target.dataset.task;if(!taskIds.includes(id))return;
    if(event.target.checked)done.add(id);else done.delete(id);
    renderIndex();
    const countEl=detail.querySelector('.nx-progress-label b'),bar=detail.querySelector('.nx-progress-bar i');
    if(countEl)countEl.textContent=projectProgress()+' / '+taskIds.length;
    if(bar)bar.style.width=(100*projectProgress()/taskIds.length)+'%';
    if(BY_ID.get(selected)?.kind==='task')event.target.nextElementSibling.textContent=done.has(id)?'Completed':'Mark as complete';
    say(BY_ID.get(id).name+(done.has(id)?' completed.':' reopened.')+' '+projectProgress()+' of 2 project tasks complete.');
  });
  listen(input,'input',()=>updateQuery());
  listen(detail,'input',event=>{if(editing&&event.target.matches('textarea'))drafts.set(selected,event.target.value.slice(0,800));});
  listen(root,'keydown',event=>{
    const tgt=event.target,form=tgt.matches('input,select,textarea');
    if(editing&&tgt.matches('textarea')&&(event.key==='Escape'||((event.metaKey||event.ctrlKey)&&event.key==='Enter'))){event.preventDefault();return endEditing(event.key!=='Escape');}
    if(tgt===input&&event.key==='Escape'){event.preventDefault();input.value='';return updateQuery();}
    if(!form&&((event.key==='/'&&!event.ctrlKey&&!event.metaKey)||((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'))){event.preventDefault();input.focus();return;}
    if(tgt===input&&event.key==='Enter'&&shown.length){
      event.preventDefault();const id=shown.find(s=>s.id===selected)?.id||shown[0].id;
      setFocus(id,view==='index'?'index':'map');
      if(view==='map')starEls.get(id)?.focus({preventScroll:true});return;
    }
    if(form||event.altKey||event.metaKey||event.ctrlKey)return;
    if(event.key==='Escape'&&selected){event.preventDefault();return clearInspection(true);}
    if(tgt.closest('.nx-chart')&&['+','=','-','0'].includes(event.key)){
      event.preventDefault();if(event.key==='0')fit();else adjustZoom(event.key==='-'?1/1.25:1.25);return;
    }
    // Native Tab reaches every star. Arrows move by spatial direction.
    if(!tgt.dataset.star||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    const s=BY_ID.get(tgt.dataset.star),vec={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    const w=chart.clientWidth||1,h=chart.clientHeight||1;
    const ranked=shown.filter(n=>n.id!==s.id&&!starEls.get(n.id).hidden).map(n=>{
      const dx=(n.at[0]-s.at[0])*w,dy=(n.at[1]-s.at[1])*h,along=dx*vec[0]+dy*vec[1],perp=Math.abs(dx*vec[1]-dy*vec[0]);
      return {n,along,rank:Math.hypot(dx,dy)+perp*1.6};
    }).filter(v=>v.along>2).sort((a,b)=>a.rank-b.rank);
    if(ranked.length){event.preventDefault();starEls.get(ranked[0].n.id)?.focus({preventScroll:true});}
  });
  listen(chart,'pointerdown',e=>{
    suppressClick=false;
    if(zoom<=1.02||e.button!==0||e.target.closest('button,input,select'))return;
    stopTravel();pan={pid:e.pointerId,x:e.clientX,y:e.clientY,cx:camX,cy:camY,drag:false};
  });
  listen(chart,'pointermove',e=>{
    if(!pan||e.pointerId!==pan.pid)return;
    if(!e.buttons&&e.pointerType==='mouse'){pan=null;chart.classList.remove('nx-is-dragging');return;}
    const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
    if(!pan.drag&&Math.hypot(dx,dy)<6)return;
    if(!pan.drag&&e.pointerType==='touch'&&Math.abs(dy)>Math.abs(dx)*.85){pan=null;return;}
    if(!pan.drag){pan.drag=true;chart.classList.add('nx-is-dragging');try{chart.setPointerCapture(e.pointerId);}catch{}}
    camX=clamp(pan.cx-dx/Math.max(1,chart.clientWidth)/zoom,.05,.95);
    camY=clamp(pan.cy-dy/Math.max(1,chart.clientHeight)/zoom,.05,.95);draw();
  });
  function releasePan(e){if(!pan||e.pointerId!==pan.pid)return;suppressClick=pan.drag;pan=null;chart.classList.remove('nx-is-dragging');if(suppressClick)setTimeout(()=>{suppressClick=false;},0);}
  listen(chart,'pointerup',releasePan);listen(chart,'pointercancel',releasePan);
  if('ResizeObserver' in window){resize=new ResizeObserver(draw);resize.observe(root);resize.observe(chart);}else listen(window,'resize',draw);
  if(document.fonts?.ready)document.fonts.ready.then(()=>{if(!destroyed)draw();});
  listen(document,'visibilitychange',()=>{if(!document.hidden)draw();});
  if(!staticArtwork && 'IntersectionObserver' in window){
    plateObserver=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){plateObserver?.disconnect();plateObserver=null;if(!destroyed)renderEmulsion(q('.nx-emulsion'));}
    },{rootMargin:'220px 0px'});
    plateObserver.observe(root);
  }else if(!staticArtwork) renderEmulsion(q('.nx-emulsion'));
  renderDetails();draw();
  const handle={destroy(){if(destroyed)return;destroyed=true;stopTravel();controller.abort();resize?.disconnect();plateObserver?.disconnect();root.remove();container.appendChild(fallback);mounted.delete(container);}};
  mounted.set(container,handle);return handle;
}
