/**
 * Entry point for progressive enhancement. Each feature is isolated so a
 * canvas or demo error does not block navigation or the original source links.
 */
const mountFeature = async (modulePath, exportName, elementId) => {
  const target = document.getElementById(elementId)
  if (!target) return null
  const scene = target.tagName === 'CANVAS'
  // Preserve the original static demonstration if an optional renderer
  // throws after removing the initial DOM.
  const fallback = scene ? null : [...target.childNodes].map(node => node.cloneNode(true))
  let handle = null, lost = false
  const unavailable = () => {
    if (scene) {
      lost = true
      target.setAttribute('data-scene-failed','true')
      for (const name of ['space','descent','woodland']) target.removeAttribute('data-'+name+'-ready')
      try { if (typeof handle === 'function') handle(); else handle?.destroy?.() } catch {}
    } else if (fallback) target.replaceChildren(...fallback)
  }
  if (scene) target.addEventListener('contextlost', unavailable, {once:true})
  try {
    const mod = await import(modulePath)
    const mount = mod[exportName]
    if (typeof mount === 'function' && !lost) {
      handle = mount(target, {})
      if (handle) return handle
    }
    unavailable()
  } catch (err) {
    unavailable()
    console.warn('Portfolio enhancement unavailable:', elementId, err?.message || String(err))
  }
  return null
}
// Stay off the opening critical path; load a preview shortly before it is visible.
function deferredDemo(path, name, id) {
  const target = document.getElementById(id)
  let promise, observer, ready = false
  const ensure = () => {
    if (promise) return promise
    observer?.disconnect()
    target?.setAttribute('data-preview-loading','true')
    promise = mountFeature(path, name, id).then(result => {
      ready = Boolean(result)
      target?.removeAttribute('data-preview-loading')
      return result
    })
    return promise
  }
  if (target && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void ensure()
    }, {rootMargin: Math.max(600, Math.ceil(innerHeight * 1.1))+'px 0px'})
    observer.observe(target)
  } else void ensure()
  return {ensure, get ready(){return ready}}
}

/**
 * Browser fragment scrolling can precede webfonts or a preview's first layout.
 * Correct cold navigation and an explicitly clicked named chapter only.
 * Stop the moment the visitor interacts; no wheel/touch/keyboard cancellation
 * or continuous scroll manipulation. Back/forward and normal scrolling
 * remain browser-owned.
 */
function settleFragment(hash=location.hash, initial=true) {
  if (!hash || (initial && performance.getEntriesByType('navigation')[0]?.type !== 'navigate')) return
  let target
  try { target = document.getElementById(decodeURIComponent(hash.slice(1))) } catch {return}
  if (!target) return
  let dead = false, raf = 0, observer, timer
  const events = ['wheel','touchstart','pointerdown','keydown']
  const onHash = () => { if (location.hash !== hash) stop() }
  function stop() {
    if (dead) return
    dead = true
    observer?.disconnect()
    if (raf) cancelAnimationFrame(raf)
    clearTimeout(timer)
    for (const type of events) window.removeEventListener(type, stop, true)
    window.removeEventListener('hashchange', onHash, true)
  }
  function align() {
    raf = 0
    if (dead || location.hash !== hash || !target.isConnected) return stop()
    const root = document.documentElement
    const old = root.style.scrollBehavior
    root.style.scrollBehavior = 'auto'
    target.scrollIntoView({block:'start',behavior:'auto'})
    root.style.scrollBehavior = old
  }
  function schedule() {
    if (dead || raf) return
    raf=requestAnimationFrame(align)
  }
  for (const type of events) window.addEventListener(type,stop,{capture:true,passive:true,once:true})
  window.addEventListener('hashchange',onHash,{capture:true,passive:true})
  if ('ResizeObserver' in window) {
    observer = new ResizeObserver(schedule)
    observer.observe(document.querySelector('main') || document.body)
  }
  document.fonts?.ready.then(schedule).catch(()=>{})
  schedule()
  timer=setTimeout(stop,1600)
  return stop
}

const boot = async () => {
  let stopAlignment = settleFragment()
  const namedChapters = new Set(['#orbit','#nexus','#descent','#offlinebridge','#cut','#footer'])
  document.addEventListener('click', event => {
    // Native links still choose the hash and history. Only an intentional
    // chapter jump receives a bounded layout-stability correction: otherwise
    // late lazy-mounted demo rows can move a far-away anchor after scrolling.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return
    const link = event.target.closest?.('a[href]')
    const hash = link?.getAttribute('href')
    if (!namedChapters.has(hash) || link.target || link.hasAttribute('download')) return
    requestAnimationFrame(() => {
      if (location.hash !== hash) return
      stopAlignment?.()
      stopAlignment = settleFragment(hash, false)
    })
  })
  deferredDemo('./nexus-demo.js','mountNexusDemo','nexus-demo')
  const bridge = deferredDemo('./bridge-demo.js','mountBridgeDemo','bridge-demo')
  // Only the fixed synthetic note crosses the demos; never edited text.
  let replaying = false
  const visitToken = performance.timeOrigin
  // Back from the carried note returns to its inspector, not the chapter top.
  window.addEventListener('popstate', e => {
    const visit = e.state?.portfolioCarry
    if (visit?.token !== visitToken) return
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const control = visit.kind === 'origin'
        ? document.querySelector('#nexus-demo [data-nx="carry"]')
        : document.getElementById('bridge-sample-title')
      if (!control) return
      const root = document.documentElement, old = root.style.scrollBehavior
      root.style.scrollBehavior = 'auto'
      control.focus({preventScroll:true})
      if (visit.kind === 'origin') {
        window.scrollTo({top:visit.scrollY,behavior:'auto'})
        const r = control.getBoundingClientRect()
        if (r.top < 80 || r.bottom > innerHeight) control.scrollIntoView({block:'center',behavior:'auto'})
      } else document.getElementById('bridge-sample')?.scrollIntoView({block:'start',behavior:'auto'})
      root.style.scrollBehavior = old
    }))
  })
  document.addEventListener('portfolio:carry-note', async event => {
    if (replaying || event.detail?.id !== 'ridge' || event.detail?.title !== 'Ridge notes') return
    const sample = document.getElementById('bridge-sample')
    const title = document.getElementById('bridge-sample-title')
    if (!sample) return
    const originScroll = window.scrollY
    if (!bridge.ready) {
      const handle = await bridge.ensure()
      if (!handle) return
      replaying = true
      try { document.dispatchEvent(new CustomEvent('portfolio:carry-note',{detail:{id:'ridge',title:'Ridge notes'}})) }
      finally { replaying = false }
    }
    requestAnimationFrame(() => {
      if (location.hash !== '#bridge-sample') {
        history.replaceState({...history.state, portfolioCarry:{token:visitToken,kind:'origin',scrollY:originScroll}},'')
        history.pushState({portfolioCarry:{token:visitToken,kind:'destination'}},'', '#bridge-sample')
      }
      title?.focus({preventScroll:true})
      sample.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches?'auto':'smooth'})
    })
  })
  let lightweight = false
  try { lightweight = new URL(location.href).searchParams.get('lite') === '1' || navigator.connection?.saveData === true } catch {}
  if (lightweight) document.documentElement.setAttribute('data-lightweight','true')
  // Data-saving browsers or explicit ?lite=1 get the same original static
  // plates. This does not disable the ordinary synthetic demo controls.
  if (!lightweight) void mountFeature('./descent-scene.js','mountDescent','descent-canvas')
  const [spaceScene, woodlandScene] = lightweight ? [null,null] : await Promise.all([
    mountFeature('./space-scene.js','mountSpaceScene','space-canvas'),
    mountFeature('./woodland-scene.js','mountWoodlandScene','woodland-canvas')
  ])
  try {
    const { mountJourney } = await import('./journey.js')
    if (typeof mountJourney === 'function') mountJourney({spaceScene, woodlandScene})
  } catch (err) {
    console.warn('Journey enhancement unavailable:',err?.message||String(err))
  }
}
boot()
