import './linework.js'
import '../css/pages/book.css'
import { STEPS, CONSENT, CONSENT_VERSION } from '../js/bookQuestions.js'

/* ============================================================
   book.js: the questions on /book, then the calendar.
   1 saved answers · 2 sending the lead · 3 drawing a step
   4 moving between steps · 5 keyboard · 6 calendar · 7 start
   Contact details and answers go to POST /lead only: never to
   the tracker, this page's address or the console.
   ============================================================ */

const visits = import('../js/visits.js').catch(() => null)
const track = (type, props) => visits.then(v => v?.track(type, props))
const $ = s => document.querySelector(s)
const root = $('#book'), form = $('#form'), card = $('#card'), cal = $('#cal')
const TOTAL = STEPS.length
const indexOf = key => STEPS.findIndex(s => s.key === key)
const typesWithKeyboard = matchMedia('(hover:hover) and (pointer:fine)').matches
const el = (tag, props = {}, ...kids) => {
  const { data, aria, ...rest } = props
  const node = Object.assign(document.createElement(tag), rest)
  for (const k in data) node.dataset[k] = data[k]
  for (const k in aria) node.setAttribute(`aria-${k}`, aria[k])
  node.append(...kids)
  return node
}

/* ---------- 1 · saved answers (this tab only) ---------- */
const SAVED = 'ember-book'
const fresh = () => ({
  lead_id: crypto.randomUUID(), view: 'contact', step: null, status: 'partial', unsent: false,
  contact: { first_name: '', last_name: '', phone: '', email: '' },
  consent: { sms_followup: false, sms_marketing: false }, answers: {}, website: '',
})
let state = fresh()
let booked = false
try { state = { ...state, ...JSON.parse(sessionStorage.getItem(SAVED)) } } catch {}
const save = () => {
  try { booked ? sessionStorage.removeItem(SAVED) : sessionStorage.setItem(SAVED, JSON.stringify(state)) } catch {}
}

/* ---------- 2 · sending the lead ----------
   Every request holds everything so far, and the server keeps whatever arrives
   last. So they go strictly one at a time, and a retry is built from the current
   answers, never from an old request. A failure is retried in the background and
   never holds up the visitor. */
const RETRY_S = [2, 5, 15, 30, 60]
// Longer than api/forward.js waits for Mello (8 s), so a request we give up on can't still arrive after a newer one.
const TIMEOUT_MS = 20_000
let sending = false, failures = 0, retry, revision = 0, inFlight = -1

const lead = pid => JSON.stringify({
  v: 1, lead_id: state.lead_id, pid, host: location.host, step: state.step, status: state.status,
  contact: Object.fromEntries(Object.entries(state.contact).map(([k, v]) => [k, v.trim()])),
  consent: { ...state.consent, text_version: CONSENT_VERSION },
  answers: STEPS.filter(s => state.answers[s.key]).map(s => {
    const value = state.answers[s.key]
    return { key: s.key, question: s.question, value, label: s.options?.find(o => o.value === value)?.label ?? value }
  }),
  website: state.website,
})

function record(step, status = state.status) {
  state.step = step
  state.status = status
  state.unsent = true
  revision++
  failures = 0
  save()
  send()
}

let lastPid = null
async function send() {
  if (sending || !state.unsent) return
  sending = true
  clearTimeout(retry)
  let wait = 0
  try {
    const tracker = await Promise.race([visits, new Promise(done => setTimeout(done, 2000, null))])
    lastPid = tracker?.currentPid() ?? null
    const sent = inFlight = revision
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
    const res = await fetch('/lead', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: lead(lastPid), keepalive: true, signal: abort.signal,
    }).finally(() => clearTimeout(timer))
    if (!res.ok && res.status !== 400) {   // 400 is a refusal: the same request would be refused again
      wait = Number(res.headers.get('Retry-After')) || 0
      throw 0
    }
    if (res.status === 400) correct((await res.json().catch(() => null))?.field)
    failures = 0
    if (sent === revision) { state.unsent = false; save() }
  } catch {
    const s = Math.max(wait, RETRY_S[Math.min(failures++, RETRY_S.length - 1)])
    retry = setTimeout(send, s * 1000)
    sending = false
    inFlight = -1
    return
  }
  sending = false
  inFlight = -1
  send()
}
addEventListener('online', send)
// Leaving with something unsent: one last try that outlives the page. Not needed when the request
// already under way holds the same answers, because that one outlives the page too.
addEventListener('pagehide', () => {
  if (state.unsent && inFlight !== revision) navigator.sendBeacon?.('/lead', new Blob([lead(lastPid)], { type: 'application/json' }))
})

/* ---------- 3 · drawing a step ---------- */
const LAYERS_PER_STEP = 6
const whirl = $('#whirl')
{
  // The same construction as the homepage figure (linework.js, section 4), standing still.
  const RADIUS = 150, CENTER_Y = 197, TALL = 1.06, TWIST = 1.75 * Math.PI / 180, HALF = Math.PI / 3
  const layers = TOTAL * LAYERS_PER_STEP
  const shrink = Math.cos(HALF) / Math.cos(HALF - TWIST)
  let r = RADIUS, a = -Math.PI / 2
  for (let i = 0; i <= layers; i++) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
    p.setAttribute('points', [0, 1, 2].map(s => {
      const q = a + s * 2 * Math.PI / 3
      return `${(160 + r * Math.cos(q)).toFixed(2)},${(CENTER_Y + r * Math.sin(q) * TALL).toFixed(2)}`
    }).join(' '))
    p.style.setProperty('--heat', `${Math.round(i / layers * 100)}%`)
    p.style.setProperty('--d', `${(i % LAYERS_PER_STEP) * 0.05}s`)
    if (i === layers) p.classList.add('core')
    whirl.append(p)
    r *= shrink; a += TWIST
  }
}
function progress(done) {
  [...whirl.children].forEach((p, i) => p.classList.toggle('lit', i < done * LAYERS_PER_STEP || done === TOTAL))
  $('#bar').style.setProperty('--done', done / TOTAL)
  $('#bar').setAttribute('aria-valuenow', done)
}

const PEOPLE = [
  ['first_name', 'First name', { autocomplete: 'given-name', autocapitalize: 'words' }],
  ['last_name', 'Last name', { autocomplete: 'family-name', autocapitalize: 'words' }],
  ['phone', 'Phone number', { type: 'tel', autocomplete: 'tel', inputMode: 'tel' }],
  ['email', 'Email', { type: 'email', autocomplete: 'email', inputMode: 'email', autocapitalize: 'none', spellcheck: false }],
]
// The same rules as Mello's /lead, so nothing accepted here is refused there.
const EMAIL = /^[a-z0-9.!$&'*+/=^_`{|}~-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i
const PHONE = /^\+?[\d\s().-]+(\s*(x|ext\.?)\s*\d{1,6})?$/i
const digits = s => s.replace(/(x|ext).*$/i, '').replace(/\D/g, '').length
const checks = {
  first_name: v => v ? '' : 'Enter your first name.',
  last_name: v => v ? '' : 'Enter your last name.',
  phone: v => !v ? 'Enter your phone number.' : PHONE.test(v) && digits(v) >= 7 && digits(v) <= 15 ? '' : 'Check this number. Include the area code.',
  email: v => !v ? 'Enter your email.' : EMAIL.test(v) ? '' : 'Check this address. It should look like name@company.com.',
}
const contactOk = () => Object.keys(checks).every(k => !checks[k](state.contact[k].trim()))

const bodies = {
  contact() {
    const fields = PEOPLE.map(([name, label, props]) => {
      const input = el('input', { id: name, name, type: 'text', required: true, maxLength: { phone: 40, email: 254 }[name] || 80,
        value: state.contact[name], aria: { describedby: `${name}-bad` }, ...props })
      input.addEventListener('input', () => { state.contact[name] = input.value; mark(input, ''); save() })
      return el('div', { className: 'field' }, el('label', { htmlFor: name }, label), input, el('span', { className: 'bad', id: `${name}-bad` }))
    })
    const consents = Object.entries(CONSENT).map(([name, [before, kind, after]]) => {
      const box = el('input', { type: 'checkbox', name, checked: state.consent[name] })
      box.addEventListener('change', () => { state.consent[name] = box.checked; save() })
      const link = (href, text, track) => el('a', { href, target: '_blank', rel: 'noopener', data: { track } }, text)
      return el('label', { className: 'consent' }, box, el('span', {}, before, el('b', {}, kind), after, ' ',
        link('/terms', 'Terms', 'consent-terms'), ' and ', link('/privacy', 'Privacy Policy', 'consent-privacy'), '.'))
    })
    // Hidden from people. Only a form-filling robot puts anything here.
    const trap = el('input', { type: 'text', name: 'leave_empty', tabIndex: -1, autocomplete: 'off' })
    trap.addEventListener('input', () => { state.website = trap.value })
    return [el('div', { className: 'fields' }, ...fields), el('div', { className: 'consents' }, ...consents),
      el('div', { className: 'leave-empty', aria: { hidden: 'true' } }, trap)]
  },
  choice(step) {
    return [el('div', { className: 'choices' }, ...step.options.map((o, i) => {
      const input = el('input', { type: 'radio', name: step.key, value: o.value, checked: state.answers[step.key] === o.value, aria: { describedby: 'bad' } })
      input.addEventListener('change', () => { state.answers[step.key] = o.value; $('#bad').textContent = ''; save() })
      return el('label', { className: 'choice' }, input, el('kbd', { aria: { hidden: 'true' } }, 'ABCDEFGH'[i]), el('span', {}, o.label))
    })), el('span', { className: 'bad', id: 'bad' })]
  },
  text(step) {
    const area = el('textarea', { className: 'answer', id: 'answer', name: step.key, maxLength: step.max, placeholder: `For example: ${step.placeholder}`,
      value: state.answers[step.key] || '', aria: { labelledby: 'question', describedby: 'bad hint' } })
    area.addEventListener('input', () => { state.answers[step.key] = area.value; mark(area, '', '#bad'); save() })
    return [area, el('span', { className: 'bad', id: 'bad' })]
  },
}

function mark(input, message, at = `#${input.id}-bad`) {
  message ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid')
  $(at).textContent = message
}

function drawStep(step) {
  const i = indexOf(step.key)
  const keys = !typesWithKeyboard || step.type === 'contact' ? '' :
    step.type === 'text' ? 'Shift + Enter for a new line' : 'Letter to choose, Enter to continue'
  const acts = el('div', { className: 'book-acts' },
    el('button', { type: 'submit', className: 'pillbtn ember', data: { track: 'form-continue' } }, i === TOTAL - 1 ? 'See open times' : 'Continue'))
  if (i) acts.append(backButton('Back', 'form-back'))
  if (keys) acts.append(el('span', { className: 'book-keys' }, keys))
  form.replaceChildren(
    el('div', { className: 'book-step' },
      el('p', { className: 'book-count' }, `${i + 1} of ${TOTAL}`),
      el('fieldset', {},
        el('legend', {}, el('h2', { id: 'question', tabIndex: -1 }, step.question)),
        ...(step.hint ? [el('p', { className: 'book-hint', id: 'hint' }, step.hint)] : []),
        el('div', { className: 'book-body' }, ...bodies[step.type](step)))),
    acts)
}

function drawEnding() {
  const name = state.contact.first_name.trim()
  form.replaceChildren(
    el('div', { className: 'book-step' },
      el('h2', { id: 'question', tabIndex: -1 }, 'No problem. Come back whenever you’re ready.'),
      el('div', { className: 'book-body book-end-text' },
        el('p', {}, `Thanks for telling us${name ? `, ${name}` : ''}. When you want to know what’s worth automating, the call is free and takes 20 minutes.`))),
    el('div', { className: 'book-acts' },
      el('button', { type: 'button', className: 'pillbtn ember', data: { track: 'ending-change-answer' }, onclick: back }, 'Change my answer'),
      el('a', { className: 'pillbtn', href: '/#approach', data: { track: 'ending-see-how' } }, 'See how Ember works')))
}
const backButton = (text, track) => el('button', { type: 'button', className: 'book-back', data: { track }, onclick: back }, text)

/* ---------- 4 · moving between steps ----------
   Each view is a history entry, so the browser's Back button goes one step back. */
const ends = step => step.options?.find(o => o.value === state.answers[step.key])?.ends
const answered = step => step.type === 'contact' ? contactOk() : Boolean(state.answers[step.key]?.trim())

// The first view not yet earned: an unanswered step, the ending, or the calendar.
function furthest() {
  for (const step of STEPS) {
    if (!answered(step)) return step.key
    if (ends(step)) return 'ending'
  }
  return 'calendar'
}
const order = view => view === 'calendar' ? TOTAL : view === 'ending' ? STEPS.findIndex(ends) + 1 : indexOf(view)
const allowed = view => {
  const limit = furthest()
  return view === limit || (view !== 'ending' && order(view) >= 0 && order(view) < order(limit)) ? view : limit
}

// The server refused a contact detail that passed the checks here. Ask for it again, once,
// unless the visitor already has the calendar.
let corrected = false
function correct(field) {
  if (corrected || !checks[field] || view === 'calendar') return
  corrected = true
  if (view !== 'contact') go('contact')
  mark(form.elements[field], checks[field]('').replace('Enter', 'Check'))
  form.elements[field].focus()
  track('form_error', { step: 'contact', field })
}

let view = null
function show(next, { focus = true } = {}) {
  view = state.view = next
  save()
  visits.then(v => v?.timeStep(next))
  const step = STEPS[indexOf(next)]
  const atCalendar = next === 'calendar'
  root.classList.toggle('is-calendar', atCalendar)
  root.classList.toggle('is-under-way', next !== 'contact' && !atCalendar)
  root.classList.add('is-new')
  card.hidden = atCalendar
  progress(atCalendar ? TOTAL : order(next))
  $('#bar').setAttribute('aria-valuetext', step ? `Step ${indexOf(next) + 1} of ${TOTAL}` : 'Done')

  if (atCalendar) { showCalendar(); if (focus) title.focus({ preventScroll: true }) } else {
    hideCalendar()
    step ? drawStep(step) : drawEnding()
    if (next === 'commitment') warmCalendar()
    if (focus) (step?.type === 'text' && typesWithKeyboard ? $('#answer') : $('#question')).focus({ preventScroll: true })
    const about = step ?? STEPS.find(ends)   // the ending belongs to the question that led to it
    track('form_step', { step: about.key, index: indexOf(about.key) + 1, total: TOTAL, action: step ? 'view' : 'end' })
  }
  if (focus) scrollTo({ top: 0, behavior: 'instant' })
}
function go(next) {
  history.pushState({ book: next, depth: (history.state?.depth ?? 0) + 1 }, '')
  show(next)
}
function leaving() {
  const i = indexOf(view)
  if (i >= 0) track('form_step', { step: view, index: i + 1, total: TOTAL, action: 'back' })
}
function back() {
  if (history.state?.depth > 0) history.back()   // popstate does the rest
}
addEventListener('popstate', e => {
  if (!e.state?.book) return
  // Once booked, Back leaves the page instead of walking through the old questions.
  if (booked) return history.go(-(e.state.depth + 1))
  const next = allowed(e.state.book)
  if (view !== next && order(next) < order(view)) leaving()
  show(next)
})

form.addEventListener('submit', e => {
  e.preventDefault()
  const step = STEPS[indexOf(view)]
  if (!step) return
  if (!check(step)) return
  track('form_step', { step: step.key, index: indexOf(step.key) + 1, total: TOTAL, action: 'complete' })
  const last = step.key === 'commitment' && !ends(step)
  record(step.key, last ? 'complete' : state.status)
  go(ends(step) ? 'ending' : last ? allowed('calendar') : STEPS[indexOf(step.key) + 1].key)
})

function check(step) {
  if (step.type === 'contact') {
    // Read the boxes themselves: some autofills don't announce their changes.
    const wrong = PEOPLE.map(([name]) => {
      const input = form.elements[name]
      state.contact[name] = input.value
      const message = checks[name](input.value.trim())
      mark(input, message)
      if (message) track('form_error', { step: step.key, field: name })
      return message && input
    }).filter(Boolean)
    wrong[0]?.focus()
    return !wrong.length
  }
  if (answered(step)) return true
  track('form_error', { step: step.key, field: step.key })
  if (step.type === 'text') { mark($('#answer'), 'Write a few words so we can prepare.', '#bad'); $('#answer').focus() } else {
    $('#bad').textContent = 'Pick one to continue.'
    form.querySelector('[type=radio]').focus()
  }
  return false
}

/* ---------- 5 · keyboard ---------- */
document.addEventListener('keydown', e => {
  const step = STEPS[indexOf(view)]
  if (!step || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat) return
  const at = e.target
  if (step.type === 'text' && at.id === 'answer' && e.key === 'Enter' && !e.shiftKey && typesWithKeyboard) {
    e.preventDefault()
    return form.requestSubmit()
  }
  if (step.type !== 'choice' || at.closest?.('a, button')) return
  const radio = form.querySelectorAll('[type=radio]')[e.key.length === 1 ? e.key.toUpperCase().charCodeAt(0) - 65 : -1]
  if (radio) { radio.click(); radio.focus() }
  else if (e.key === 'Enter') { e.preventDefault(); form.requestSubmit() }
})

/* ---------- 6 · calendar ----------
   NeetoCal's own inline embed. It takes the name and email for its booking form
   from the frame's address (the only way it offers without an API key), so they
   go to NeetoCal over HTTPS and never into this page's address. */
const NEETOCAL = 'https://allember.neetocal.com'
const CALENDAR = 'discovery-call', CALENDAR_ID = 'b7273dea-9fbc-4005-8f04-083f2be9ef08'
let frameFor = null, ready = false, counted = false, stuckTimer
const frame = () => $('#neetocal iframe')
const title = $('#title'), sub = $('#sub')
const intro = title.innerHTML
const loadScript = () => {
  if (window.neetoCal) return
  window.neetoCal = { embed: (...args) => window.neetoCal.q.push(args), q: [] }
  document.head.append(el('script', { src: 'https://cdn.neetocal.com/javascript/embed.js', async: true, onerror: stuck }))
}

function loadCalendar() {
  const { first_name, last_name, email } = state.contact
  const queryParams = { name: `${first_name.trim()} ${last_name.trim()}`, email: email.trim(), ev_ref: state.lead_id, dynamicHeight: 'true' }
  const key = JSON.stringify(queryParams)
  if (frameFor === key) return
  frameFor = key
  ready = false
  cal.classList.remove('is-ready')
  $('#neetocal').replaceChildren()
  document.querySelectorAll('[data-cal-link]').forEach(a => { a.href = `${NEETOCAL}/${CALENDAR}?ev_ref=${state.lead_id}` })
  loadScript()
  window.neetoCal.embed({
    type: 'inline', organization: 'allember', id: CALENDAR_ID, slug: CALENDAR, elementSelector: '#neetocal',
    styles: 'height: 100%; width: 100%;', queryParams,
    isSidebarAndCoverImgHidden: 'true', shouldForwardQueryParams: 'false',
  })
}
function warmCalendar() {
  cal.hidden = false
  cal.inert = true
  cal.classList.add('is-warming')
  loadCalendar()
}
function hideCalendar() {
  clearTimeout(stuckTimer)
  cal.classList.remove('is-warming')
  cal.hidden = true
  title.innerHTML = intro
  sub.hidden = true
}
function showCalendar() {
  cal.hidden = cal.inert = false
  cal.classList.remove('is-warming')
  title.textContent = `Pick a time, ${state.contact.first_name.trim()}.`
  sub.hidden = false
  sub.textContent = '20 minutes on Google Meet, free. Times are shown in your time zone.'
  loadCalendar()
  settle()
  if (!ready) stuckTimer = setTimeout(stuck, 12_000)
}
function stuck() {
  if (!ready) $('#cal-stuck').hidden = false, $('#cal-loading').hidden = true
}
function settle() {
  $('#cal-loading').hidden = ready
  if (!ready) return
  clearTimeout(stuckTimer)
  $('#cal-stuck').hidden = true
  cal.classList.add('is-ready')
  frame().title = 'Calendar: pick a time for your call'
  if (view === 'calendar' && !counted) { counted = true; track('calendar_view') }
}

addEventListener('message', e => {
  if (e.origin !== NEETOCAL || !frame() || e.source !== frame().contentWindow) return
  const { type, source, payload } = e.data ?? {}
  // The calendar reports its height once it has drawn itself.
  if (type === 'neeto-cal-height-change-event' && e.data.height > 0 && !ready) { ready = true; settle() }
  // A time was clicked, not booked yet. Which one isn't recorded.
  if (source === 'neetocal' && type === 'slot_selected' && view === 'calendar' && !booked) track('calendar_pick')
  // Sent by NeetoCal's confirmation page. It also fires, without a date, if that page opens with no booking.
  if (source === 'neetocal' && type === 'booking_confirmed' && /^\d{4}-\d\d-\d\d$/.test(payload?.date)) confirmBooking(payload)
})

function confirmBooking({ date, time, time_zone }) {
  const at = new Date(`${date}T${/^\d\d:\d\d/.test(time) ? time.slice(0, 5) : '12:00'}`)
  const day = at.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const hour = /^\d\d:\d\d/.test(time) ? ` at ${at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : ''
  title.textContent = `You’re booked, ${state.contact.first_name.trim()}.`
  sub.textContent = `${day}${hour}${time_zone ? ` (${time_zone.replaceAll('_', ' ')})` : ''}. No prep needed, but a recent software bill or your messiest workflow is a good thing to bring.`
  $('#say').textContent = `Your call is booked for ${day}${hour}.`
  $('#cal-foot').hidden = true
  scrollTo({ top: 0, behavior: 'smooth' })
  if (booked) return   // rescheduled from the confirmation
  booked = true
  record('calendar', 'booked')
  track('booking_complete', { source: 'embed' })
  visits.then(v => v?.timeStep('booked'))
}
$('#cal-back').addEventListener('click', () => {
  // Not history.back(): the calendar adds its own entries, and Back would only move inside it.
  go('commitment')
})

/* ---------- 7 · start ---------- */
const first = allowed(history.state?.book ?? state.view)
if (!history.state?.book) {
  // Back from a restored step should still go to the step before it.
  const path = first === 'contact' ? [] : STEPS.slice(0, order(first)).map(s => s.key)
  ;[...path, first].forEach((book, depth) => history[depth ? 'pushState' : 'replaceState']({ book, depth }, ''))
} else if (history.state.book !== first) history.replaceState({ ...history.state, book: first }, '')
show(first, { focus: false })
send()
