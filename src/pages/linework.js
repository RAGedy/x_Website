import('../js/visits.js').catch(() => {})
import '../css/linework.css'

/* ============================================================
   linework.js — motion for the "line-work" variant.
   1 mode toggle · 2 in-view switches · 3 hero glow · 4 hero line art
   5 looping mocks · 6 timeline · 7 vertical tabs + wires · 8 chrome
   ============================================================ */

const root = document.documentElement
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const MODE_EVENT = 'linework:mode'
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]

/* ---------- 1 · dark / light ---------- */
const themeMeta = $('meta[name="theme-color"]')
const syncThemeMeta = () => {
  if (themeMeta) themeMeta.content = getComputedStyle(root).getPropertyValue('--bg').trim()
}
$('#mode')?.addEventListener('click', () => {
  const light = root.dataset.mode !== 'light'
  if (light) root.dataset.mode = 'light'
  else delete root.dataset.mode
  try { localStorage.setItem('ae-linework-mode', light ? 'light' : 'dark') } catch {}
  syncThemeMeta()
  document.dispatchEvent(new Event(MODE_EVENT))
})
syncThemeMeta()

/* ---------- 2 · in-view switches ----------
   [data-anim] runs only while on screen (is-on toggles);
   [data-once] reveals a single time (is-in sticks). */
const live = new IntersectionObserver(es => {
  for (const e of es) e.target.classList.toggle('is-on', e.isIntersecting)
}, { threshold: 0.2 })
$$('[data-anim]').forEach(el => live.observe(el))

const once = new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); once.unobserve(e.target) }
}, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' })
$$('[data-once]').forEach(el => once.observe(el))

/* ---------- 3 · hero glow ----------
   The CSS fallback blurs a 1900px conic gradient live, which is costly to
   animate. Where the canvas API allows, bake the blurred gradient into an
   image once per mode and drift that instead. */
const planes = $$('.hero-bg .plane')
function paintGlow() {
  if (!planes.length) return
  const probe = document.createElement('canvas').getContext('2d')
  if (!probe || !('filter' in probe) || typeof probe.createConicGradient !== 'function') return
  const cs = getComputedStyle(root)
  const stops = ['--g1', '--g2', '--g3', '--g4', '--g5'].map(v => cs.getPropertyValue(v).trim())
  const SCALE = 4, MARGIN = 330, W = 1900, H = 1200, BLUR = 110
  const cw = (W + MARGIN * 2) / SCALE, ch = (H + MARGIN * 2) / SCALE
  const cx = (MARGIN + W / 2) / SCALE, cy = (MARGIN + H / 2) / SCALE

  const sharp = document.createElement('canvas')
  sharp.width = cw; sharp.height = ch
  const sx = sharp.getContext('2d')
  // CSS "from 200deg" counts from 12 o'clock; canvas counts from 3 o'clock.
  const grad = sx.createConicGradient((200 - 90) * Math.PI / 180, cx, cy)
  ;[[0, 0], [60, 1], [110, 2], [150, 3], [175, 4], [200, 3], [240, 2], [290, 1], [360, 0]]
    .forEach(([deg, i]) => grad.addColorStop(deg / 360, stops[i]))
  sx.fillStyle = grad
  sx.beginPath()
  sx.ellipse(cx, cy, W / 2 / SCALE, H / 2 / SCALE, 0, 0, Math.PI * 2)
  sx.fill()

  const soft = document.createElement('canvas')
  soft.width = cw; soft.height = ch
  const fx = soft.getContext('2d')
  fx.filter = `blur(${BLUR / SCALE}px)`
  fx.drawImage(sharp, 0, 0)
  root.style.setProperty('--glow-img', `url(${soft.toDataURL('image/png')})`)
  planes.forEach(p => p.classList.add('painted'))
}
try { paintGlow() } catch {}
document.addEventListener(MODE_EVENT, () => { try { paintGlow() } catch {} })

/* ---------- 4 · hero line art ----------
   A whirl: an upward triangle (the old sign for fire), then the same triangle
   again a few degrees round and just small enough that its corners sit on the
   sides of the one before, and so on inward. Straight lines only; the curves
   are what the eye makes of them. The step angle breathes slowly, so the whole
   figure winds and unwinds, and the colour runs from ember at the rim to a
   pale core. */
const canvas = $('canvas.whirl')
const turn = $('.art-turn')
if (canvas) {
  const SIDES = 3, LAYERS = 54, BOX = 320
  const RADIUS = 150, CENTER_Y = 197, TALL = 1.06       // corner radius, centre and stretch inside the box
  const STEP = 1.6, SWING = 0.34, PERIOD = 13            // degrees per layer, ± breathing, seconds
  const HALF = Math.PI / SIDES
  const ctx = canvas.getContext('2d')
  const hex = v => { v = v.trim().replace('#', ''); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)) }
  let rim = [255, 116, 38], core = [255, 227, 163]
  let size = 0, dpr = 1, t0 = null, raf = 0, visible = true   // it opens at the top of the page

  const readColors = () => {
    const cs = getComputedStyle(root)
    rim = hex(cs.getPropertyValue('--lay-a'))
    core = hex(cs.getPropertyValue('--lay-b'))
  }
  const fit = () => {
    const r = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    size = r.width
    canvas.width = Math.max(1, Math.round(r.width * dpr))
    canvas.height = Math.max(1, Math.round(r.height * dpr))
  }
  const easeOut = x => 1 - Math.pow(1 - x, 3)
  const clamp01 = x => Math.min(Math.max(x, 0), 1)

  const frame = now => {
    if (t0 === null) t0 = now
    const t = reduce ? 0 : (now - t0) / 1000
    const k = (size / BOX) * dpr
    // opens wound a little tighter and relaxes into its resting twist
    const settle = reduce ? 1 : easeOut(clamp01(t / 2.4))
    const step = (STEP + (reduce ? 0 : SWING * Math.sin((2 * Math.PI * t) / PERIOD)) + 1.1 * (1 - settle)) * Math.PI / 180
    const shrink = Math.cos(HALF) / Math.cos(HALF - step)   // keeps each corner on the previous side
    ctx.setTransform(k, 0, 0, k, 0, 0)
    ctx.clearRect(0, 0, BOX, BOX)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1.05 / (size / BOX)
    const trace = (r, a) => {
      ctx.beginPath()
      for (let s = 0; s < SIDES; s++) {
        const q = a + (s * 2 * Math.PI) / SIDES
        const x = BOX / 2 + r * Math.cos(q), y = CENTER_Y + r * Math.sin(q) * TALL
        if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y)
      }
      ctx.closePath()
    }
    const mix = heat => `rgb(${rim.map((c, j) => Math.round(c + (core[j] - c) * heat)).join(',')})`
    let r = RADIUS, a = -Math.PI / 2
    for (let i = 0; i < LAYERS; i++) {
      const v = i / (LAYERS - 1)                           // 0 rim → 1 core
      const shown = reduce ? 1 : easeOut(clamp01((t - i * 0.024) / 0.9))
      if (shown > 0) {
        ctx.globalAlpha = shown * (0.6 + 0.4 * v)
        ctx.strokeStyle = mix(reduce ? v : clamp01(v + 0.1 * Math.sin((2 * Math.PI * t) / 5 - v * 7)))
        trace(r, a)
        ctx.stroke()
      }
      r *= shrink
      a += step
    }
    // the ember at the middle: the last triangle, filled and glowing
    const lit = reduce ? 1 : easeOut(clamp01((t - 1.4) / 1.2))
    if (lit > 0) {
      ctx.globalAlpha = lit * (reduce ? 0.9 : 0.78 + 0.16 * Math.sin((2 * Math.PI * t) / 3.4))
      ctx.fillStyle = mix(1)
      ctx.shadowColor = mix(0.35)
      ctx.shadowBlur = 16 * k
      trace(r / shrink, a - step)
      ctx.fill()
      ctx.shadowBlur = 0
    }
    ctx.globalAlpha = 1
    if (visible && !reduce) raf = requestAnimationFrame(frame)
  }
  const kick = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame) }

  readColors(); fit()
  new ResizeObserver(() => { fit(); kick() }).observe(canvas)
  document.addEventListener(MODE_EVENT, () => { readColors(); kick() })
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    if (visible) kick(); else cancelAnimationFrame(raf)
  }).observe(canvas)
  kick()
}
// The figure turns and swells a little as the page scrolls away from it.
if (turn && !reduce) {
  let queued = false
  addEventListener('scroll', () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      const p = Math.min(scrollY / 700, 1)
      turn.style.transform = `rotate(${(p * 20).toFixed(2)}deg) scale(${(1 + p * 0.1).toFixed(3)})`
      queued = false
    })
  }, { passive: true })
}

/* ---------- 5 · looping mocks ----------
   <div data-loop="13"> runs a 13-second script. Inside it, an element with
   data-steps="1.5:press;1.7:-press;2:=New text" gets, at each time (seconds):
     name   → class added      -name → class removed      =text → text replaced
   At the end the body fades, everything snaps back to its starting markup and
   the script runs again. [data-to="#id"] elements (cursor, ripple) are aimed
   at that target's centre before each run. A loop runs only while it is on
   screen and switched on; the timeline switches its stages off and on. */
const loops = new Map()
function initLoop(el) {
  const period = parseFloat(el.dataset.loop) * 1000
  const actors = $$('[data-steps]', el)
  const initial = actors.map(n => ({
    n,
    cls: n.getAttribute('class') || '',
    text: /(^|;)\s*[\d.]+:=/.test(n.dataset.steps) ? n.textContent : null,
  }))
  const steps = []
  for (const n of actors) {
    for (const raw of n.dataset.steps.split(';')) {
      const cut = raw.indexOf(':')
      if (cut < 0) continue
      steps.push({ at: parseFloat(raw.slice(0, cut)) * 1000, n, act: raw.slice(cut + 1).trim() })
    }
  }
  steps.sort((a, b) => a.at - b.at)

  const apply = ({ n, act }) => {
    if (act[0] === '=') n.textContent = act.slice(1)
    else if (act[0] === '-') n.classList.remove(act.slice(1))
    else n.classList.add(act)
  }
  if (reduce) {                              // show the finished state, no loop
    steps.forEach(apply)
    el.classList.add('still')
    return
  }
  const rewind = () => {
    el.classList.add('reset')
    for (const s of initial) {
      s.n.setAttribute('class', s.cls)
      if (s.text !== null) s.n.textContent = s.text
    }
    void el.offsetWidth                      // commit the snap before transitions return
    el.classList.remove('reset')
  }
  const aim = () => {
    const frame = el.getBoundingClientRect()
    for (const p of $$('[data-to]', el)) {
      const target = $(p.dataset.to, el)
      if (!target) continue
      const b = target.getBoundingClientRect()
      p.style.setProperty('--tx', `${(b.left - frame.left + b.width / 2).toFixed(1)}px`)
      p.style.setProperty('--ty', `${(b.top - frame.top + b.height / 2).toFixed(1)}px`)
    }
  }

  let timers = [], running = false, seen = false, enabled = true
  const halt = () => { timers.forEach(clearTimeout); timers = [] }
  const play = () => {
    halt(); rewind(); aim()
    el.classList.remove('fade')
    for (const s of steps) timers.push(setTimeout(apply, s.at, s))
    timers.push(setTimeout(() => el.classList.add('fade'), period - 600))
    timers.push(setTimeout(play, period))
  }
  const sync = () => {
    const want = seen && enabled
    if (want && !running) { running = true; play() }
    else if (!want && running) { running = false; halt() }
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync() }, { threshold: 0.25 }).observe(el)
  loops.set(el, { enable(on) { enabled = on; sync() } })
}
$$('[data-loop]').forEach(initLoop)

// A real screen recording follows the same rule: it plays only while on screen
// and switched on, and starts over each time it is switched back on.
function initDemo(video) {
  if (reduce) { video.controls = true; return }
  let seen = false, enabled = true
  const sync = () => {
    if (seen && enabled) video.play().catch(() => {})
    else video.pause()
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync() }, { threshold: 0.25 }).observe(video)
  loops.set(video, {
    enable(on) {
      if (on && !enabled) { try { video.currentTime = 0 } catch {} }
      enabled = on
      sync()
    },
  })
}
$$('video[data-demo]').forEach(initDemo)

// The mock call's clock: data-clock holds the starting seconds and it counts up while the page is open.
if (!reduce) {
  for (const el of $$('[data-clock]')) {
    let s = +el.dataset.clock || 0
    setInterval(() => {
      if (document.hidden) return
      s += 1
      el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
    }, 1000)
  }
}

/* ---------- 6 · timeline ----------
   --p (0→1) is how far the ember line has run down the rail. A node the line
   has reached is "open" (unlocked); the furthest open one is "active".
   Pinned (desktop): the section sticks for TRAVEL px and --p follows scroll,
   reaching the last node at REACH of the way so step 3 gets time on screen.
   Unpinned (phones, short windows): --p follows a reading line across the
   viewport instead. */
const tl = $('.tl')
if (tl) {
  const pin = $('.tl-pin', tl), body = $('.tl-body', tl), rail = $('.tl-rail', tl)
  const steps = $$('[data-step]', tl)
  const nodes = steps.map(s => $('.tl-node', s))
  const stepLoops = steps.map(s => loops.get($('[data-loop], video[data-demo]', s)))
  const header = $('#head')
  const TRAVEL = 760, REACH = 0.8, READING_LINE = 0.58
  const wide = matchMedia('(min-width: 861px)')
  let marks = [0, 0.5, 1], pinned = false, pinTop = 0, current = -1, queued = false

  const offsetIn = el => { let y = 0; for (let n = el; n && n !== body; n = n.offsetParent) y += n.offsetTop; return y }
  const clamp01 = x => Math.min(Math.max(x, 0), 1)

  const update = () => {
    queued = false
    let p
    if (pinned) {
      p = clamp01((pinTop - tl.getBoundingClientRect().top) / (TRAVEL * REACH))
    } else {
      const r = rail.getBoundingClientRect()
      p = r.height ? clamp01((innerHeight * READING_LINE - r.top) / r.height) : 0
    }
    body.style.setProperty('--p', p.toFixed(4))
    let reached = 0
    marks.forEach((m, i) => { if (p >= m - 0.004) reached = i })
    if (reached === current) return
    current = reached
    steps.forEach((s, i) => {
      s.classList.toggle('is-open', i <= reached)
      s.classList.toggle('is-active', i === reached)
      // pinned: only the stage on show plays; unpinned: every unlocked stage does
      stepLoops[i]?.enable(pinned ? i === reached : i <= reached)
    })
  }
  const measure = () => {
    const centers = nodes.map(n => offsetIn(n) + n.offsetHeight / 2)
    const span = Math.max(centers[centers.length - 1] - centers[0], 1)
    body.style.setProperty('--rail-top', `${centers[0]}px`)
    body.style.setProperty('--rail-h', `${span}px`)
    marks = centers.map(c => (c - centers[0]) / span)
    pinned = wide.matches && innerHeight >= 600
    tl.classList.toggle('is-pinned', pinned)
    if (pinned) {
      const h = pin.offsetHeight
      // if the panel is taller than the window, pin it by its bottom edge instead
      pinTop = Math.min(header ? header.offsetHeight : 0, innerHeight - h)
      tl.style.setProperty('--pin-h', `${h}px`)
      tl.style.setProperty('--travel', `${TRAVEL}px`)
      tl.style.setProperty('--pin-top', `${pinTop}px`)
    }
    current = -1
    update()
  }
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(update) } }
  addEventListener('scroll', onScroll, { passive: true })
  addEventListener('resize', measure)
  new ResizeObserver(measure).observe(body)
  document.fonts?.ready.then(measure)
  measure()
}

/* ---------- 7 · vertical tabs + wires ----------
   Each tab panel lists its tools, its Hearth modules and who it serves
   (data-tools / data-stack / data-user). Both lists sit on the left and wire
   into the Hearth hub; the hub wires out to the people using it. */
const flow = $('#flow')
const tabs = $$('.tabs [role="tab"]')
if (flow && tabs.length && !flow.closest('[hidden]')) {
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')))
  const toolsEl = $('#flow-tools'), stackEl = $('#flow-stack'), userEl = $('#flow-user')
  const wires = $('.wires', flow), hub = $('[data-hub]', flow)
  const NS = 'http://www.w3.org/2000/svg'
  const ASSETS = '/assets/tools/'
  // img: full-colour mark · mask: one-colour mark that follows the theme ·
  // word: a wordmark that already spells the name, so it replaces the label
  const LOGOS = {
    'Claude': { img: 'claude.svg' },
    'Claude Code': { img: 'claude.svg' },
    'Microsoft 365 Copilot': { img: 'copilot.svg' },
    'Azure OpenAI': { img: 'azure.svg' },
    'Excel': { img: 'excel.svg' },
    'OneStream': { mask: 'onestream.svg' },
    'FactSet': { word: 'factset.svg', ratio: 409.45 / 79.248 },
  }

  const masked = (file, cls = 'lm') => {
    const el = document.createElement('b')
    el.className = cls
    el.style.setProperty('--m', `url(${ASSETS}${file})`)
    return el
  }
  const node = (name, kind, i) => {
    const el = document.createElement('div')
    el.className = `node is-${kind}`
    el.dataset.wire = 'in'
    el.style.setProperty('--i', i)
    const logo = kind === 'tool' ? LOGOS[name] : null
    if (logo?.word) {
      const mark = masked(logo.word, 'lm word')
      mark.style.setProperty('--r', logo.ratio.toFixed(2))
      el.append(mark)
      return el
    }
    const badge = document.createElement('i')
    if (logo?.img) {
      const img = new Image()
      img.src = ASSETS + logo.img
      img.alt = ''
      badge.append(img)
    } else if (logo?.mask) {
      badge.append(masked(logo.mask))
    } else {
      badge.textContent = name.replace(/^Hearth\s+/, '')[0]
    }
    const label = document.createElement('span')
    label.textContent = name
    el.append(badge, label)
    return el
  }

  // Layout box relative to the flow, ignoring the nodes' entry transforms.
  const box = el => {
    let x = 0, y = 0
    for (let n = el; n && n !== flow; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight }
  }

  function drawWires() {
    const W = flow.offsetWidth, H = flow.offsetHeight
    if (!W || !H) return
    wires.setAttribute('viewBox', `0 0 ${W} ${H}`)
    wires.replaceChildren()
    const h = box(hub)
    $$('[data-wire]', flow).forEach((n, i) => {
      const b = box(n)
      let a, z, sideways = true
      if (b.x + b.w <= h.x + 1) { a = [b.x + b.w, b.y + b.h / 2]; z = [h.x, h.y + h.h / 2] }                 // left of the hub
      else if (b.x >= h.x + h.w - 1) { a = [b.x, b.y + b.h / 2]; z = [h.x + h.w, h.y + h.h / 2] }           // right of it
      else if (b.y + b.h <= h.y + 1) { a = [b.x + b.w / 2, b.y + b.h]; z = [h.x + h.w / 2, h.y]; sideways = false }   // above
      else { a = [b.x + b.w / 2, b.y]; z = [h.x + h.w / 2, h.y + h.h]; sideways = false }                     // below
      const out = n.dataset.wire === 'out'
      if (out) [a, z] = [z, a]                              // pulses leave the hub
      const mx = (a[0] + z[0]) / 2, my = (a[1] + z[1]) / 2
      const d = sideways
        ? `M${a[0]},${a[1]} C${mx},${a[1]} ${mx},${z[1]} ${z[0]},${z[1]}`
        : `M${a[0]},${a[1]} C${a[0]},${my} ${z[0]},${my} ${z[0]},${z[1]}`
      const line = document.createElementNS(NS, 'path')
      line.setAttribute('d', d)
      line.setAttribute('class', out ? 'w out' : 'w')
      wires.append(line)
      if (reduce) return
      const pulse = document.createElementNS(NS, 'path')
      pulse.setAttribute('d', d)
      pulse.setAttribute('class', out ? 'p out' : 'p')
      wires.append(pulse)
      pulse.style.setProperty('--len', Math.ceil(pulse.getTotalLength()))
      pulse.style.animationDelay = `${(-(i * 0.73) % 2.6).toFixed(2)}s`
    })
  }

  const select = (i, focus) => {
    tabs.forEach((t, j) => {
      const on = i === j
      t.setAttribute('aria-selected', on)
      t.tabIndex = on ? 0 : -1
      panels[j].hidden = !on
    })
    const d = panels[i].dataset
    toolsEl.replaceChildren(...d.tools.split('|').map((n, k) => node(n, 'tool', k)))
    stackEl.replaceChildren(...d.stack.split('|').map((n, k) => node(n, 'stack', k + 3)))
    userEl.textContent = d.user
    drawWires()
    if (focus) tabs[i].focus()
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(i))
    t.addEventListener('keydown', e => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!step) return
      e.preventDefault()
      select((i + step + tabs.length) % tabs.length, true)
    })
  })
  select(0)
  new ResizeObserver(drawWires).observe(flow)
  document.fonts?.ready.then(drawWires)
}

/* ---------- 8 · chrome ---------- */
const head = $('#head'), burger = $('#burger')
burger?.addEventListener('click', () => {
  burger.setAttribute('aria-expanded', head.classList.toggle('open'))
})
$$('#nav a').forEach(a => a.addEventListener('click', () => {
  head.classList.remove('open')
  burger?.setAttribute('aria-expanded', 'false')
}))
