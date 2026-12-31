/**
 * Scroll tells the story; the browser owns the scroll.
 * All the content and anchors work without this module. No dependencies.
 */
const mounts = new WeakMap();
const chapterSelector = '[data-chapter], #orbit, #nexus, #descent, #offlinebridge, #footer';
const unit = n => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
const rounded = n => String(Number(n.toFixed(4)));

// A chapter runs from its first appearance to its last visible pixel. Clip
// that interval at actual scroll limits so the opening starts at 0 and the
// last chapter can reach 1 even when it is shorter than the viewport.
function chapterProgress(top, bottom, viewport, scroll, maxScroll) {
  const start = Math.max(0, top - viewport);
  const end = Math.min(maxScroll, bottom);
  return end > start ? unit((scroll - start) / (end - start)) : .5;
}

function readingChapter(rows, viewport, scroll, maxScroll) {
  if (!rows.length) return '';
  if (scroll < 1) return rows[0].id;
  if (maxScroll > 1 && scroll >= maxScroll - 1) return rows[rows.length - 1].id;
  const readingLine = scroll + viewport * .42;
  let nearest = rows[0], best = Infinity;
  for (const row of rows) {
    if (row.top <= readingLine && readingLine < row.bottom) return row.id;
    const distance = Math.max(row.top - readingLine, readingLine - row.bottom, 0);
    if (distance < best) { nearest = row; best = distance; }
  }
  return nearest.id;
}

// The ochre glint traces one continuous cubic: a star in its upper third,
// a firefly in its lower third. SVG path counterpart, viewBox 0 0 100 100:
// M 23 18 C 60 14 38 71 71 77. x/y are percentages of the descent artwork.
function curveAt(t) {
  const a = 1 - t, s = a * a * a, u = 3 * a * a * t, v = 3 * a * t * t, w = t * t * t;
  return { x: 23*s + 60*u + 38*v + 71*w, y: 18*s + 14*u + 71*v + 77*w };
}
const arcSteps = 128, lengths = [0];
for (let i = 1, prev = curveAt(0); i <= arcSteps; i++) {
  const next = curveAt(i / arcSteps);
  lengths.push(lengths[i - 1] + Math.hypot(next.x - prev.x, next.y - prev.y));
  prev = next;
}
function trajectoryWaypoint(fraction) {
  const distance = unit(fraction) * lengths[arcSteps];
  let lo = 0, hi = arcSteps;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (lengths[mid] < distance) lo = mid; else hi = mid;
  }
  return curveAt((lo + (distance - lengths[lo]) / (lengths[hi] - lengths[lo])) / arcSteps);
}

function anchorId(a, doc) {
  try {
    const target = new URL(a.getAttribute('href'), doc.baseURI);
    const here = doc.location;
    if (target.origin === here.origin && target.pathname === here.pathname && target.search === here.search) {
      return decodeURIComponent(target.hash.slice(1));
    }
  } catch { /* malformed or non-document link; leave it untouched */ }
  return '';
}

/** Wire up optional scene handles. Returns an idempotent cleanup function. */
export function mountJourney({ spaceScene, woodlandScene, staticArtwork = false } = {}) {
  if (typeof document === 'undefined' || !document.defaultView) return () => {};
  const doc = document, win = doc.defaultView, root = doc.documentElement;
  mounts.get(root)?.();

  const chapters = Array.from(doc.querySelectorAll(chapterSelector));
  const chapterIds = new Set(chapters.map(el => el.id).filter(Boolean));
  const meter = doc.querySelector('.scroll-meter span');
  const descent = chapters.find(el => el.id === 'descent');
  const drawnRoute = descent?.querySelector('svg path[data-journey-route], svg.descent-trace path')
    || descent?.querySelector('svg path.trajectory');
  const glint = descent?.querySelector('.descent-waypoint');
  const nav = Array.from(doc.querySelectorAll('.chapter-nav a[href]'), el => ({
    el, id: anchorId(el, doc), was: el.getAttribute('aria-current')
  })).filter(link => chapterIds.has(link.id));
  const reveals = Array.from(doc.querySelectorAll('[data-reveal]'));
  const initiallyVisible = new Set(reveals.filter(el => el.classList.contains('is-visible')));
  const initiallyEnhanced = root.classList.contains('journey-enhanced');
  const oldChapter = root.getAttribute('data-current-chapter');
  const oldMotion = root.getAttribute('data-journey-motion');

  const scenes = [
    { id:'orbit', handle:spaceScene }, { id:'offlinebridge', handle:woodlandScene }
  ].filter(s => s.handle).map(s => ({ ...s,
    // The plate may occupy only the beginning of a much longer chapter.
    target:chapters.find(el => el.id === s.id)?.querySelector('canvas[aria-hidden="true"]'),
    bounds:null, active:null, progress:null, size:'', failed:new Set()
  }));
  const media = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const request = win.requestAnimationFrame?.bind(win) || (fn => win.setTimeout(fn, 16));
  const cancel = win.cancelAnimationFrame?.bind(win) || win.clearTimeout.bind(win);
  const off = [], values = new Map(), saved = new Map();
  let dead = false, frame = null, dirty = true, viewport = 1, maxScroll = 0;
  let rows = [], namedRows = [], descentRow, current = null, revealObserver, sizeObserver, reduced = staticArtwork || !!media?.matches;
  let drawnPoints, drawnPathData, mappedRoute;

  const attr = (el, name, value) => value === null ? el.removeAttribute(name) : el.setAttribute(name, value);
  function property(el, name, value) {
    if (!el) return;
    let cache = values.get(el);
    if (!cache) { values.set(el, cache = new Map()); saved.set(el, new Map()); }
    if (cache.get(name) === value) return;
    if (!cache.has(name)) saved.get(el).set(name, [el.style.getPropertyValue(name), el.style.getPropertyPriority(name)]);
    cache.set(name, value);
    el.style.setProperty(name, value);
  }
  function on(target, event, cb, opts) {
    if (!target?.addEventListener) return;
    target.addEventListener(event, cb, opts);
    off.push(() => target.removeEventListener(event, cb, opts));
  }
  function sceneCall(s, method, value) {
    if (!s.handle || typeof s.handle[method] !== 'function' || s.failed.has(method)) return;
    try { value === undefined ? s.handle[method]() : s.handle[method](value); }
    catch (error) {
      // A decorative scene must never break the document, links, or reveal.
      s.failed.add(method);
      win.console?.warn?.(`[journey] ${s.id} scene ${method} unavailable`, error);
    }
  }
  function setActive(s, active) {
    if (s.active === active) return;
    s.active = active;
    sceneCall(s, 'setActive', active);
  }
  function schedule() {
    if (dead || doc.visibilityState === 'hidden' || frame !== null) return;
    frame = request(update);
  }
  function invalidate() { dirty = true; schedule(); }
  function measureRoute(row, rawY) {
    mappedRoute = null;
    if (!row || !drawnRoute) return;
    try {
      const m = drawnRoute.getScreenCTM();
      if (!m || !(Math.abs(m.a * m.d - m.b * m.c) > 1e-9)) return;
      const d = drawnRoute.getAttribute('d');
      if (!drawnPoints || drawnPathData !== d) {
        const length = drawnRoute.getTotalLength();
        if (!(length > 0)) return;
        // Sample only on mount/path change, never call SVG layout APIs from a
        // normal scroll frame. Points are spaced by length, not control knots.
        drawnPoints = Array.from({length:arcSteps + 1}, (_, i) => {
          const p = drawnRoute.getPointAtLength(length * i / arcSteps);
          return [p.x, p.y];
        });
        drawnPathData = d;
      }
      // The optional SVG can slice or letterbox its viewBox, even on a tall
      // phone. Map its real user-space coordinates to percentages of #descent.
      const sx = 100 / row.width, sy = 100 / row.height;
      mappedRoute = [m.a * sx, m.b * sy, m.c * sx, m.d * sy,
        (m.e - row.left) * sx, (m.f - (row.top - rawY)) * sy];
    } catch { /* without SVG geometry (e.g. non-rendered plate), use the cubic */ }
  }
  function waypoint(t) {
    if (!mappedRoute || !drawnPoints) return trajectoryWaypoint(t);
    const x = unit(t) * arcSteps, i = Math.min(arcSteps - 1, Math.floor(x)), f = x - i;
    const a = drawnPoints[i], b = drawnPoints[i + 1];
    const px = a[0] + (b[0] - a[0]) * f, py = a[1] + (b[1] - a[1]) * f;
    const [xx, xy, yx, yy, ox, oy] = mappedRoute;
    return {x:xx*px + yx*py + ox, y:xy*px + yy*py + oy};
  }
  function update() {
    frame = null;
    if (dead) return;
    const scrollRoot = doc.scrollingElement || root;
    const rawY = Number.isFinite(win.scrollY) ? win.scrollY : scrollRoot.scrollTop || 0;
    // Read layout in one batch only when geometry changes. Scroll-only frames
    // use cached document coordinates, not N getBoundingClientRect() reads.
    if (dirty || !sizeObserver) {
      dirty = false;
      viewport = Math.max(1, win.innerHeight || root.clientHeight || 1);
      maxScroll = Math.max(0, Math.max(scrollRoot.scrollHeight, doc.body?.scrollHeight || 0) - viewport);
      rows = chapters.map(el => {
        const b = el.getBoundingClientRect();
        return { el, id:el.id, left:b.left, top:b.top + rawY, bottom:b.bottom + rawY, width:b.width, height:b.height };
      }).filter(r => r.height > 0 && r.width > 0);
      namedRows = rows.filter(r => r.id);
      descentRow = rows.find(row => row.el === descent);
      if (!staticArtwork) measureRoute(descentRow, rawY);
      for (const s of scenes) {
        const parent = rows.find(r => r.id === s.id);
        if (!parent || !s.target) { s.bounds = parent || null; continue; }
        const b = s.target.getBoundingClientRect();
        s.bounds = {top:b.top+rawY, bottom:b.bottom+rawY, width:b.width, height:b.height};
      }
      // Scene resize adapters may read their own canvas dimensions. Do this
      // before writing custom properties or active UI state, not after.
      for (const s of scenes) {
        if (!s.bounds) continue;
        const size = `${Math.round(s.bounds.width)}:${Math.round(s.bounds.height)}:${Math.round(viewport)}`;
        if (s.size !== size) { s.size = size; sceneCall(s, 'resize'); }
      }
    }
    const y = Math.max(0, Math.min(maxScroll, rawY));
    // These inherited variables belong only to their real visual consumers.
    // Updating document/chapter ancestors on every scroll frame forces the
    // browser to revisit unrelated demo trees, even if nothing there changes.
    property(meter, '--journey', rounded(maxScroll ? unit(y / maxScroll) : 0));
    if (descentRow && !staticArtwork) {
      const dp = chapterProgress(descentRow.top, descentRow.bottom, viewport, y, maxScroll);
      const t = reduced ? .55 : dp * dp * (3 - 2 * dp);
      property(drawnRoute, '--route-progress', rounded(t));
      if (glint) {
        const point = waypoint(t);
        property(glint, '--waypoint-x', `${point.x.toFixed(3)}%`);
        property(glint, '--waypoint-y', `${point.y.toFixed(3)}%`);
      }
    }
    const id = readingChapter(namedRows, viewport, y, maxScroll);
    if (current !== id) {
      current = id;
      attr(root, 'data-current-chapter', id || null);
      for (const link of nav) attr(link.el, 'aria-current', link.id === id ? 'location' : null);
    }
    for (const s of scenes) {
      const bounds = s.bounds;
      if (!bounds) { setActive(s, false); continue; }
      const active = bounds.width > 0 && bounds.height > 0 && doc.visibilityState !== 'hidden' && bounds.top < y + viewport && bounds.bottom > y;
      if (!active) setActive(s, false);
      const q = Number(rounded(chapterProgress(bounds.top, bounds.bottom, viewport, y, maxScroll)));
      if (s.progress !== q) { s.progress = q; sceneCall(s, 'setProgress', q); }
      if (active) setActive(s, true);
    }
  }

  function show(el) {
    if (!el?.classList) return;
    el.classList.add('is-visible');
    revealObserver?.unobserve(el);
  }
  function showAncestors(node) {
    for (let el = node?.closest?.('[data-reveal]'); el; el = el.parentElement?.closest('[data-reveal]')) show(el);
  }
  function hashTarget() {
    try { return doc.getElementById(decodeURIComponent(win.location.hash.slice(1))); }
    catch { return null; }
  }
  function showAll() { reveals.forEach(show); }
  function setMotion() {
    reduced = staticArtwork || !!media?.matches;
    attr(root, 'data-journey-motion', reduced ? 'reduce' : 'full');
    if (reduced) showAll();
    invalidate();
  }

  // Synchronously exempt content already on screen: no hide-then-reveal
  // flash on first paint, deep links, or history restoration.
  if (!win.IntersectionObserver || reduced) showAll();
  else {
    const h = win.innerHeight || root.clientHeight;
    const aboveFold = reveals.filter(el => {
      const rect = el.getBoundingClientRect(); return rect.bottom >= 0 && rect.top < h;
    });
    aboveFold.forEach(show);
    revealObserver = new win.IntersectionObserver(entries => {
      if (dead) return;
      for (const entry of entries) if (entry.isIntersecting) show(entry.target);
    }, { rootMargin:'0px 0px -3% 0px', threshold:0 });
    for (const el of reveals) if (!el.classList.contains('is-visible')) revealObserver.observe(el);
  }
  showAncestors(doc.activeElement);
  showAncestors(hashTarget());
  attr(root, 'data-journey-motion', reduced ? 'reduce' : 'full');
  root.classList.add('journey-enhanced');

  if (win.ResizeObserver) {
    sizeObserver = new win.ResizeObserver(invalidate);
    for (const el of new Set([root, doc.body, ...chapters, ...scenes.map(s => s.target)])) if (el) sizeObserver.observe(el);
  }
  on(win, 'scroll', schedule, { passive:true });
  on(win, 'resize', invalidate, { passive:true });
  if (!staticArtwork) on(win.visualViewport, 'resize', invalidate, { passive:true });
  on(win, 'pageshow', invalidate);
  on(win, 'load', invalidate);
  on(win, 'beforeprint', showAll);
  on(win, 'hashchange', () => { showAncestors(hashTarget()); invalidate(); });
  on(doc, 'focusin', e => showAncestors(e.target));
  on(doc, 'beforematch', e => showAncestors(e.target));
  on(doc, 'visibilitychange', () => {
    if (doc.visibilityState !== 'hidden') { invalidate(); return; }
    if (frame !== null) { cancel(frame); frame = null; }
    for (const s of scenes) setActive(s, false);
  });
  if (media?.addEventListener) on(media, 'change', setMotion);
  else if (media?.addListener) { media.addListener(setMotion); off.push(() => media.removeListener(setMotion)); }
  doc.fonts?.ready?.then(() => { if (!dead) invalidate(); });
  update();

  function destroy() {
    if (dead) return;
    dead = true;
    if (frame !== null) cancel(frame);
    revealObserver?.disconnect(); sizeObserver?.disconnect();
    for (const remove of off) remove();
    for (const s of scenes) setActive(s, false);
    if (!initiallyEnhanced) root.classList.remove('journey-enhanced');
    attr(root, 'data-current-chapter', oldChapter); attr(root, 'data-journey-motion', oldMotion);
    for (const link of nav) attr(link.el, 'aria-current', link.was);
    for (const el of reveals) if (!initiallyVisible.has(el)) el.classList.remove('is-visible');
    for (const [el, styles] of saved) for (const [key, [value, priority]] of styles) {
      if (value) el.style.setProperty(key, value, priority); else el.style.removeProperty(key);
    }
    if (mounts.get(root) === destroy) mounts.delete(root);
  }
  mounts.set(root, destroy);
  return destroy;
}
