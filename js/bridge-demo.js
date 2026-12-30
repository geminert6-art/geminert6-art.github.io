/** OfflineBridge's in-page transfer desk. Every example is made in memory.
 * There is deliberately no file picker, network, storage, clipboard or device API.
 */
const mounts = new WeakMap();
let instance = 0;

const paths = {
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 6m-2-7V4m0 6h6"/>',
  check: '<path d="m4.5 12 4.7 4.6L19.5 6.5"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2.2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v15l-6 2-6-2-6 2zM9 3v15m6-13v15"/>',
  notes: '<path d="M5 3.5h10.3l3.7 4v13H5zM15 3.5v4.3h4m-11 4h7.5m-7.5 4h5"/>',
  profile: '<path d="M3.5 18.5h17M4 15l4.4-5.8 3.9 2.6 4-6.4 3.7 5.1"/>',
  receive: '<path d="M12 2v11m-4-4 4 4 4-4M5 13l-2 4v3h18v-3l-2-4m-15 4h5l1 1h4l1-1h5"/>',
  send: '<path d="m3 10 17-7-6.4 17-2.4-7.4L3 10Z"/><path d="m11 12.6 9-9"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="m7 4 12 8-12 8z"/>',
  stop: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  leaf: '<path d="M5 16C3 7 12 4 20 4c-1 8-5 16-13 14m-3 3L16 8"/>',
  star: '<path d="M12 2.7v18.6M2.7 12h18.6m-15.8-6.5 13 13m0-13-13 13"/>',
};
function icon(name) {
  return `<svg class="ob-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ''}</svg>`;
}
function makeSamples() {
  const encoder = new TextEncoder();
  const contours = Array.from({length: 10}, (_, i) => {
    const pts = Array.from({length: 30}, (_, k) => {
      const a = k * Math.PI / 14.5;
      return `${(97 + Math.cos(a) * (18 + i * 8 + 3 * Math.sin(3*a))).toFixed(1)},${(70 + Math.sin(a) * (11 + i * 5 + 2 * Math.cos(5*a))).toFixed(1)}`;
    });
    return `<polygon points="${pts.join(' ')}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140"><title>Illustrated sample trail</title><rect width="200" height="140" fill="#f1efe2"/><g fill="none" stroke="#5a725b" stroke-width="1">${contours}</g><path d="M18 104 Q65 64 87 73 T175 30" fill="none" stroke="#9d6636" stroke-width="2" stroke-dasharray="3 3"/></svg>\n`;
  const notes = '# Field notes\n\nA cedar needle on the desk. Fold the sample map at the river. Take the footbridge one board at a time. Leave the other bank as you found it.\n\nThis text was generated for the OfflineBridge portfolio preview. It is not a document from your device.\n';
  const csv = 'distance_m,elevation_m\n' + Array.from({length: 97}, (_, i) => `${i*10},${(42+Math.sin(i/8)*3+Math.cos(i/14)*8+i/10).toFixed(1)}`).join('\n') + '\n';
  return [
    {id:'map', name:'trail-map.svg', type:'Vector map', icon:'map', source:svg},
    {id:'notes', name:'field-notes.md', type:'Field journal', icon:'notes', source:notes},
    {id:'ridge', name:'ridgeline.csv', type:'Elevation profile', icon:'profile', source:csv},
  ].map(({source, ...f}) => ({...f, bytes:encoder.encode(source)}));
}
// The handoff carries a fixed public sample, never text or names from the visitor
// (including arbitrary CustomEvent detail). It illustrates the workflow without
// pretending to export any real NEXUS data.
function makeCarriedSample() {
  const source='# NEXUS field note\n\nRidge notes\n\nAt the ridge the trail goes quiet. Three pale marks on the birch line up exactly with the notch in the hill.\n\nA fictional note generated for the two portfolio demonstrations. It contains no visitor files or data.\n';
  return {id:'atlas-note', name:'NEXUS field note.md', type:'Atlas sample', icon:'star', bytes:new TextEncoder().encode(source)};
}
function pretty(n) {
  return n < 1024 ? `${n} B` : `${(n/1024).toFixed(1)} KiB`;
}
function countLabel(n) { return `${n} ${n === 1 ? 'file' : 'files'}`; }
function hex(buffer) { return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2,'0')).join(''); }
const btn = (action, label, symbol, primary=false) => `<button type="button" class="ob-btn${primary ? ' ob-primary' : ''}" data-ob-action="${action}">${symbol ? icon(symbol) : ''}<span>${label}</span></button>`;

// Survey-plate illustration: two in-memory device roles and a point that follows
// the sampled crossing. The route is decorative; its state is also given in text.
function crossing() {
  const contours = Array.from({length: 8}, (_, i) => `<path d="M${-26+i*9} -6q45 23 23 48t32 60q15 12 9 51M${374-i*8} -7q-45 30-23 53t-12 54q-17 17-12 55"/>`).join('');
  const planks = Array.from({length: 15}, (_, i) => {
    const x=110+i*9.2, y=72-11*Math.sin(Math.PI*i/14);
    return `<path d="m${x.toFixed(1)} ${y.toFixed(1)} 6.2 3.7"/>`;
  }).join('');
  return `<svg class="ob-crossing" aria-hidden="true" width="340" height="128" viewBox="0 0 340 128" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g stroke="#89aa89" stroke-width=".75" opacity=".26">${contours}</g>
    <g stroke="#a3b59d" opacity=".25" stroke-width=".8"><path d="M10 96q24 10 52-1m216-50q24-8 55-3m-202 68 7-1 5 1m26-72 10-2 8 1m-73 60 7-1 5 1"/></g>
    <g fill="#274c3f" stroke="#91a88a" stroke-width="1.2"><path d="m34 80 32-10 35 11-31 13z"/><path d="m34 80 36 13v4L34 85zm36 13 31-12v4L70 97z"/><path d="m246 72 29-11 33 9-31 13z"/><path d="m246 72 31 11v4l-31-10zm31 11 31-13v4l-31 13z"/></g>
    <g stroke="#dceac4" stroke-width="1.45"><path fill="#365c4c" d="m50 47 33 9v25l-33-9z"/><path d="m53 51 27 7.5v17.7l-27-7.5z" stroke="#8eac8e"/><path fill="#617a60" d="m49 72 34 9-8 5-34-9z"/><path d="m57 61 3 3-3 1.4m5.5.8 5.5 1.4" stroke="#d8e8ad"/><path fill="#52775e" d="m264 39 16 5q2 .6 2 3v27q0 2-2 1.6l-16-5q-2-.5-2-3.2v-26q0-2.7 2-2.4z"/><path d="m267 43 8 2.3m-4 23.7 3 .8" stroke="#b5cda3"/><path d="m267.5 56.7 2.2 2.9 4.2-5" stroke="#e2efc4"/></g>
    <g stroke="#91aa89" stroke-width="1.2"><path d="M101 79Q177 48 247 72m-145 11q73-31 145-7"/>${planks}</g>
    <g stroke="#b7ca9f" stroke-width="1.15"><path d="M116 77V57m31 9V42m61 25V42m29 27V53"/><path d="M105 71q7-3 11-14 13 18 31-15 30 35 61 0 16 24 29 11 4 9 10 10"/></g>
    <path class="ob-route-trace" d="M88 85C120 79 145 62 175 62S222 66 252 69" stroke="#e2c88f" stroke-width="1.6" stroke-dasharray="2 4"/>
    <g class="ob-route-dot" transform="translate(88 85)"><circle r="5" fill="#d8bc7b" fill-opacity=".22"/><circle r="2.65" fill="#f3db9a"/></g>
  </svg>`;
}
function header() {
  return `<header class="ob-toolbar"><div class="ob-wordmark"><svg aria-hidden="true" class="ob-mark" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#24473a"/><g fill="none" stroke-linecap="round" stroke-width="2.5"><path d="m5.5 20 8-8q2.5-2.4 5 0l5.5 5.5" stroke="#badb93"/><path d="m10 23 6.8-6.7 5.5 5.3" stroke="#e8b379"/><path d="m18 8 2.4 2.3 5.4 5.2" stroke="#f0efe1"/></g></svg><span><strong>Offline</strong>Bridge</span></div><span class="ob-toolbar-location">Transfer desk</span><div class="ob-toolbar-controls"><span class="ob-sim-label">Simulation</span><button type="button" class="ob-reset" data-ob-action="reset" aria-label="Reset simulation" title="Reset simulation">${icon('reset')}</button></div></header>`;
}
function fileList(files, selected = null, prefix = '') {
  const interactive = selected !== null;
  return `<div class="ob-files">${files.map(f => {
    const info = `<span class="ob-file-icon">${icon(f.icon)}</span><span class="ob-file-copy"><b>${f.name}</b><small>${f.type}</small></span><span class="ob-size">${pretty(f.bytes.length)}</span>`;
    return interactive ? `<label class="ob-file" for="${prefix}-${f.id}"><input class="ob-toggle" type="checkbox" id="${prefix}-${f.id}" data-ob-file="${f.id}" ${selected.has(f.id) ? 'checked' : ''}><span class="ob-file-inner">${info}<span aria-hidden="true" class="ob-tick">${icon('check')}</span></span></label>` : `<div class="ob-static-file">${info}</div>`;
  }).join('')}</div>`;
}
function intro(n, label, title, text, titleId) {
  const names=['Offer','Consent','Transfer','Receipt'];
  return `<div class="ob-stage-intro"><p class="ob-eyebrow">${String(n).padStart(2,'0')} / 04 <span>·</span> ${label}</p><h3 tabindex="-1" id="${titleId}">${title}</h3><p class="ob-explain">${text}</p><ol class="ob-step-track" aria-label="Transfer stages">${names.map((name,i)=>`<li class="${i+1<=n?'ob-reached':''}"${i+1===n?' aria-current="step"':''}><span class="ob-sr">${name}</span></li>`).join('')}</ol></div>`;
}

/** Mount one standalone, keyboard-operable preview. The returned function unmounts it. */
export function mountBridgeDemo(container) {
  if (!container || container.nodeType !== 1) return () => {};
  mounts.get(container)?.();
  const samples=makeSamples(), carried=makeCarriedSample();
  const prefix=`ob-${++instance}`, titleId=`${prefix}-heading`;
  const previous=container.ownerDocument.createDocumentFragment();
  const doc=container.ownerDocument, view=doc.defaultView || window;
  const root=doc.createElement('div'); root.className='ob-demo';
  root.setAttribute('role','group'); root.setAttribute('aria-label','OfflineBridge simulated transfer desk');
  root.innerHTML=`<div class="ob-shell">${header()}<div class="ob-inset"><div class="ob-banner"><div class="ob-pair"><span class="ob-eyebrow"><i></i>Paired examples</span><strong><span>Pine</span> ${icon('arrow')}<span class="ob-sr"> to </span> <span>Ridge</span></strong><small>Windows laptop to Android phone</small></div>${crossing()}</div><div class="ob-carry" hidden></div><section class="ob-stage" aria-labelledby="${titleId}"></section></div><div class="ob-foot">${icon('lock')}<span>Sample files only. Nothing leaves this tab.</span></div></div><div class="ob-sr ob-notice" role="status" aria-live="polite" aria-atomic="true"></div>`;
  while (container.firstChild) previous.append(container.firstChild);
  container.append(root);
  const quietMotion=view.matchMedia?.('(prefers-reduced-motion: reduce)');
  const q=(selector)=>root.querySelector(selector);
  const stageEl=q('.ob-stage'), notice=q('.ob-notice'), route=q('.ob-route-trace'), dot=q('.ob-route-dot');
  let phase='draft', selected=new Set(['map']), sent=0, total=0, duration=0, elapsed=0, since=0, timer=0;
  let received=[], results=[], stopReason='', active=true, version=0, milestone=0, showUnavailable=false;
  let routeLength=0, carryAvailable=false, carryQueued=false, changedDraft=false;
  const offeredSamples=()=>carryAvailable?[carried,...samples]:samples;
  const carryBanner=q('.ob-carry');
  try {routeLength=route.getTotalLength();} catch { /* Geometry is a visual enhancement. */ }
  const chosen = () => offeredSamples().filter(f=>selected.has(f.id));
  const sum = (files) => files.reduce((t,f)=>t+f.bytes.length,0);
  const say = (s) => { notice.textContent=s; };
  function focusTitle() {
    const el=stageEl.querySelector('h3');
    if(el) { try {el.focus({preventScroll:true});} catch {el.focus();} }
  }
  function setRoute(ratio) {
    if (!routeLength) return;
    // Keep the decorative packet stationary until arrival when motion is reduced.
    const pos=quietMotion?.matches && ratio<1 ? 0 : ratio;
    try {const point=route.getPointAtLength(routeLength*pos); dot.setAttribute('transform',`translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`);} catch { /* Text progress remains available. */ }
  }
  function updateCarryBanner() {
    if(!carryAvailable&&!carryQueued) {carryBanner.hidden=true;carryBanner.replaceChildren();return;}
    let hint;
    if(carryQueued) hint='Queued for your next offer.';
    else if(phase==='draft') hint=selected.has(carried.id)?'Selected for this sample offer.':'Choose whether to include it.';
    else if(!selected.has(carried.id)) {carryBanner.hidden=true;return;}
    else hint=phase==='done'?'Included in the copied samples.':phase==='stopped'?'Included in the previous offer.':'Included in this sample offer.';
    carryBanner.hidden=false;
    carryBanner.innerHTML=`<span class="ob-carry-icon">${icon('star')}</span><div><strong>Sample carried from the NEXUS atlas.</strong><span>${hint}</span></div>`;
  }
  function draftSummary() {
    const n=selected.size, bytes=sum(chosen());
    q('.ob-draft-total').textContent=n ? `${countLabel(n)} · ${pretty(bytes)}` : 'No files selected';
    q('[data-ob-action="offer"]').disabled=n===0;
    updateCarryBanner();
  }
  function updateProgress() {
    const pct=total?Math.floor(100*sent/total):0;
    const bar=q('.ob-meter'); if(!bar) return;
    bar.setAttribute('aria-valuenow',String(pct));
    bar.setAttribute('aria-valuetext',`${pct} percent, ${sent} of ${total} sample bytes`);
    q('.ob-fill').style.transform=`scaleX(${pct/100})`;
    q('.ob-pct').textContent=`${pct}%`; q('.ob-bytes').textContent=`${pretty(sent)} / ${pretty(total)}`;
    setRoute(total?sent/total:0);
  }
  function render({focus=false}={}) {
    if(!active) return;
    let left='',right='';
    const files=chosen();
    if(phase==='draft') {
      left=intro(1,'Sender','Choose sample files.','Pick what Pine will offer. Ridge gets the final say.', titleId);
      right=`<fieldset class="ob-fieldset"><legend class="ob-sr">Example files from Pine</legend>${fileList(offeredSamples(),selected,prefix)}</fieldset><div class="ob-action-row"><span class="ob-draft-total ob-summary"></span>${btn('offer','Send offer','send',true)}</div>`;
    } else if(phase==='review') {
      left=intro(2,'Receiver','Review the offer.','You’re at Ridge now. No sample bytes move until you accept.',titleId);
      right=`<div class="ob-minihead">${icon('receive')}<span>Incoming from Pine</span><b>${countLabel(files.length)} · ${pretty(total)}</b></div>${fileList(files)}<div class="ob-actions">${btn('decline','Decline',null)}${btn('accept','Accept transfer','check',true)}</div>`;
    } else if(phase==='moving' || phase==='paused' || phase==='verifying') {
      const paused=phase==='paused', checking=phase==='verifying';
      left=intro(3,'Transfer',checking?'Checking the copy.':paused?'Transfer paused.':'Crossing the bridge.',checking?'Comparing the sample bytes in this tab.':paused?'The sample stays at its last byte until you resume.':'A copy moves between two in-memory devices in this tab.',titleId);
      right=`<div class="ob-progress-wrap"><div class="ob-progress-kicker"><span>${checking?'Verifying':paused?'Paused':'Transferring'}</span><b class="ob-pct">0%</b></div><div class="ob-meter" role="progressbar" aria-label="Simulated transfer" aria-valuemin="0" aria-valuemax="100"><div class="ob-fill"></div></div><div class="ob-progress-meta"><span>${countLabel(files.length)}</span><span class="ob-bytes"></span></div></div>${checking?'':`<div class="ob-actions">${btn('cancel','Cancel',null)}${btn('toggle',paused?'Resume':'Pause',paused?'play':'pause',true)}</div>`}`;
    } else if(phase==='stopped') {
      const declined=stopReason==='decline';
      left=intro(declined?2:3,declined?'Receiver':'Transfer',declined?'Offer declined.':'Transfer canceled.',declined?'Ridge declined Pine’s offer. No sample bytes crossed.':'The partial sample copy has been discarded.',titleId);
      right=`<div class="ob-stopped"><span class="ob-stop-icon">${icon(declined?'receive':'stop')}</span><div><b>${declined?'Nothing transferred':'No completed copy'}</b><small>${countLabel(files.length)} in the offer · ${pretty(total)}</small></div></div><div class="ob-actions">${btn('new','Prepare another offer','arrow',true)}</div>`;
    } else if(phase==='done') {
      const allMatch=results.length===files.length && results.every(r=>r.match);
      const verified=allMatch && !showUnavailable;
      left=intro(4,'Receipt',verified?'Crossing complete.':'Copy complete.',verified?'The sender and receiver copies have matching SHA-256 fingerprints.':showUnavailable?'The sample copy finished. SHA-256 is unavailable in this browser.':'The copied sample could not be verified.',titleId);
      const detail=verified?`<details class="ob-proof"><summary>View fingerprints ${icon('chevron')}</summary><ul>${results.map(r=>`<li><b>${r.file.name}</b><code>${r.digest}</code></li>`).join('')}</ul></details>`:'';
      right=`<div class="ob-receipt"><div class="ob-receipt-line"><span class="ob-receipt-icon">${icon(verified?'check':'receive')}</span><div><span class="ob-receipt-kicker">Sample receipt</span><b>${verified?'Verified in this tab':'Local copy finished'}</b></div></div><div class="ob-receipt-stat"><span>Pine → Ridge</span><span>${countLabel(files.length)} · ${pretty(total)}</span></div>${detail}</div><div class="ob-actions">${btn('new','New offer','arrow',true)}</div>`;
    }
    stageEl.innerHTML=left+`<div class="ob-stage-body">${right}</div>`;
    root.dataset.phase=phase;
    if(phase==='draft') draftSummary();
    else updateCarryBanner();
    if(['moving','paused','verifying'].includes(phase)) updateProgress();
    else setRoute(phase==='done'?1:0);
    if(focus) focusTitle();
  }
  const stopTimer=()=>{ if(timer) view.clearTimeout(timer); timer=0; };
  function reset(keep=false) {
    ++version; stopTimer(); phase='draft';
    if(!keep) {
      carryAvailable=false;carryQueued=false;changedDraft=false;selected=new Set(['map']);
    } else if(carryQueued) {
      carryAvailable=true;carryQueued=false;changedDraft=false;selected=new Set([carried.id]);
    }
    sent=0;total=0;duration=0;elapsed=0;received=[];results=[];stopReason='';showUnavailable=false; milestone=0;
    render({focus:true});say(!keep?'Simulation reset.':carryAvailable&&selected.has(carried.id)?'Ready for a new sample offer with the carried note.':'Ready for a new sample offer.');
  }
  function copyUntil(size) {
    let base=0;
    for(const item of received) {
      const from=Math.max(0,sent-base), to=Math.min(item.file.bytes.length,Math.max(0,size-base));
      if(to>from) item.copy.set(item.file.bytes.subarray(from,to),from);
      base+=item.file.bytes.length;
    }
    sent=size;
  }
  async function finish() {
    stopTimer(); phase='verifying'; render();
    const v=version, transfer=received;
    let outcome=[], unavailable=false;
    try {
      if(!view.crypto?.subtle) unavailable=true;
      else outcome=await Promise.all(transfer.map(async({file,copy})=>{
        const [a,b]=await Promise.all([view.crypto.subtle.digest('SHA-256',file.bytes),view.crypto.subtle.digest('SHA-256',copy)]);
        const source=hex(a), dest=hex(b); return {file,match:source===dest,digest:dest};
      }));
    } catch { unavailable=true; }
    if(!active||v!==version) return;
    results=outcome; showUnavailable=unavailable; phase='done';
    // Do not steal focus if the visitor has moved on to another section.
    const inside=root.contains(doc.activeElement)||doc.activeElement===doc.body && restoreOnFinish;
    render({focus:inside}); say(`Sample transfer complete. ${countLabel(transfer.length)} copied${!unavailable&&results.every(r=>r.match)?' and verified':''}.`);
  }
  let restoreOnFinish=false;
  function advance() {
    const used=Math.min(duration,elapsed+Math.max(0,view.performance.now()-since));
    copyUntil(Math.min(total,Math.floor(total*used/duration)));
    updateProgress(); return used;
  }
  function tick() {
    if(!active||phase!=='moving') return;
    const used=advance();
    if(used>=duration) {restoreOnFinish=root.contains(doc.activeElement); void finish(); return;}
    const next=Math.floor(4*sent/total);
    if(next>milestone) {milestone=next;say(`Sample transfer ${next*25} percent complete.`);}
    timer=view.setTimeout(tick,100);
  }
  function begin() {
    const files=chosen(); total=sum(files); sent=0; elapsed=0; milestone=0; restoreOnFinish=false;
    received=files.map(file=>({file,copy:new Uint8Array(file.bytes.length)}));
    duration=4100+(files.length-1)*650; since=view.performance.now(); phase='moving';
    render({focus:true}); say('Offer accepted. Sample transfer started.'); tick();
  }
  function pauseOrResume(hidden=false) {
    const returnControl=!hidden&&doc.activeElement?.closest?.('[data-ob-action="toggle"]');
    if(phase==='moving') {
      elapsed=advance(); stopTimer(); phase='paused'; render();
      say(hidden?'Sample transfer paused while this tab was hidden.':'Sample transfer paused.');
    } else if(phase==='paused'&&!hidden) {
      since=view.performance.now(); phase='moving';render();say('Sample transfer resumed.');tick();
    }
    if(returnControl) q('[data-ob-action="toggle"]')?.focus({preventScroll:true});
  }
  function handleClick(e) {
    const control=e.target.closest?.('[data-ob-action]'); if(!control || !root.contains(control)||control.disabled) return;
    const a=control.dataset.obAction;
    if(a==='reset') reset();
    else if(a==='new' && ['stopped','done'].includes(phase)) reset(true);
    else if(a==='offer' && phase==='draft' && selected.size) {total=sum(chosen());phase='review';render({focus:true});say('Incoming offer for Ridge. Review and accept or decline.');}
    else if(a==='accept' && phase==='review') begin();
    else if((a==='decline'&&phase==='review') || (a==='cancel'&&['moving','paused'].includes(phase))) {++version;stopTimer(); received=[];sent=0;stopReason=a;phase='stopped';render({focus:true});say(a==='decline'?'Offer declined. Nothing was transferred.':'Sample transfer canceled. Partial copy discarded.');}
    else if(a==='toggle') pauseOrResume();
  }
  function handleChange(e) {
    const f=e.target.dataset?.obFile;
    if(phase!=='draft'||!offeredSamples().some(s=>s.id===f)) return;
    changedDraft=true;
    if(e.target.checked) selected.add(f); else selected.delete(f);
    draftSummary(); say(`${countLabel(selected.size)} selected.`);
  }
  function handleCarry() {
    if(!active) return;
    // Consent must apply to an immutable offer. If an offer is pending or is
    // transferring, put the requested sample into the next draft instead.
    if(phase!=='draft') {
      carryQueued=true;updateCarryBanner();
      say('Sample carried from the NEXUS atlas. Queued for your next offer.');
      return;
    }
    if(carryAvailable&&selected.has(carried.id)) {
      say('The sample note is already selected.');
      return;
    }
    const hadFocus=root.contains(doc.activeElement);
    carryAvailable=true;carryQueued=false;
    if(!changedDraft) selected=new Set([carried.id]);
    else selected.add(carried.id);
    // Root handles page navigation. Never scroll or move external focus here.
    render({focus:hadFocus});say('Sample carried from the NEXUS atlas. Review your chosen files and send an offer when ready.');
  }
  const visibility=()=>{if(doc.hidden && phase==='moving') pauseOrResume(true);};
  root.addEventListener('click',handleClick); root.addEventListener('change',handleChange); doc.addEventListener('visibilitychange',visibility);doc.addEventListener('portfolio:carry-note',handleCarry);
  render();
  function destroy() {
    if(!active) return; active=false; ++version;stopTimer();
    root.removeEventListener('click',handleClick);root.removeEventListener('change',handleChange);doc.removeEventListener('visibilitychange',visibility);doc.removeEventListener('portfolio:carry-note',handleCarry);
    root.replaceWith(previous); mounts.delete(container);
  }
  mounts.set(container,destroy);return destroy;
}
