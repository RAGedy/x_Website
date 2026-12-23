# Visitor tracking

We record how people use the public site: where they land, what they click, how long they spend on each page and section, and how far they get in booking a call. There is no third-party analytics.

> **Rule: any change to a page, section, button or the booking flow must update both the tracking names and this file, in the same commit.** `npm test` fails if they drift apart.

## How it works

`src/js/visits.js` in the browser → `POST /e` on our own domain → a small Vercel Function, `api/forward.js` → Mello's `/collect` → Mello's `/marketing` dashboard (sign-in required).

- Each page's script in `src/pages/` starts the tracker with `import('../js/visits.js').catch(() => {})`. It stays a separate file so that an ad blocker or an error can only stop the tracking, never the page.
- The page view is sent first. Everything else waits for its response, because that response sets the visitor cookie. If the visitor leaves before it arrives, everything is sent anyway and Mello matches it by page view id (`pid`).
- The Function adds the visitor's IP address and country, which a plain rewrite to Mello loses. The booking form's `/lead` goes through it too. Without a country, Mello puts everyone in privacy mode. To forward another address, add it to `PATHS` there and add a rewrite in `vercel.json`.
- If `/e` fails three times in a row, or refuses a request, tracking stops until the next page view.
- Not tracked: `/hearth-login`, `app.allember.com`, and pages that aren't in the build.

## Events

| Event | When | What it holds |
|---|---|---|
| `page_view` | A page opens, or is restored with back/forward | path, title, referrer (no query string), the five `utm_` tags, `viewport_w`, `viewport_h`, language, timezone, `nav_type` |
| `engagement` | Every 15 s of active time, and on leaving | Running totals for the page view: `engaged_ms`, `visible_ms`, `scroll_pct`, `sections`, and on `/book` `steps` |
| `click` | Any link, button or tab | `label`, `kind`, `section`, and `href` without its query string |
| `booking_start` | Also sent when the link goes to `/book` or straight to NeetoCal | `label`, `section` |
| `form_step` | `/book`: a step is shown, answered, or left with Back, or its answer led to the polite ending | `step`, `index`, `total`, `action` (view, complete, back, end) |
| `form_error` | `/book`: Continue was pressed with a missing or wrong answer | `step`, `field` |
| `calendar_view` | `/book`: the calendar has loaded and is on screen, once per page view | nothing |
| `calendar_pick` | `/book`: a time was clicked in the calendar, each time | nothing, not even the time |
| `booking_complete` | `/book`: the embedded calendar reports a confirmed booking | `source` (`embed`) |

- **Kinds:** `book`, `nav` (header and footer links), `tab`, `outbound`, `email`, `control` (buttons), `link` (the rest, including phone numbers).
- **Active time** (`engaged_ms`) counts while the tab is visible and focused and there was activity in the last 30 seconds: mouse, touch, scroll, a key press, coming back to the tab, or watching a video on screen that they started or that has sound. A video that autoplays or loops silently, like the homepage demo, doesn't count.
- **Section time:** each active second goes to the one section filling most of the screen. The header is sticky, so it gets clicks but no time.
- **Step time** (`steps`, `/book` only): each active second also goes to the step on screen: a question's key, `ending`, `calendar` or `booked`. It is sent on leaving too, so the time on a step someone gives up on is known. Inside NeetoCal's frame we can't see activity, so `calendar` is a minimum.
- **Scroll** is the deepest point seen, including the first screen. A short page starts near 100%.

We never record what someone types, form values, or full addresses with query strings.

## Section keys and labels

A section's key is its `data-section`, or its `id` if it has none. A click's label is the element's `data-track`, or its text in lower case with dashes. Clicks outside any section get the section `page`.

| Page | Sections, in page order | Labels in the page body |
|---|---|---|
| `/` | `hero`, `credentials`, `approach`, `clients`, `build`, `why`, `verticals` (hidden for now), `cta` | `book-hero`, `see-how-it-works`, `book-approach`, `book-build`, `book-why`, `tab-finance`, `tab-consulting`, `tab-research`, `tab-manufacturing`, `tab-small-business`, `email-founders`, `book-cta`, `start-here` |
| `/team` | `hero`, `founders`, `engineers`, `cta` | `book-cta`, `start-here` |
| `/saas` | `hero`, `trust`, `why`, `how`, `security`, `book` | `book-hero`, `see-how-it-works`, `book-how`, `footnote-1`, `footnote-2`, `footnote-3`, `book-cta`, `email-founders` |
| `/no-ai-yet` | `article`, `cta` | `book-article` |
| `/support` | `hero`, `help` | `email-support-text`, `call-support-text`, `call-support-button`, `email-support-button`, `email-support-issues` |
| `/privacy` | `hero`, `policy` | `email-privacy` |
| `/terms` | `hero`, `terms` | `email-legal-text`, `email-founders-text`, `email-legal-button`, `email-founders-button` |
| `/book` | `form` | `form-continue`, `form-back`, `consent-terms`, `consent-privacy`, `ending-change-answer`, `ending-see-how`, `calendar-back`, `book-direct`, `book-direct-stuck`, `book-direct-slow`, `email-founders-slow` |

`/privacy` gets its names from `src/pages/privacy.js`, so the policy text needs no markup. The booking links on `/privacy` and `/terms` are pointed at `/book` in their scripts for the same reason.

Every page also has `header` and `footer`:

- **Header:** `book-header` (not `/book`), `menu-toggle` (phones, not `/saas` or `/book`), `theme-toggle` (`/`, `/team` and `/book`), `menu-how-we-help` and `menu-resources` (the older pages). Links use their text: `allember-home`, `log-in`, `how-it-works`, `what-we-build`, `why-ember`, `who-we-are`, `why-switch`, `security`, `team`, `initial-consult`, `build`, `fde-on-retainer`, `support`, `privacy-policy`, `terms-of-service`.
- **Footer:** `book-footer` (not `/book`, which has `email-founders`). Links use their text: the header names above, plus `finance`, `consulting`, `research`, `manufacturing`, `small-business`, `1-877-ember-99`, `privacy`, `terms`.
- **Outside any section:** `skip-to-content`.

Adding something:

- **Section:** give it an `id` or a `data-section`. Don't nest sections: the outer one would take all the time.
- **Button, or link in the page body:** give it a `data-track`.
- **Booking link:** give it `data-track="book-<place>"`, unique on the page.
- **Page:** start the tracker from its script in `src/pages/`.
- Keep existing names when wording changes, or the history splits in two.

## The booking form

Every booking link goes to `/book`: contact details, seven questions, then NeetoCal's calendar in the page. The questions are in `src/js/bookQuestions.js` and the behavior is in `src/pages/book.js`.

| Step | Key | Asks |
|---|---|---|
| 1 | `contact` | Name, phone, email, and two optional text-message consents |
| 2 | `goal` | What brings them to Ember |
| 3 | `problem` | The task or tool that costs the most (their own words) |
| 4 | `monthly_cost` | What it costs each month |
| 5 | `company_size` | Number of people |
| 6 | `role` | Who decides |
| 7 | `readiness` | How soon they could go ahead, and whether there is money |
| 8 | `commitment` | Whether they will be there |

"Just looking", "not ready to spend" and "not ready to pick a time" lead to a polite ending with a way back. Everyone else reaches the calendar.

**Where the answers go.** Contact details and answers go only to `POST /lead` (forwarded to Mello by `api/forward.js`, shown in its CRM), after every completed step. They never go to `/e`, this site's address bar or the console. If `/lead` fails, the page keeps retrying and the visitor carries on. Until the form is finished, answers are also kept in the tab's `sessionStorage`.

**Changing the questions:**

- Step keys and option values are stored with every lead and scored by Mello. Never rename or reuse one. Reword the text freely as long as the meaning stays the same.
- If the meaning changes, use a new key or value, and update the table above and the weights in Mello's `src/lead-fit.js` at the same time. An answer Mello doesn't know scores nothing.
- Adding, removing or moving a step changes the step-by-step view on Mello's `/marketing` page, which follows the events by itself. Check it there. Mello refuses events and actions it doesn't know, and tracking then stops for that page, so add new ones to Mello's `src/analytics.js` and deploy it first.
- If any word of the text-message consents changes, change `CONSENT_VERSION`. Every lead stores the version it was shown.

**The calendar.** It is NeetoCal's inline embed of `discovery-call`. The visitor's name and email are passed in the frame's address, because that is how NeetoCal fills in its form, so NeetoCal gets them when the last question opens (the calendar loads early to save a wait). `ev_ref` carries the lead's id so Mello can match the booking. A booking is recorded only on NeetoCal's own `booking_confirmed` message from that frame. If the calendar hasn't loaded after 12 seconds, a link to it appears.

## Sending events from page code

```js
const visits = import('../js/visits.js').catch(() => null)

visits.then(v => v?.track('form_step', { step: 'contact', index: 1, total: 6, action: 'view' }))
const pid = (await visits)?.currentPid() ?? null
```

- `track(type, props)` sends only the "page code" events in `PAGE_EVENTS`, and only the fields listed. Anything else is dropped, so an answer can't slip in. To add an event, add it to `PAGE_EVENTS` in `visits.js` and to this file.
- `timeStep(name)` says which step is on screen, for step time.
- `currentPid()` is the id of the current page view, or null. It changes when a page is restored with back/forward, so read it when you need it.
- All of them must stay optional: the page has to work when `visits` is null.

## Who is who

Mello decides this, not the browser.

- **Normal:** a random id in the cookie `ev`, which page scripts can't read. It lasts 395 days. The same browser is the same visitor. IP address and approximate location are stored.
- **Privacy mode:** used when the browser sends Global Privacy Control, when the visitor is in the EU, EEA, UK or Switzerland, or when the country is unknown. No cookie and no stored IP. Visits can be linked within a day, not across days.
- **Shared IP:** shown only as a hint that two visitors may be related. Offices share IPs.
- **No fingerprinting.**
- **Automated browsers:** the tracker sends `wd: true` for them, and Mello flags them.
- **Our own team:** browsers marked as below, and visits from our fixed IP addresses. Mello hides them from every number. The addresses are a setting on Mello's server (`ANALYTICS_TEAM_IPS`), never written here. Leads and bookings from them work as usual.
- **Kept for:** 13 months.

## Leaving yourself out

Open `https://www.allember.com/?ember_internal=1` once in each browser you use. The parameter disappears from the address bar and your visits are marked internal. `?ember_internal=0` undoes it. Mello renews that cookie on each visit, so it lasts.

## Testing

- `npm test` checks the names in the pages against this file.
- `npm run build && npm run test:collector` serves the built site at http://localhost:4180 and prints every event. Click around, switch tabs and go back.
- On the live site, open the browser's network panel and filter for `/e`. A 204 means the events were accepted.

## Not measured yet

- Bookings made on NeetoCal's own site, including through the "open it in a new tab" link on `/book`, and what happens inside the embedded calendar besides picking a time and booking it.
- Visitors who block scripts or block `/e`.
- Clicks in the moment before the tracker loads.
- Changing homepage tabs with the arrow keys.
