import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GET, POST } from '../api/forward.js'

const send = (to, headers = {}) => POST(new Request(`https://www.allember.com/api/forward?to=${to}`, { method: 'POST', body: '{"v":1}', headers }))

test('passes on the body, cookies and location, and passes back status and cookies', async t => {
  let sent
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    sent = { url, headers: new Headers(init.headers), body: Buffer.from(init.body).toString() }
    return new Response(null, { status: 204, headers: [['set-cookie', 'ev=1; Path=/'], ['set-cookie', 'b=2'], ['server', 'x']] })
  })
  const res = await send('collect', { cookie: 'ev=1', 'x-vercel-ip-country': 'US', 'x-real-ip': '1.2.3.4', authorization: 'no' })
  assert.equal(sent.url, 'https://35.232.234.222.sslip.io/collect')
  assert.equal(sent.body, '{"v":1}')
  assert.equal(sent.headers.get('x-vercel-ip-country'), 'US')
  assert.equal(sent.headers.get('x-real-ip'), '1.2.3.4')
  assert.equal(sent.headers.get('cookie'), 'ev=1')
  assert.equal(sent.headers.get('authorization'), null)
  assert.equal(res.status, 204)
  assert.deepEqual(res.headers.getSetCookie(), ['ev=1; Path=/', 'b=2'])
  assert.equal(res.headers.get('server'), null)
})

test('nothing in vercel.json rewrites straight to Mello, which would lose the country', () => {
  const { rewrites } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)))
  for (const [source, to] of [['/e', 'collect'], ['/lead', 'lead'], ['/lead/health', 'lead-health']]) {
    assert.equal(rewrites.find(r => r.source === source)?.destination, `/api/forward?to=${to}`)
  }
})

test('health check is a GET without a body', async t => {
  let sent
  t.mock.method(globalThis, 'fetch', async (url, init) => { sent = { url, ...init }; return new Response(null, { status: 204 }) })
  const res = await GET(new Request('https://www.allember.com/api/forward?to=lead-health'))
  assert.equal(res.status, 204)
  assert.equal(sent.url, 'https://35.232.234.222.sslip.io/lead/health')
  assert.equal(sent.method, 'GET')
  assert.equal(sent.body, undefined)
})

test('goes nowhere else, and answers 502 when Mello is down', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('down') })
  assert.equal((await send('https://example.com')).status, 404)
  assert.equal((await send('collect')).status, 502)
})
