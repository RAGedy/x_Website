// First-party visit tracking. What it records and the rules for changing it: ANALYTICS.md.
// Loaded with a dynamic import so that a failure or an ad blocker can't affect the page.

const ENDPOINT = '/e'
const BOOKING_HOST = 'allember.neetocal.com'
const IDLE_MS = 30_000        // no activity for this long stops the engaged clock
const SEND_EVERY_MS = 15_000  // engagement heartbeat while engaged
const TIMEOUT_MS = 10_000
const MAX_BATCH = 40          // the server accepts 50 events and 32 KB
const MAX_QUEUE = 200
const MAX_FAILURES = 3        // in a row; then stop trying until the next page view

const cut = (s, n) => String(s ?? '').slice(0, n)
const uuid = () => crypto.randomUUID()
const safely = fn => (...args) => { try { return fn(...args) } catch {} }
const pagePath = path => path.replace(/(\/index)?\.html$/, '') || '/'

/* ---------- names ---------- */
const SECTIONS = '[data-section], section[id]'
const nameOf = el => el.dataset.section || el.id
const sectionOf = el => { const s = el.closest(SECTIONS); return s ? nameOf(s) : 'page' }
const slug = s => cut(s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), 60)
const labelOf = el => el.dataset.track || slug(el.getAttribute('aria-label') || el.textContent || '') || 'unnamed'

function describe(el) {
  const section = sectionOf(el)
  const out = { label: labelOf(el), kind: 'control', section }
  if (el.getAttribute('role') === 'tab') out.kind = 'tab'
  if (el.tagName !== 'A') return out

  if (el.protocol === 'mailto:' || el.protocol === 'tel:') {
    out.kind = el.protocol === 'mailto:' ? 'email' : 'link'
    out.href = cut(el.href.split('?')[0], 300)
    return out
  }
  const sameSite = el.host === location.host
  out.href = cut((sameSite ? pagePath(el.pathname) : el.origin + el.pathname) + el.hash, 300)
  if (el.hostname === BOOKING_HOST || out.href.split('#')[0] === '/book') out.kind = 'book'
  else if (!sameSite) out.kind = 'outbound'
  else out.kind = section === 'header' || section === 'footer' ? 'nav' : 'link'
  return out
}

/* ---------- one page view ---------- */
let pid, arrival, queue, ready, sending, failures
let engaged, visible, scrollPct, sections, sentVisible, lastSentAt
let lastTick, lastActivity, wasVisible, wasFocused, inView
let step, steps  // on /book: the step on screen, and the time on each

const add = (type, props) => {
  if (failures >= MAX_FAILURES || queue.length >= MAX_QUEUE) return
  queue.push({ id: uuid(), type, ts: Date.now(), props })
}

function post(events) {
  const body = JSON.stringify({
    v: 1, pid, host: location.host, sent_at: Date.now(),
    gpc: navigator.globalPrivacyControl === true, wd: navigator.webdriver === true, events,
  })
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  return fetch(ENDPOINT, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    keepalive: true, signal: abort.signal,
    referrerPolicy: 'origin',  // otherwise the Referer header carries the page's query string
  }).finally(() => clearTimeout(timer))
}

// The page view goes alone and everything else waits for its response, so that
// the visitor cookie exists before the second request. When the visitor is leaving
// there may be no later, so the rest goes at once, with the page view repeated in
// case it's overtaken. The server matches by pid and ignores repeats.
function flush(leaving) {
  if ((sending && !leaving) || !queue.length || failures >= MAX_FAILURES) return
  const batch = queue.splice(0, ready || leaving ? MAX_BATCH : 1)
  if (!ready && batch[0] !== arrival) batch.unshift(arrival)
  const forPid = pid
  sending = true
  post(batch).then(res => {
    if (res.status >= 500) throw new Error(res.status)
    return res.ok
  }).then(ok => {
    if (forPid !== pid) return
    sending = false
    if (!ok) { failures = MAX_FAILURES; queue = []; return }  // refused: retrying can't help
    failures = 0
    ready = true
    flush()
  }).catch(() => {
    if (forPid !== pid) return
    sending = false
    failures++
    queue = failures < MAX_FAILURES ? [...batch, ...queue] : []  // the next heartbeat retries; ids make that safe
  })
}

/* ---------- time, scroll and sections ---------- */
const started = new WeakSet()  // videos the visitor started
const onPlay = safely(({ target: v }) => {
  const byVisitor = navigator.userActivation?.isActive && !v.autoplay && !v.loop
  started[byVisitor ? 'add' : 'delete'](v)
})

function look() {
  wasVisible = document.visibilityState === 'visible'
  wasFocused = document.hasFocus()
  inView = null
  if (!wasVisible) return
  const h = innerHeight
  scrollPct = Math.max(scrollPct, Math.min(100, Math.round((scrollY + h) / document.documentElement.scrollHeight * 100)))
  // How much of an element's height is on screen.
  const shown = el => { const r = el.getBoundingClientRect(); return Math.min(r.bottom, h) - Math.max(r.top, 0) }
  let most = 0
  for (const el of document.querySelectorAll(SECTIONS)) {
    if (nameOf(el) === 'header') continue  // sticky, so always in view
    const px = shown(el)
    if (px > most) { most = px; inView = nameOf(el) }
  }
  // Watching a video is activity, even with the hands off the mouse. One that
  // plays by itself is not: only sound, or a visitor pressing play, shows interest.
  for (const v of document.querySelectorAll('video')) {
    const chosen = started.has(v) || (!v.muted && v.volume > 0)
    if (chosen && !v.paused && !v.ended && shown(v) > 0) lastActivity = performance.now()
  }
}

// Credit the time since the last tick to the state the page was in then.
function tick() {
  const now = performance.now()
  const from = Math.max(lastTick, now - 5000)  // a longer gap means the computer slept
  if (wasVisible) {
    visible += now - from
    const active = wasFocused ? Math.max(0, Math.min(now, lastActivity + IDLE_MS) - from) : 0
    engaged += active
    if (active && inView) sections[inView] = (sections[inView] || 0) + active
    if (active && step) steps[step] = (steps[step] || 0) + active
  }
  lastTick = now
  look()
}

function reportEngagement() {
  if (visible - sentVisible < 50) return  // leaving fires both pagehide and visibilitychange
  const rounded = times => Object.fromEntries(Object.entries(times).map(([k, ms]) => [k, Math.round(ms)]))
  const props = {
    engaged_ms: Math.round(engaged), visible_ms: Math.round(visible), scroll_pct: scrollPct, sections: rounded(sections),
  }
  if (step) props.steps = rounded(steps)
  sentVisible = visible
  lastSentAt = engaged
  queue = queue.filter(e => e.type !== 'engagement')  // totals are cumulative: only the latest matters
  add('engagement', props)
}

const heartbeat = safely(() => {
  tick()
  if (engaged - lastSentAt >= SEND_EVERY_MS) { reportEngagement(); flush() }
})

const leave = safely(() => {
  tick()
  reportEngagement()
  while (queue.length && failures < MAX_FAILURES) flush(true)
})

const active = safely(() => {
  const now = performance.now()
  if (now - lastActivity < 500) return
  tick()
  lastActivity = now
})

// Coming back to the tab counts as activity.
const back = safely(() => { tick(); lastActivity = lastTick })

const onClick = safely(e => {
  if (e.type === 'auxclick' && e.button !== 1) return
  const el = e.target.closest?.('a[href], button, [role="tab"]')
  if (!el || (e.type === 'auxclick' && el.tagName !== 'A')) return
  const props = describe(el)
  add('click', props)
  if (props.kind === 'book') add('booking_start', { label: props.label, section: props.section })
  flush()
})

/* ---------- for page code ----------
   const visits = import('../js/visits.js').catch(() => null)
   visits.then(v => v?.track('form_step', { step, index, total, action: 'view' }))
   Only these events and fields are sent; anything else is dropped, so an answer can't slip in. */
const PAGE_EVENTS = {
  form_step: ['step', 'index', 'total', 'action'],
  form_error: ['step', 'field'],
  calendar_view: [],
  calendar_pick: [],
  booking_complete: ['source'],
}
const early = []  // events from before the page view started

export const track = safely((type, props = {}) => {
  if (!pid) return void early.push([type, props])
  if (!PAGE_EVENTS[type]) return
  active()  // the visitor did something, even if it was inside the calendar's frame
  const known = PAGE_EVENTS[type].filter(k => props[k] !== undefined)
  add(type, Object.fromEntries(known.map(k => [k, typeof props[k] === 'number' ? props[k] : cut(props[k], 60)])))
  flush()
})

// The step on screen from now on. Active time is counted for each one, so the time on
// a step someone gives up on is known too: it goes with the last report as they leave.
export const timeStep = safely(name => { tick(); step = cut(name, 60) })

// The current page view's id, or null. It changes when the page is restored with
// back/forward, so read it when you need it.
export const currentPid = () => pid ?? null

/* ---------- start ---------- */
function pageView(navType) {
  pid = uuid()
  queue = []; ready = sending = false; failures = 0
  engaged = visible = scrollPct = lastSentAt = 0
  sections = {}; steps = {}; sentVisible = -Infinity
  lastTick = lastActivity = performance.now()
  look()

  const q = new URLSearchParams(location.search)
  const props = {
    path: cut(pagePath(location.pathname), 300), title: cut(document.title, 200),
    referrer: cut(document.referrer.split(/[?#]/)[0], 300),
    viewport_w: innerWidth, viewport_h: innerHeight,
    language: cut(navigator.language, 35), timezone: cut(Intl.DateTimeFormat().resolvedOptions().timeZone, 60),
    nav_type: navType,
  }
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
    if (q.get(k)) props[k] = cut(q.get(k), 200)
  }
  add('page_view', props)
  arrival = queue[0]
  for (const args of early.splice(0)) track(...args)
  flush()
}

// ?ember_internal=1 marks this browser as ours, =0 clears it. The page is a static
// file, so the cookie has to be set here for the server to see it on /e.
function internalSwitch() {
  const url = new URL(location.href)
  const value = url.searchParams.get('ember_internal')
  if (value === null) return
  if (value === '1') document.cookie = `ev_internal=1; Max-Age=${395 * 86400}; Path=/; SameSite=Lax; Secure`
  if (value === '0') document.cookie = 'ev_internal=; Max-Age=0; Path=/; SameSite=Lax; Secure'
  url.searchParams.delete('ember_internal')
  history.replaceState(history.state, '', url)
}

const start = safely(() => {
  safely(internalSwitch)()
  const type = performance.getEntriesByType('navigation')[0]?.type
  pageView(type === 'reload' || type === 'back_forward' ? type : 'navigate')

  setInterval(heartbeat, 1000)
  for (const type of ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'scroll', 'keydown']) {
    addEventListener(type, active, { passive: true, capture: true })
  }
  // Capture phase: the footnote buttons stop their clicks from bubbling.
  document.addEventListener('click', onClick, true)
  document.addEventListener('auxclick', onClick, true)
  document.addEventListener('play', onPlay, true)
  addEventListener('focus', back)
  addEventListener('blur', safely(tick))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' ? leave() : back())
  addEventListener('pagehide', leave)
  addEventListener('pageshow', safely(e => { if (e.persisted) pageView('back_forward') }))
})

if (location.hostname !== 'app.allember.com') {
  // Chrome can load a page before the visitor opens it: that isn't a visit yet.
  if (document.prerendering) document.addEventListener('prerenderingchange', start, { once: true })
  else start()
}
