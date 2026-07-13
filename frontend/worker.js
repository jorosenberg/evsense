/**
 * Cloudflare Worker (static assets) for EVsense.
 * Serves the built SPA from ./dist and proxies /api/ocm so the OpenChargeMap
 * key stays server-side (env.OCM_API_KEY). Replaces the Firebase ocmProxy.
 *
 * Using an explicit worker entry (main = worker.js) makes `wrangler deploy`
 * skip the Vite-plugin framework path, which requires Vite 6 (vite-ssg pins 5).
 */
const CORS = { 'Access-Control-Allow-Origin': '*' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/ocm') {
      const q = url.searchParams;
      const lat = q.get('lat') ?? q.get('latitude');
      const lng = q.get('lng') ?? q.get('longitude');
      if (!lat || !lng) return json({ error: 'lat and lng required' }, 400);

      const u = new URL('https://api.openchargemap.io/v3/poi/');
      u.searchParams.set('output', 'json');
      u.searchParams.set('latitude', lat);
      u.searchParams.set('longitude', lng);
      u.searchParams.set('distance', q.get('distance') ?? '25');
      u.searchParams.set('distanceunit', 'Miles');
      u.searchParams.set('maxresults', q.get('maxresults') ?? '8');
      u.searchParams.set('levelid', '3');
      u.searchParams.set('compact', 'true');
      u.searchParams.set('verbose', 'false');
      if (q.get('countrycode')) u.searchParams.set('countrycode', q.get('countrycode'));
      u.searchParams.set('key', env.OCM_API_KEY || '');

      try {
        const up = await fetch(u.toString(), { cf: { cacheTtl: 3600, cacheEverything: true } });
        if (!up.ok) throw new Error('OCM ' + up.status);
        return new Response(await up.text(), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600', ...CORS },
        });
      } catch (e) {
        return json({ error: 'upstream_failed', detail: e.message }, 502);
      }
    }

    // Everything else: static assets (SPA fallback via not_found_handling).
    return env.ASSETS.fetch(request);
  },
};

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
