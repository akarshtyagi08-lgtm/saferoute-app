async function fetchT(url, opts = {}, ms = 4500) {
  const c = new AbortController(), id = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...opts, signal: c.signal }); } finally { clearTimeout(id); }
}

function distKm(lat1, lon1, lat2, lon2) {
  const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function queryOverpass(lat, lon, filters, radiusM = 3000) {
  const body = `[out:json][timeout:5];(${filters.map(f => `nwr${f}(around:${radiusM},${lat.toFixed(5)},${lon.toFixed(5)});`).join('')});out center;`;
  const r = await fetchT('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(body) }, 5000);
  if (!r.ok) return [];
  return ((await r.json()).elements || []).map(e => {
    const elLat = e.lat ?? e.center?.lat, elLon = e.lon ?? e.center?.lon;
    const name = e.tags?.name || e.tags?.['name:en'];
    return (elLat && elLon && name) ? { name, lat: elLat, lon: elLon, tags: e.tags, d: distKm(lat, lon, elLat, elLon) } : null;
  }).filter(Boolean).sort((a, b) => a.d - b.d);
}

export async function findNearestSafeHaven(lat, lon) {
  try {
    const els = await queryOverpass(lat, lon, [
      '["amenity"="police"]',
      '["amenity"~"hospital|clinic"]',
      '["healthcare"~"hospital|clinic"]'
    ], 3500);
    if (els.length) return { label: els[0].name, coords: [els[0].lon, els[0].lat], d: els[0].d };
  } catch (_) {}
  return null;
}

export async function searchPlaces(q, bounds = null) {
  if ((q = q.trim()).length < 2) return [];
  const out = [], c = bounds ? bounds.getCenter() : { lat: 28.5892, lng: 77.3625 };
  try {
    const r = await fetchT(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}&limit=15`);
    if (r.ok) for (const f of ((await r.json()).features || [])) {
      const p = f.properties || {}, g = f.geometry?.coordinates;
      if (g) {
        const d = distKm(c.lat, c.lng, g[1], g[0]);
        out.push({ label: [...new Set([p.name, p.street, p.district || p.city].filter(Boolean))].join(', '), coords: [g[0], g[1]], d });
      }
    }
  } catch (_) {}
  if (out.filter(x => x.d <= 20).length < 2) try {
    const dLon = 0.12, dLat = 0.12;
    const vb = `${(c.lng - dLon).toFixed(4)},${(c.lat + dLat).toFixed(4)},${(c.lng + dLon).toFixed(4)},${(c.lat - dLat).toFixed(4)}`;
    const r = await fetchT(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&viewbox=${vb}&bounded=1&limit=8`);
    if (r.ok) for (const i of await r.json()) {
      const lat = parseFloat(i.lat), lon = parseFloat(i.lon);
      out.push({ label: i.display_name.split(',').slice(0, 3).join(', '), coords: [lon, lat], d: distKm(c.lat, c.lng, lat, lon) });
    }
  } catch (_) {}
  const seen = new Set();
  return out
    .filter(x => x.label && x.d <= 35 && !seen.has(x.label.toLowerCase()) && seen.add(x.label.toLowerCase()))
    .sort((a, b) => a.d - b.d)
    .slice(0, 5)
    .map(({ label, coords }) => ({ label, coords }));
}

export async function fetchNearbyRecommendations(lat, lon) {
  try {
    const els = await queryOverpass(lat, lon, [
      '["railway"="station"]',
      '["station"="subway"]',
      '["amenity"~"hospital|clinic"]',
      '["healthcare"~"hospital|clinic"]',
      '["shop"~"supermarket|mall"]["name"]',
      '["leisure"="park"]["name"]',
      '["amenity"="police"]'
    ], 3000);
    const picks = [], seen = new Set();
    const pick = fn => {
      const m = els.find(e => !seen.has(e.name.toLowerCase()) && fn(e));
      if (m) { seen.add(m.name.toLowerCase()); picks.push({ name: m.name, lat: m.lat, lon: m.lon }); }
    };
    pick(e => e.tags.railway === 'station' || e.tags.station === 'subway');
    pick(e => /hospital|clinic/.test(e.tags.amenity || e.tags.healthcare || ''));
    pick(e => Boolean(e.tags.shop));
    pick(e => e.tags.leisure === 'park');
    pick(e => e.tags.amenity === 'police');
    if (picks.length) return picks.slice(0, 5);
  } catch (_) {}
  return [];
}

export async function reverseGeocode(lat, lon) {
  try {
    const r = await fetchT(`https://photon.komoot.io/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`, {}, 2000);
    if (r.ok) { const p = (await r.json()).features?.[0]?.properties; if (p) { const l = [...new Set([p.name, p.street, p.district || p.city].filter(Boolean))].slice(0, 2).join(', '); if (l) return l; } }
  } catch (_) {}
  return `Pinned (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
}

export async function fetchSafeRoutes(body) {
  const r = await fetch('/api/navigate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Routing failed'); return d;
}

export async function submitHazardPin(body) {
  const r = await fetch('/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Report failed'); return d;
}
