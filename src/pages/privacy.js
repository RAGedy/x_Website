import('../js/visits.js').catch(() => {})
import '../css/site.css'
import '../css/pages/privacy.css'
import '../js/nav.js'

// Tracking names for this page (ANALYTICS.md). Set here so the policy itself needs no markup for them.
const names = [
  ['.nav-outer', 'section', 'header'],
  ['.page-hero', 'section', 'hero'],
  ['.page-bottom', 'section', 'policy'],
  ['body > footer', 'section', 'footer'],
  ['.nav-side [href*="neetocal.com"]', 'track', 'book-header'],
  ['body > footer [href*="neetocal.com"]', 'track', 'book-footer'],
  ['#navBurger', 'track', 'menu-toggle'],
  ['.page-bottom [href^="mailto:privacy@"]', 'track', 'email-privacy'],
]
for (const [selector, key, name] of names) document.querySelectorAll(selector).forEach(el => { el.dataset[key] = name })
document.querySelectorAll('button.nav-link').forEach(el => { el.dataset.track = `menu-${el.textContent.trim().toLowerCase().replaceAll(' ', '-')}` })

// Booking goes through our own form. Changed here so the policy itself stays as written.
document.querySelectorAll('[href*="neetocal.com"]').forEach(a => { a.href = '/book'; a.removeAttribute('target') })
