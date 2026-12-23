import('../js/visits.js').catch(() => {})
import '../css/site.css'
import '../css/pages/terms.css'
import '../js/nav.js'

// Booking goes through our own form. Changed here so the terms text itself stays as written.
document.querySelectorAll('[href*="neetocal.com"]').forEach(a => { a.href = '/book'; a.removeAttribute('target') })
