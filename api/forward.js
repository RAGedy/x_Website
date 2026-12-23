// Passes a visitor's request on to Mello, with the location Vercel worked out.
// A plain rewrite in vercel.json would be simpler, but Vercel leaves the country
// headers out of those, and without a country every visitor is put in privacy mode.

const MELLO = 'https://35.232.234.222.sslip.io'
const PATHS = { collect: '/collect' }  // the only places a request can go: ?to=<key>

const PASS_ON = [
  'content-type', 'cookie', 'user-agent', 'x-real-ip', 'x-vercel-forwarded-for',
  'x-vercel-ip-country', 'x-vercel-ip-country-region', 'x-vercel-ip-city',
]
const PASS_BACK = ['content-type', 'retry-after']

export async function POST(request) {
  const path = PATHS[new URL(request.url).searchParams.get('to')]
  if (!path) return new Response(null, { status: 404 })

  const pick = (from, names) => names.flatMap(n => from.has(n) ? [[n, from.get(n)]] : [])
  try {
    const res = await fetch(MELLO + path, {
      method: 'POST',
      headers: pick(request.headers, PASS_ON),
      body: await request.arrayBuffer(),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    })
    const headers = new Headers([...pick(res.headers, PASS_BACK), ['cache-control', 'no-store']])
    for (const cookie of res.headers.getSetCookie()) headers.append('set-cookie', cookie)
    return new Response(res.body, { status: res.status, headers })
  } catch {
    return new Response(null, { status: 502 })
  }
}
