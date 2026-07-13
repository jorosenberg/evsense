/**
 * Cloudflare Pages Function — /api/ocm
 * 1:1 port of the Firebase `ocmProxy` function: proxies Open Charge Map so the
 * OCM API key never ships in the browser bundle.
 *
 * Secret: set OCM_API_KEY in the Pages project (Settings → Variables & Secrets).
 *
 * Accepts: lat/lng (or latitude/longitude), distance (mi), maxresults,
 * countrycode. DCFC-only (levelid=3), JSON, compact — same as the original.
 */
export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams
  const lat = q.get('lat') ?? q.get('latitude')
  const lng = q.get('lng') ?? q.get('longitude')

  if (!lat || !lng) {
    return json({ error: 'lat and lng required' }, 400)
  }

  const url = new URL('https://api.openchargemap.io/v3/poi/')
  url.searchParams.set('output', 'json')
  url.searchParams.set('latitude', lat)
  url.searchParams.set('longitude', lng)
  url.searchParams.set('distance', q.get('distance') ?? '25')
  url.searchParams.set('distanceunit', 'Miles')
  url.searchParams.set('maxresults', q.get('maxresults') ?? '8')
  url.searchParams.set('levelid', '3') // DCFC only
  url.searchParams.set('compact', 'true')
  url.searchParams.set('verbose', 'false')
  if (q.get('countrycode')) url.searchParams.set('countrycode', q.get('countrycode'))
  url.searchParams.set('key', env.OCM_API_KEY)

  try {
    const upstream = await fetch(url.toString(), {
      // Edge cache — chargers don't change minute-to-minute (mirrors old Cache-Control)
      cf: { cacheTtl: 3600, cacheEverything: true },
    })
    if (!upstream.ok) throw new Error(`OCM ${upstream.status}`)
    const data = await upstream.json()

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        'Access-Control-Allow-Origin': '*',
      },
    })
  } catch (err) {
    return json({ error: 'upstream_failed', detail: err.message }, 502)
  }
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
