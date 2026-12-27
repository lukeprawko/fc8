// Generator mapy: Natural Earth + Terrain Tiles -> wlasny podzial na prowincje.
// Uzycie: node tools/build-map.mjs <katalog z danymi zrodlowymi>   (patrz docs/ARCHITEKTURA.md)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PNG } from 'pngjs';
import { project, latAt, lonAt, heightFor } from './projection.mjs';
import { CUTS } from './historic-cuts.mjs';
import { EXTRA } from './extra-cities.mjs';

const SRC = process.argv[2];
if (!SRC) { console.error('Podaj katalog z danymi Natural Earth'); process.exit(1); }
const OUT = new URL('../public/maps/', import.meta.url).pathname;
const W = 16384, H = heightFor(W), N = W * H;
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const read = (f) => JSON.parse(fs.readFileSync(path.join(SRC, f + '.geojson'), 'utf8')).features;

// ---------- metryka ----------
const EARTH = 40075;
const kmX = new Float64Array(H), kmY = new Float64Array(H), pxArea = new Float64Array(H), LAT = new Float64Array(H);
for (let y = 0; y < H; y++) {
  LAT[y] = latAt(y + 0.5, W);
  kmX[y] = (EARTH / W) * Math.cos(LAT[y] * Math.PI / 180);
  kmY[y] = Math.abs(latAt(y, W) - latAt(y + 1, W)) * 111.2;
  pxArea[y] = kmX[y] * kmY[y];
}

// ---------- rasteryzacja ----------
function scan(rings, cb) {
  let minY = Infinity, maxY = -Infinity; const E = [];
  for (const r of rings) for (let i = 0, n = r.length; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n];
    if (a[1] === b[1]) continue;
    E.push(a[1] < b[1] ? [a[0], a[1], b[0], b[1]] : [b[0], b[1], a[0], a[1]]);
    minY = Math.min(minY, a[1], b[1]); maxY = Math.max(maxY, a[1], b[1]);
  }
  const y0 = Math.max(0, Math.ceil(minY - 0.5)), y1 = Math.min(H - 1, Math.floor(maxY - 0.5));
  if (y1 < y0) return;
  const rows = Array.from({ length: y1 - y0 + 1 }, () => []);
  for (const [ax, ay, bx, by] of E) {
    const s = Math.max(y0, Math.ceil(ay - 0.5)), e = Math.min(y1, Math.ceil(by - 0.5) - 1), k = (bx - ax) / (by - ay);
    for (let y = s; y <= e; y++) rows[y - y0].push(ax + (y + 0.5 - ay) * k);
  }
  rows.forEach((xs, i) => {
    xs.sort((p, q) => p - q); const y = i + y0;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const s = Math.max(0, Math.ceil(xs[k] - 0.5)), e = Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
      if (e >= s) cb(y, s, e);
    }
  });
}
const polysOf = (g) => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
// Pierscien po tej samej stronie ciecia co jego wiekszosc (unika smug przez caly swiat).
const projRing = (r) => {
  let east = 0; for (const p of r) if (p[0] < -169.5) east++;
  const wrap = east > r.length / 2;
  return r.map(([lo, la]) => {
    if (wrap && lo < 0) lo += 360;
    const l = lo + 169.5; return [(wrap ? l : Math.max(0, l)) / 360 * W, project(0, la, W)[1]];
  });
};
const scanGeom = (g, cb) => { for (const p of polysOf(g)) scan(p.map(projRing), cb); };

// ---------- panstwa ----------
const adm0 = new Map();
for (const f of read('ne_10m_admin_0_countries')) {
  const p = f.properties;
  adm0.set(p.ADM0_A3, { id: p.ADM0_A3, name: p.NAME_PL || p.NAME, pop: Math.max(0, p.POP_EST), gdp: Math.max(0, p.GDP_MD), cont: p.CONTINENT, sub: p.SUBREGION, iso: p.ISO_A2_EH, sov: p.SOV_A3 });
}
const REMAP = { SOL: 'SOM', KAS: 'IND', KAB: 'KAZ', WSB: 'CYP', ESB: 'CYP', USG: 'CUB', HKG: 'CHN', MAC: 'CHN', GGY: 'GBR', JEY: 'GBR', ALD: 'FIN', CYN: 'CYP' };
const DROP = new Set(['ATA', 'UMI', 'ATC', 'CSI', 'CLP', 'PGA', 'HMD', 'IOA', 'BJN', 'SER', 'SCR', 'SPI', 'BRT', 'IOT', 'ATF', 'SPM', 'BLM', 'MAF', 'SXM', 'PCN', 'NFK', 'WLF', 'AIA', 'MSR', 'GIB']);

// ---------- 1. etykiety administracyjne ----------
let lab = new Uint16Array(N);
const units = [null]; // {c, cut, name, a1}
for (const f of read('ne_10m_admin_1_states_provinces_lakes')) {
  const p = f.properties; let c = p.adm0_a3;
  if (DROP.has(c)) continue;
  c = REMAP[c] || c;
  if (c === 'RUS' && (p.name === 'Crimea' || p.name === 'Sevastopol')) c = 'UKR';
  if (!adm0.has(c)) { console.log('brak kraju', c, p.name); continue; }
  const id = units.push({ c, cut: 0, name: p.name_pl || p.name || '', a1: p.name || '' }) - 1;
  scanGeom(f.geometry, (y, s, e) => lab.fill(id, y * W + s, y * W + e + 1));
}
log('jednostki', units.length - 1);

// Male panstwa musza byc klikalne: minimum niewielki krazek.
const cnt = new Map(); for (let i = 0; i < N; i++) if (lab[i]) { const c = units[lab[i]].c; cnt.set(c, (cnt.get(c) || 0) + 1); }
const cities = read('ne_10m_populated_places').map((f) => { const p = f.properties; let c = p.ADM0_A3; c = REMAP[c] || c; if (/^(Simferopol|Sevastopol|Yalta|Kerch|Feodosiya|Yevpatoriya|Dzhankoy)/.test(p.NAMEASCII)) c = 'UKR'; return { n: p.NAME_PL || p.NAME, c, lon: p.LONGITUDE, lat: p.LATITUDE, pop: Math.max(500, p.POP_MAX), cap: p.ADM0CAP === 1 }; });
for (const e of EXTRA) if (!cities.some((c) => Math.hypot(c.lon - e.lon, c.lat - e.lat) < 0.09)) cities.push(e);
for (const [id, c] of adm0) {
  if (DROP.has(id) || REMAP[id]) continue;
  if ((cnt.get(id) || 0) >= 45) continue;
  const city = cities.filter((k) => k.c === id).sort((a, b) => b.cap - a.cap || b.pop - a.pop)[0];
  if (!city) continue;
  let u = units.findIndex((x) => x && x.c === id); if (u < 0) u = units.push({ c: id, cut: 0, name: c.name, a1: '' }) - 1;
  const [cx, cy] = project(city.lon, city.lat, W);
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (dx * dx + dy * dy <= 24) { const x = Math.round(cx + dx), y = Math.round(cy + dy); if (x >= 0 && x < W && y >= 0 && y < H) lab[y * W + x] = u; }
}

// Udrazniamy ciesniny wezsze niz piksel.
const carve = (pts, r) => { for (let i = 0; i + 1 < pts.length; i++) { const a = project(...pts[i], W), b = project(...pts[i + 1], W), n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * 2); for (let k = 0; k <= n; k++) { const x = Math.round(a[0] + (b[0] - a[0]) * k / n), y = Math.round(a[1] + (b[1] - a[1]) * k / n); for (let dy = 0; dy <= r; dy++) for (let dx = 0; dx <= r; dx++) lab[(y + dy) * W + x + dx] = 0; } } };
carve([[29.15, 41.25], [29.05, 41.08], [28.98, 40.98]], 1);
carve([[26.7, 40.42], [26.38, 40.18], [26.15, 40.02]], 1);
carve([[12.75, 56.0], [12.65, 55.85], [12.75, 55.6]], 1);
carve([[10.9, 55.85], [11.0, 55.4], [10.95, 54.9]], 1);
carve([[36.6, 45.4], [36.5, 45.1]], 1);

// Ciecia historyczne.
CUTS.forEach((cut, k) => {
  const bit = 1 << k, map = new Map();
  scan([cut.ring.map(([a, b]) => project(a, b, W))], (y, s, e) => {
    for (let i = y * W + s; i <= y * W + e; i++) {
      const u = lab[i]; if (!u || !cut.in.includes(units[u].c) || (units[u].cut & bit)) continue;
      let n = map.get(u); if (!n) { n = units.push({ ...units[u], cut: units[u].cut | bit }) - 1; map.set(u, n); }
      lab[i] = n;
    }
  });
});
log('ciecia', units.length - 1);

// ---------- 2. statystyki regionow + scalanie ----------
function stats(L, n) {
  const S = Array.from({ length: n }, () => ({ px: 0, km: 0, sx: 0, sy: 0 })), adj = new Map();
  for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) {
    const a = L[i]; const s = S[a]; s.px++; s.km += pxArea[y]; s.sx += x; s.sy += y;
    const r = L[x + 1 < W ? i + 1 : y * W]; if (r !== a) { const k = a < r ? a * 65536 + r : r * 65536 + a; adj.set(k, (adj.get(k) || 0) + 1); }
    if (y + 1 < H) { const d = L[i + W]; if (d !== a) { const k = a < d ? a * 65536 + d : d * 65536 + a; adj.set(k, (adj.get(k) || 0) + 1); } }
  }
  return { S, adj };
}
let { S, adj } = stats(lab, units.length);
const cArea = new Map(); units.forEach((u, i) => u && cArea.set(u.c, (cArea.get(u.c) || 0) + S[i].km));
const EUR = new Set(['Europe']);
const DENS = 1.42;
const target = (c, lon, lat) => DENS * target0(c, lon, lat);
function target0(c, lon, lat) {
  const C = adm0.get(c), d = Math.max(1, C.pop / (cArea.get(c) || 1));
  if (c === 'RUS') return lon > 0 && lon < 48 && lat < 61 ? 19000 : lon > 0 && lon < 62 && lat < 62 ? 34000 : lat < 57 ? 70000 : 190000;
  if (c === 'CAN') return lat < 51 ? 55000 : lat < 60 ? 130000 : 260000;
  if (c === 'USA') return lat > 50 ? 130000 : lon > -95 ? 21000 : 36000;
  if (c === 'AUS') return lon > 140 && lat < -24 ? 55000 : 150000;
  if (c === 'CHN') return lon < 100 ? 85000 : lon < 107 ? 40000 : 19000;
  if (c === 'BRA') return lat > -14 && lon < -48 ? 120000 : 34000;
  if (c === 'GRL') return 420000;
  if (c === 'IND') return 17000;
  if (c === 'DZA' || c === 'LBY' || c === 'EGY') return lat < (c === 'EGY' ? 29 : 31) ? 110000 : 16000;
  if (EUR.has(C.cont)) return Math.min(16000, Math.max(5200, 6200 * Math.pow(110 / d, 0.45)));
  if (C.cont === 'Asia') return Math.min(60000, Math.max(8000, 12500 * Math.pow(110 / d, 0.45)));
  return Math.min(75000, Math.max(9000, 17000 * Math.pow(90 / d, 0.45)));
}
const parent = units.map((_, i) => i); const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
const nb = units.map(() => new Map());
for (const [k, v] of adj) { const a = Math.floor(k / 65536), b = k % 65536; if (a && b) { nb[a].set(b, v); nb[b].set(a, v); } }
const R = units.map((u, i) => u && ({ ...u, km: S[i].km, px: S[i].px, sx: S[i].sx, sy: S[i].sy, names: [[S[i].km, u.a1]] }));
const geo = (r) => [lonAt(r.sx / r.px, W), latAt(r.sy / r.px, W)];
const alive = new Set(); R.forEach((r, i) => r && r.px && alive.add(i));
const same = (a, b) => R[a].c === R[b].c && R[a].cut === R[b].cut;
function merge(a, b) { // a -> b
  parent[a] = b; alive.delete(a); const A = R[a], B = R[b];
  B.km += A.km; B.px += A.px; B.sx += A.sx; B.sy += A.sy; B.names.push(...A.names);
  for (const [n, v] of nb[a]) { nb[n].delete(a); if (n !== b) { nb[b].set(n, (nb[b].get(n) || 0) + v); nb[n].set(b, nb[b].get(n)); } } nb[a].clear();
}
const blocked = new Set();
for (;;) {
  let best = -1, bs = 0.5;
  for (const i of alive) { if (blocked.has(i)) continue; const r = R[i], [lo, la] = geo(r), q = r.km / target(r.c, lo, la); if (q < bs) { bs = q; best = i; } }
  if (best < 0) break;
  const r = R[best]; let to = -1, sc = Infinity;
  for (const [n, v] of nb[best]) if (same(best, n)) { const s = R[n].km / Math.sqrt(v); if (s < sc) { sc = s; to = n; } }
  if (to < 0) { // wyspa: najblizszy region tego samego kraju
    for (const n of alive) if (n !== best && same(best, n)) { const y = Math.min(H - 1, Math.round(r.sy / r.px)); const d = Math.hypot((R[n].sx / R[n].px - r.sx / r.px) * kmX[y], (R[n].sy / R[n].px - r.sy / r.px) * kmY[y]); if (d < sc) { sc = d; to = n; } }
    if (sc > (r.km < 300 ? 700 : 160) || (r.km > 2500 && sc > 60)) to = -1;
  }
  if (to < 0) { // skrawek po cieciu: dolacz do sasiada z tego kraju
    if (r.cut && r.km < 500) for (const [n, v] of nb[best]) if (R[n].c === r.c && -v < sc) { sc = -v; to = n; }
  }
  if (to < 0) { blocked.add(best); continue; }
  merge(best, to); blocked.delete(to);
}
log('po scaleniu', alive.size);

// Przypisanie pikseli do najblizszego ziarna; kandydaci wybierani raz na kafel.
function assign(px, seeds, ids, amp, dst) {
  const TL = 48, cache = new Map(); const d2 = (x, y, s) => { const ky = Math.min(H - 1, Math.max(0, Math.round((y + s.y) / 2))); const a = (x - s.x) * kmX[ky], b = (y - s.y) * kmY[ky]; return a * a + b * b; };
  for (const k of px) {
    const x0 = k % W, y0 = (k / W) | 0, key = ((y0 / TL) | 0) * 4096 + ((x0 / TL) | 0); let cand = cache.get(key);
    if (!cand) { const cx = (((x0 / TL) | 0) + 0.5) * TL, cy = (((y0 / TL) | 0) + 0.5) * TL, ds = seeds.map((s) => Math.sqrt(d2(cx, cy, s))), m = Math.min(...ds), pad = (TL * 1.5 + 60) * 2.6 * 1.7; cand = []; ds.forEach((d, j) => { if (d < m + pad) cand.push(j); }); cache.set(key, cand); }
    if (cand.length === 1) { dst[k] = ids[cand[0]]; continue; }
    const x = x0 + noise(x0, y0, 1) * amp, y = y0 + noise(x0, y0, 2) * amp; let m = Infinity, b = 0; for (const j of cand) { const d = d2(x, y, seeds[j]); if (d < m) { m = d; b = j; } } dst[k] = ids[b];
  }
}

// ---------- 3. podzial duzych ----------
const noise = (() => { // plynny szum do organicznych granic
  const h = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const v = (x, y, s) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b); return (h(X, Y, s) * (1 - u) + h(X + 1, Y, s) * u) * (1 - w) + (h(X, Y + 1, s) * (1 - u) + h(X + 1, Y + 1, s) * u) * w - 0.5; };
  return (x, y, s) => v(x / 34, y / 34, s) * 26 + v(x / 11, y / 11, s + 7) * 9 + v(x / 4, y / 4, s + 13) * 3;
})();
const root = new Uint16Array(units.length); units.forEach((_, i) => { root[i] = i ? find(i) : 0; });
for (let i = 0; i < N; i++) lab[i] = root[lab[i]];
const pixels = new Map(); for (const i of alive) pixels.set(i, []);
const need = new Map();
for (const i of alive) { const r = R[i], [lo, la] = geo(r), n = Math.round(r.km / target(r.c, lo, la)); if (n >= 2) need.set(i, n); else pixels.delete(i); }
for (let i = 0; i < N; i++) if (lab[i] && need.has(lab[i])) pixels.get(lab[i]).push(i);
const cityPx = cities.map((c) => { const [x, y] = project(c.lon, c.lat, W); return { ...c, x: Math.round(x), y: Math.round(y) }; });
const cityIn = new Map(); for (const c of cityPx) { if (c.y < 0 || c.y >= H) continue; const l = lab[c.y * W + c.x]; if (l) (cityIn.get(l) || cityIn.set(l, []).get(l)).push(c); }
let next = units.length; const out = new Uint16Array(N); const P = [null]; // koncowe prowincje
const remap = new Uint16Array(65536);
for (const i of alive) if (!need.has(i)) { remap[i] = P.push({ c: R[i].c, cut: R[i].cut, names: R[i].names }) - 1; }
for (let i = 0; i < N; i++) if (lab[i]) out[i] = remap[lab[i]];
for (const [id, n] of need) {
  const px = pixels.get(id), r = R[id]; const step = Math.max(1, Math.floor(px.length / 6000)); const smp = []; for (let k = 0; k < px.length; k += step) smp.push(px[k]);
  const d2 = (x, y, s) => { const ky = Math.min(H - 1, Math.max(0, Math.round((y + s.y) / 2))); const a = (x - s.x) * kmX[ky], b = (y - s.y) * kmY[ky]; return a * a + b * b; };
  const spacing = Math.sqrt(r.km / n) * 0.62; const seeds = [];
  for (const c of (cityIn.get(id) || []).sort((a, b) => b.pop - a.pop)) { if (seeds.length >= Math.ceil(n * 0.75)) break; if (seeds.every((s) => Math.sqrt(d2(c.x, c.y, s)) > spacing)) seeds.push({ x: c.x, y: c.y, fix: true }); }
  if (!seeds.length) { const k = smp[smp.length >> 1]; seeds.push({ x: k % W, y: (k / W) | 0 }); }
  while (seeds.length < n) { let bp = 0, bd = -1; for (const k of smp) { const x = k % W, y = (k / W) | 0; let m = Infinity; for (const s of seeds) m = Math.min(m, d2(x, y, s)); if (m > bd) { bd = m; bp = k; } } seeds.push({ x: bp % W, y: (bp / W) | 0 }); }
  for (let it = 0; it < 6; it++) { const a = seeds.map(() => [0, 0, 0]); for (const k of smp) { const x = k % W, y = (k / W) | 0; let m = Infinity, b = 0; seeds.forEach((s, j) => { const d = d2(x, y, s); if (d < m) { m = d; b = j; } }); a[b][0] += x; a[b][1] += y; a[b][2]++; } seeds.forEach((s, j) => { if (!a[j][2]) return; const f = s.fix ? 0.25 : 1; s.x += (a[j][0] / a[j][2] - s.x) * f; s.y += (a[j][1] / a[j][2] - s.y) * f; }); }
  const ids = seeds.map(() => P.push({ c: r.c, cut: r.cut, names: r.names }) - 1);
  const amp = Math.min(1, Math.sqrt(r.px / n) / 90);
  assign(px, seeds, ids, amp, out);
}
pixels.clear(); lab = out; const LAND = P.length;
log('po podziale', LAND - 1);

// ---------- 4. skladowe spojne: wysepki, jeziora, odlamki ----------
const comp = new Int32Array(N).fill(-1); let C = []; const stack = new Int32Array(N);
function components(filter) {
  comp.fill(-1); C = [];
  for (let s = 0; s < N; s++) {
    if (comp[s] >= 0) continue; const l = lab[s]; if (!filter(l)) continue;
    const id = C.length, c = { l, px: 0, s }; let sp = 0; stack[sp++] = s; comp[s] = id;
    while (sp) { const i = stack[--sp]; c.px++; const x = i % W; const a = x ? i - 1 : i + W - 1, b = x + 1 < W ? i + 1 : i - W + 1; if (comp[a] < 0 && lab[a] === l) { comp[a] = id; stack[sp++] = a; } if (comp[b] < 0 && lab[b] === l) { comp[b] = id; stack[sp++] = b; } if (i >= W && comp[i - W] < 0 && lab[i - W] === l) { comp[i - W] = id; stack[sp++] = i - W; } if (i + W < N && comp[i + W] < 0 && lab[i + W] === l) { comp[i + W] = id; stack[sp++] = i + W; } }
    C.push(c);
  }
}
function cleanup(groupOf, minIsland) {
  components((l) => l > 0 && l !== LAKE);
  const big = new Map(); C.forEach((c) => { if (!big.has(c.l) || C[big.get(c.l)].px < c.px) big.set(c.l, C.indexOf(c)); });
  const nbr = C.map(() => null); C.forEach((c, i) => { if (big.get(c.l) !== i) nbr[i] = new Map(); });
  for (let i = 0; i < N; i++) { const c = comp[i]; if (c < 0 || !nbr[c]) continue; for (const j of [i % W ? i - 1 : i, i % W < W - 1 ? i + 1 : i, i - W, i + W]) if (j >= 0 && j < N && comp[j] !== c) { const l = lab[j]; nbr[c].set(l, (nbr[c].get(l) || 0) + 1); } }
  const to = C.map((c, i) => { if (!nbr[i]) return c.l; let b = -1, v = 0, water = 0; for (const [l, n] of nbr[i]) { if (!l || l === LAKE) { water += n; continue; } if (groupOf(l) === groupOf(c.l) && n > v) { v = n; b = l; } } if (b > 0) return b; if (c.px < minIsland && water) return 0; return c.l; });
  let ch = 0; for (let i = 0; i < N; i++) { const c = comp[i]; if (c >= 0 && to[c] !== lab[i]) { lab[i] = to[c]; ch++; } } return ch;
}
const LAKE = 65000;
const grp = (l) => P[l] && P[l].c + ':' + P[l].cut;
log('odlamki', cleanup(grp, 7), cleanup(grp, 7));

// morze / jeziora
components((l) => l === 0);
const mainSea = C.reduce((a, c, i) => (c.px > C[a].px ? i : a), 0);
const marine = read('ne_10m_geography_marine_polys').map((f) => ({ g: f.geometry, n: f.properties.name_pl || f.properties.name, t: f.properties.featurecla })).filter((m) => m.n && m.t !== 'river');
const sea = new Uint16Array(N); // indeks akwenu
const mPx = marine.map((m, i) => { let a = 0; scanGeom(m.g, (y, s, e) => { a += e - s + 1; }); return [a, i]; }).sort((a, b) => b[0] - a[0]);
for (const [a, i] of mPx) if (a > 900) scanGeom(marine[i].g, (y, s, e) => sea.fill(i + 1, y * W + s, y * W + e + 1));
const isSea = C.map((c, i) => i === mainSea || c.px > 40000 || /Marmara|Czarne|Azowskie|Kaspijskie|Bałtyckie/.test(marine[sea[c.s] - 1]?.n || ''));
for (let i = 0; i < N; i++) if (lab[i] === 0 && !isSea[comp[i]]) lab[i] = LAKE;
log('jeziora', isSea.filter((x) => !x).length, 'morza', C.filter((c, i) => isSea[i]).map((c) => c.px + ':' + (marine[sea[c.s] - 1]?.n || '?')).join(' '));

// ---------- 5. strefy morskie ----------
{ // piksele bez nazwy przejmuja akwen sasiada
  for (let y = 0; y < H; y++) for (let x = 1, i = y * W + 1; x < W; x++, i++) if (!sea[i]) sea[i] = sea[i - 1] || (y ? sea[i - W] : 0);
  for (let y = H - 1; y >= 0; y--) for (let x = W - 2, i = y * W + x; x >= 0; x--, i--) if (!sea[i]) sea[i] = sea[i + 1] || (y < H - 1 ? sea[i + W] : 0);
}
const seaPx = marine.map(() => []); seaPx.unshift([]);
for (let i = 0; i < N; i++) if (lab[i] === 0) seaPx[sea[i]].push(i);
const Z = []; // strefy
seaPx.forEach((px, m) => {
  if (!px.length) return; let km = 0; for (const k of px) km += pxArea[(k / W) | 0];
  const name = m ? marine[m - 1].n : ''; const ocean = !m || marine[m - 1].t === 'ocean';
  const tgt = ocean ? 2300000 : /Śródziemne|Bałtyckie|Czarne|Egejskie|Jońskie/.test(name) ? 190000 : 520000;
  const n = Math.max(1, Math.round(km / tgt)); const step = Math.max(1, Math.floor(px.length / 5000)), smp = []; for (let k = 0; k < px.length; k += step) smp.push(px[k]);
  const d2 = (x, y, s) => { const ky = Math.min(H - 1, Math.max(0, Math.round((y + s.y) / 2))); const a = (x - s.x) * kmX[ky], b = (y - s.y) * kmY[ky]; return a * a + b * b; };
  const seeds = [{ x: smp[0] % W, y: (smp[0] / W) | 0 }];
  while (seeds.length < n) { let bp = 0, bd = -1; for (const k of smp) { const x = k % W, y = (k / W) | 0; let q = Infinity; for (const s of seeds) q = Math.min(q, d2(x, y, s)); if (q > bd) { bd = q; bp = k; } } seeds.push({ x: bp % W, y: (bp / W) | 0 }); }
  for (let it = 0; it < 8; it++) { const a = seeds.map(() => [0, 0, 0]); for (const k of smp) { const x = k % W, y = (k / W) | 0; let q = Infinity, b = 0; seeds.forEach((s, j) => { const d = d2(x, y, s); if (d < q) { q = d; b = j; } }); a[b][0] += x; a[b][1] += y; a[b][2]++; } seeds.forEach((s, j) => { if (a[j][2]) { s.x = a[j][0] / a[j][2]; s.y = a[j][1] / a[j][2]; } }); }
  const ids = seeds.map(() => P.push({ sea: true, name, m }) - 1); ids.forEach((x) => Z.push(x));
  assign(px, seeds, ids, 1, lab);
});
cleanup((l) => (P[l]?.sea ? 'sea' : 'land' + l), 0); cleanup((l) => (P[l]?.sea ? 'sea' : 'land' + l), 0);
// male strefy scalamy z sasiadem
for (let pass = 0; pass < 8; pass++) {
  const st = stats(lab, 65001); const mp = new Map(); const nbz = new Map();
  for (const [k, v] of st.adj) { const a = Math.floor(k / 65536), b = k % 65536; if (P[a]?.sea && P[b]?.sea) { (nbz.get(a) || nbz.set(a, []).get(a)).push([b, v]); (nbz.get(b) || nbz.set(b, []).get(b)).push([a, v]); } }
  const busy = new Set();
  for (const z of Z) { const s = st.S[z]; if (!s.px || busy.has(z)) continue; const keep = /Marmara|Azowskie|Czerwone|Perska/.test(P[z].name); if (s.km < (keep ? 0 : 45000) && nbz.has(z)) { const t = nbz.get(z).filter(([q]) => !busy.has(q)).sort((a, b) => b[1] - a[1])[0]; if (t) { mp.set(z, t[0]); busy.add(z); busy.add(t[0]); } } }
  if (!mp.size) break; for (let i = 0; i < N; i++) if (mp.has(lab[i])) lab[i] = mp.get(lab[i]);
}
log('strefy morskie');

// ---------- 6. zwarta numeracja ----------
{ const st = stats(lab, 65001); const mp = new Uint16Array(65536); const Q = [];
  for (let i = 1; i < LAND; i++) if (st.S[i].px) { mp[i] = Q.length; Q.push(P[i]); }
  var nLand = Q.length; for (const z of Z) if (st.S[z].px) { mp[z] = Q.length; Q.push(P[z]); }
  mp[LAKE] = LAKE; for (let i = 0; i < N; i++) lab[i] = mp[lab[i]]; var PR = Q; }
const nAll = PR.length; log('prowincje', nLand, 'strefy', nAll - nLand);
({ S, adj } = stats(lab, 65001));

// ---------- 7. teren ----------
const TS = 256, TZ = 32, EW = TS * TZ; const elev = new Float32Array(EW * EW);
for (let tx = 0; tx < TZ; tx++) for (let ty = 0; ty < TZ; ty++) { const png = PNG.sync.read(fs.readFileSync(path.join(SRC, 'tiles', `${tx}_${ty}.png`))); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const o = (y * TS + x) * 4; elev[(ty * TS + y) * EW + tx * TS + x] = png.data[o] * 256 + png.data[o + 1] + png.data[o + 2] / 256 - 32768; } }
const mercY = (lat) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * EW; };
const elevAt = (lon, lat) => { const x = ((((lon + 180) / 360) * EW) % EW + EW) % EW, y = Math.max(0, Math.min(EW - 2, mercY(lat))); const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, X1 = (X + 1) % EW; return (elev[Y * EW + X] * (1 - a) + elev[Y * EW + X1] * a) * (1 - b) + (elev[(Y + 1) * EW + X] * (1 - a) + elev[(Y + 1) * EW + X1] * a) * b; };
log('wysokosci');
{ // relief: szarosc 128 = plasko
  const w = 4096, h = heightFor(w), hs = Buffer.alloc(w * h), E = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const la = latAt(y + 0.5, w); for (let x = 0; x < w; x++) E[y * w + x] = Math.max(0, elevAt(lonAt(x + 0.5, w), la)); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = E[y * w + (x ? x - 1 : w - 1)], r = E[y * w + (x + 1) % w], u = E[(y ? y - 1 : 0) * w + x], d = E[Math.min(h - 1, y + 1) * w + x]; const g = ((l - r) * -0.7 + (u - d) * -0.7) ; hs[y * w + x] = Math.max(0, Math.min(255, 128 + 118 * Math.tanh(g / 620) * -1)); }
  await sharp(hs, { raw: { width: w, height: h, channels: 1 } }).webp({ quality: 58, effort: 5 }).toFile(OUT + 'relief.webp');
}
const regs = read('ne_10m_geography_regions_polys'); const DES = 1, WET = 2;
const rmask = new Uint8Array(N >> 4); const mw = W / 4;
const mark = (cls, bit) => { for (const f of regs) if (cls.includes(f.properties.FEATURECLA)) scanGeom(f.geometry, (y, s, e) => { if (y % 4) return; for (let x = s >> 2; x <= e >> 2; x++) rmask[(y >> 2) * mw + x] |= bit; }); };
mark(['Desert'], DES); mark(['Wetlands', 'Delta'], WET);
const T = PR.map(() => ({ n: 0, e: 0, r: 0, des: 0, wet: 0 }));
for (let y = 0; y < H - 4; y += 4) for (let x = 0; x < W; x += 4) { const l = lab[y * W + x]; if (l >= nLand) continue; const lo = lonAt(x, W), la = LAT[y], e = elevAt(lo, la), t = T[l]; let mn = e, mx = e; for (const [a, b] of [[0.12, 0], [-0.12, 0], [0, 0.09], [0, -0.09]]) { const q = elevAt(lo + a / Math.max(0.2, Math.cos(la * Math.PI / 180)), la + b); mn = Math.min(mn, q); mx = Math.max(mx, q); } t.n++; t.e += e; t.r += mx - Math.max(0, mn); const m = rmask[(y >> 2) * mw + (x >> 2)] || 0; if (m & DES) t.des++; if (m & WET) t.wet++; }

// ---------- 8. granice jako wspolne luki ----------
const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 65535 : lab[y * W + x]);
// wierzcholki siatki; kierunki 0=E 1=S 2=W 3=N; krawedz istnieje gdy etykiety po bokach rozne
const edge = (x, y, d) => { const a = d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1); const b = d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1); return a !== b ? [a, b] : null; }; // [lewa, prawa]
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; const VW = W + 1; const seen = new Uint8Array(VW * (H + 1)); const arcs = [];
const deg = (x, y) => { let n = 0; for (let d = 0; d < 4; d++) if (edge(x, y, d)) n++; return n; };
function trace(x, y, d) {
  const [L, Rr] = edge(x, y, d); const pts = [x, y]; let cx = x, cy = y, cd = d;
  for (;;) { seen[cy * VW + cx] |= 1 << cd; cx += DX[cd]; cy += DY[cd]; seen[cy * VW + cx] |= 1 << ((cd + 2) % 4); pts.push(cx, cy); if ((cx === x && cy === y) || deg(cx, cy) !== 2) break; const back = (cd + 2) % 4; let nd = -1; for (let k = 0; k < 4; k++) if (k !== back && edge(cx, cy, k)) { nd = k; break; } if (nd < 0) break; cd = nd; }
  arcs.push({ L, R: Rr, p: pts });
}
if (process.env.PREVIEW) { const w = 4096, h = H >> 2, o = Buffer.alloc(w * h * 3); const cc = {}; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * 4 * W + x * 4, l = lab[i], e = l !== lab[i + 4] || l !== lab[i + 4 * W]; const j = (y * w + x) * 3; let c; if (l === LAKE) c = [60, 90, 120]; else if (l >= nLand) c = [30, 45 + (l * 7) % 14, 70]; else { const k = PR[l].c; c = cc[k] ??= [90 + Math.random() * 130, 90 + Math.random() * 130, 80 + Math.random() * 110]; } for (let q = 0; q < 3; q++) o[j + q] = c[q] * (e ? 0.6 : 1); } await sharp(o, { raw: { width: w, height: h, channels: 3 } }).png().toFile(process.env.PREVIEW); }
const nodes = []; const cand = [];
for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { const a = at(x - 1, y - 1), b = at(x, y - 1), c = at(x - 1, y), d = at(x, y); if (a === b && c === d && a === c) continue; const n = (a !== b) + (c !== d) + (a !== c) + (b !== d); if (n !== 2) nodes.push(x, y); else cand.push(y * VW + x); }
for (let i = 0; i < nodes.length; i += 2) for (let d = 0; d < 4; d++) if (!(seen[nodes[i + 1] * VW + nodes[i]] & (1 << d)) && edge(nodes[i], nodes[i + 1], d)) trace(nodes[i], nodes[i + 1], d);
for (const v of cand) if (!seen[v]) { const x = v % VW, y = (v / VW) | 0; for (let d = 0; d < 4; d++) if (!(seen[v] & (1 << d)) && edge(x, y, d)) { trace(x, y, d); break; } }
log('luki', arcs.length);
function smooth(p) { const n = p.length / 2; if (n < 4) return p; const closed = p[0] === p[2 * n - 2] && p[1] === p[2 * n - 1]; let q = Float64Array.from(p); for (let it = 0; it < 3; it++) { const r = q.slice(); for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) continue; const a = i === 0 ? n - 2 : i - 1, b = i === n - 1 ? 1 : i + 1; r[2 * i] = (q[2 * a] + 2 * q[2 * i] + q[2 * b]) / 4; r[2 * i + 1] = (q[2 * a + 1] + 2 * q[2 * i + 1] + q[2 * b + 1]) / 4; } q = r; } return q; }
function dp(p, eps) { const n = p.length / 2, keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = []; const closed = p[0] === p[2 * n - 2] && p[1] === p[2 * n - 1]; if (closed && n > 4) { let b = 0, bd = -1; for (let i = 1; i < n - 1; i++) { const d = (p[2 * i] - p[0]) ** 2 + (p[2 * i + 1] - p[1]) ** 2; if (d > bd) { bd = d; b = i; } } keep[b] = 1; st.push([0, b], [b, n - 1]); } else st.push([0, n - 1]);
  while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; const ax = p[2 * a], ay = p[2 * a + 1], dx = p[2 * b] - ax, dy = p[2 * b + 1] - ay, l = Math.hypot(dx, dy); let m = -1, k = 0; for (let i = a + 1; i < b; i++) { const ex = p[2 * i] - ax, ey = p[2 * i + 1] - ay, d = l ? Math.abs(ex * dy - ey * dx) / l : Math.hypot(ex, ey); if (d > m) { m = d; k = i; } } if (m > eps) { keep[k] = 1; st.push([a, k], [k, b]); } }
  const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[2 * i], p[2 * i + 1]); if (closed && o.length < 8) return Array.from(p).filter((_, i) => (i >> 1) % Math.max(1, Math.floor(n / 4)) === 0 || i >= 2 * n - 2); return o; }
let nv = 0; const bytes = []; const vu = (v) => { while (v > 127) { bytes.push((v & 127) | 128); v >>>= 7; } bytes.push(v); }; const vi = (v) => vu(v < 0 ? -v * 2 - 1 : v * 2);
const kept = arcs.filter((a) => !((a.L === 65535) || (a.R === 65535)));
const edgeArcs = arcs.filter((a) => a.L === 65535 || a.R === 65535); // ramka mapy: potrzebna do domkniecia stref
const code = (l) => (l === 65535 ? 1 : l === LAKE ? 0 : l + 2);
const all = [...kept, ...edgeArcs]; vu(all.length);
for (const a of all) { const frame = a.L === 65535 || a.R === 65535; const isS = (l) => l >= nLand && l < nAll; const q = dp(frame ? a.p : smooth(a.p), isS(a.L) && isS(a.R) ? 2.2 : 0.62); vu(code(a.L)); vu(code(a.R)); vu(q.length / 2); let px = 0, py = 0; for (let i = 0; i < q.length; i += 2) { const x = Math.round(q[i] * 2), y = Math.round(q[i + 1] * 2); vi(x - px); vi(y - py); px = x; py = y; nv++; } }
fs.writeFileSync(OUT + 'world.bin', Buffer.from(bytes)); log('wierzcholki', nv, 'bajty', bytes.length);

// ---------- 9. punkt etykiety: piksel najdalszy od granicy (transformata odleglosci) ----------
const dist = new Uint16Array(N); for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) { const l = lab[i]; dist[i] = x && y && lab[i - 1] === l && lab[i - W] === l ? Math.min(dist[i - 1], dist[i - W], dist[i - W - 1] ?? 0) + 1 : 1; }
const bestP = new Int32Array(nAll).fill(-1);
for (let y = H - 1; y >= 0; y--) for (let x = W - 1, i = y * W + x; x >= 0; x--, i--) { const l = lab[i]; const v = x < W - 1 && y < H - 1 && lab[i + 1] === l && lab[i + W] === l ? Math.min(dist[i + 1], dist[i + W], dist[i + W + 1] ?? 0) + 1 : 1; if (v < dist[i]) dist[i] = v; if (l < nAll && (bestP[l] < 0 || dist[i] > dist[bestP[l]])) bestP[l] = i; }

// ---------- 10. ludnosc, rozwoj, nazwy ----------
const inP = PR.map(() => []);
for (const c of cityPx) { let l = c.y >= 0 && c.y < H ? lab[c.y * W + c.x] : LAKE; if (l >= nLand) { l = LAKE; for (let r = 1; r < 9 && l === LAKE; r++) for (let dy = -r; dy <= r && l === LAKE; dy++) for (let dx = -r; dx <= r; dx++) { const y = c.y + dy, x = c.x + dx; if (y < 0 || y >= H || x < 0 || x >= W) continue; const q = lab[y * W + x]; if (q < nLand && PR[q].c === c.c) { l = q; break; } } } if (l < nLand && PR[l].c === c.c) inP[l].push(c); }
const terr = []; for (let i = 0; i < nLand; i++) { const t = T[i], n = Math.max(1, t.n), e = t.e / n, r = t.r / n, s = S[i], la = LAT[Math.min(H - 1, Math.round(s.sy / s.px))], lo = lonAt(s.sx / s.px, W), ct = adm0.get(PR[i].c).cont, c = PR[i].c;
  const des = t.des / n > 0.45 || (['SAU', 'EGY', 'LBY', 'ARE', 'OMN', 'QAT', 'KWT', 'ESH', 'SAH', 'DJI'].includes(c) && !(c === 'EGY' && la > 30.2)) || (['DZA'].includes(c) && la < 34) || (['MRT', 'NER', 'TCD', 'MLI', 'SDN'].includes(c) && la > 16.5) || (c === 'AUS' && lo > 118 && lo < 142 && la < -18 && la > -31) || (['TKM', 'UZB'].includes(c) && lo < 66) || (c === 'CHN' && lo < 95 && la > 36 && la < 45) || (c === 'IRN' && lo > 53 && la < 36 && la > 29.5);
  let k = 'plains';
  if (la > 66 || (la > 61 && lo > 65) || (c === 'CAN' && la > 60) || c === 'GRL' || (la > 64 && lo < -140)) k = r > 420 ? 'mountains' : 'tundra';
  else if (r > 640 || (e > 2600 && r > 340)) k = 'mountains';
  else if (des) k = 'desert';
  else if (r > 310) k = 'hills';
  else if (t.wet / n > 0.35 || (la > 51.3 && la < 52.8 && lo > 25 && lo < 30)) k = 'marsh';
  else if ((Math.abs(la) < 9 && (ct === 'South America' || (ct === 'Africa' && lo < 31 && lo > 8))) || (la < 8 && la > -11 && lo > 94 && lo < 156) || (ct === 'North America' && la < 18 && lo > -93)) k = 'jungle';
  else if (la > 54.5 && !(la < 57 && ct === 'Europe' && lo < 20) || (['POL', 'DEU', 'CZE', 'BLR', 'LTU', 'LVA'].includes(c) && noise(i * 53, i * 31, 5) > 3) || (c === 'CAN' && la > 50 && lo > -95) || (c === 'USA' && lo > -90 && la > 42)) k = 'forest';
  else if ((lo > 32 && lo < 120 && la > 44 && la < 55) || (c === 'MNG') || (c === 'USA' && lo > -106 && lo < -96) || (c === 'ARG' && la < -36)) k = 'steppe';
  else if (ct === 'Africa' || (c === 'BRA' && la > -18) || (c === 'AUS' && la > -18)) k = 'savanna';
  terr.push(k); }
const TF = { plains: 1, forest: 0.6, hills: 0.75, mountains: 0.35, desert: 0.05, steppe: 0.3, savanna: 0.6, jungle: 0.35, tundra: 0.01, marsh: 0.5 };
const byC = new Map(); for (let i = 0; i < nLand; i++) (byC.get(PR[i].c) || byC.set(PR[i].c, []).get(PR[i].c)).push(i);
const pop = new Float64Array(nLand), dev = new Float64Array(nLand);
for (const [c, ids] of byC) { const C0 = adm0.get(c), pc = C0.pop ? C0.gdp * 1e6 / C0.pop : 3000; const urban = ids.map((i) => inP[i].reduce((a, k) => a + k.pop, 0)), rural = ids.map((i) => S[i].km * TF[terr[i]] * (0.4 + Math.min(2, urban[ids.indexOf(i)] / 4e5))); const su = urban.reduce((a, b) => a + b, 0) || 1, sr = rural.reduce((a, b) => a + b, 0) || 1; const share = Math.min(0.6, su / Math.max(1, C0.pop)); const base = Math.max(6, Math.min(88, 26 * Math.log10(Math.max(300, pc)) - 58)); ids.forEach((i, j) => { pop[i] = Math.max(300, Math.round(C0.pop * (share * urban[j] / su + (1 - share) * rural[j] / sr))); const d = pop[i] / S[i].km; dev[i] = Math.round(Math.max(4, Math.min(96, base * (0.82 + 0.09 * Math.log10(1 + d))))); }); }
const used = new Set(), cap = {};
const uniq = (n, alt, dir) => { if (!used.has(n)) { used.add(n); return n; } for (const a of alt) if (a && !used.has(a)) { used.add(a); return a; } if (dir) { const d = `${n} (${dir})`; if (!used.has(d)) { used.add(d); return d; } } let k = 2; const ro = ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X']; while (used.has(n + (ro[k] ?? ' ' + k))) k++; used.add(n + (ro[k] ?? ' ' + k)); return n + (ro[k] ?? ' ' + k); };
const order = [...Array(nLand).keys()].sort((a, b) => pop[b] - pop[a]); const names = [];
const topName = (i) => PR[i].names.slice().sort((a, b) => b[0] - a[0])[0][1];
const dirOf = (i) => { const n = topName(i), g = byC.get(PR[i].c).filter((j) => topName(j) === n); if (g.length < 2) return ''; let mx = 0, my = 0, ex = 0, ey = 0; for (const j of g) { mx += S[j].sx / S[j].px / g.length; my += S[j].sy / S[j].px / g.length; } for (const j of g) { ex = Math.max(ex, Math.abs(S[j].sx / S[j].px - mx)); ey = Math.max(ey, Math.abs(S[j].sy / S[j].px - my)); } const x = (S[i].sx / S[i].px - mx) / (ex || 1), y = (S[i].sy / S[i].px - my) / (ey || 1); return [y < -0.25 ? 'płn.' : y > 0.25 ? 'płd.' : '', x < -0.25 ? 'zach.' : x > 0.25 ? 'wsch.' : ''].filter(Boolean).join('-') || 'środk.'; };
for (const i of order) { const cs = inP[i].sort((a, b) => (b.cap - a.cap) || b.pop - a.pop); const nm = PR[i].names.slice().sort((a, b) => b[0] - a[0]).map((x) => x[1]).filter(Boolean); const dir = dirOf(i, nm[0]); names[i] = cs.length ? uniq(cs[0].n, cs.slice(1).map((c) => c.n).concat(nm), dir) : uniq(nm[0] || adm0.get(PR[i].c).name, nm.slice(1), dir); if (cs[0]?.cap && cap[PR[i].c] === undefined) cap[PR[i].c] = i; }
for (const [c, ids] of byC) if (cap[c] === undefined) cap[c] = ids.slice().sort((a, b) => pop[b] - pop[a])[0];

// strefy: nazwy z kierunkami
const zc = new Map(); for (let i = nLand; i < nAll; i++) (zc.get(PR[i].name) || zc.set(PR[i].name, []).get(PR[i].name)).push(i);
for (const [n, ids] of zc) { if (ids.length === 1) { names[ids[0]] = uniq(n || 'Pełne morze', [`${n} (akwen)`]); continue; } const cx = ids.map((i) => bestP[i] % W), cy = ids.map((i) => (bestP[i] / W) | 0), mx = (Math.min(...cx) + Math.max(...cx)) / 2, my = (Math.min(...cy) + Math.max(...cy)) / 2, rx = (Math.max(...cx) - Math.min(...cx)) / 6 || 1, ry = (Math.max(...cy) - Math.min(...cy)) / 6 || 1; ids.forEach((i, k) => { const v = cy[k] < my - ry ? 'płn.' : cy[k] > my + ry ? 'płd.' : '', h = cx[k] < mx - rx ? 'zach.' : cx[k] > mx + rx ? 'wsch.' : ''; names[i] = uniq(`${n || 'Pełne morze'}${v || h ? ` (${[v, h].filter(Boolean).join('-')})` : ''}`, []); }); }

// ---------- 11. sasiedztwo ----------
const nbs = PR.map(() => []); for (const [k, v] of adj) { const a = Math.floor(k / 65536), b = k % 65536; if (a >= nAll || b >= nAll || v < 3) continue; nbs[a].push(b); nbs[b].push(a); }
const strait = []; { // przeprawy przez waskie ciesniny: do ~7 px wody
  const cmpOf = new Int32Array(nLand).fill(-1); let k = 0; for (let i = 0; i < nLand; i++) { if (cmpOf[i] >= 0) continue; const q = [i]; cmpOf[i] = k; while (q.length) { const a = q.pop(); for (const b of nbs[a]) if (b < nLand && cmpOf[b] < 0) { cmpOf[b] = k; q.push(b); } } k++; }
  const f = new Map(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = lab[y * W + x]; if (l >= nLand) continue; for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const a = at(x + dx, y + dy); if (a < nLand || a >= nAll) continue; const maxKm = 26; for (let s = 2; s < 16; s++) { const X = x + dx * s, Y = y + dy * s, q = at(X, Y); if (Math.hypot(dx * s * kmX[y], dy * s * kmY[y]) > maxKm) break; if (q >= nAll) break; if (q >= nLand) continue; if (q !== l && cmpOf[q] !== cmpOf[l]) { const key = Math.min(q, l) * 65536 + Math.max(q, l); f.set(key, (f.get(key) || 0) + 1); } break; } } }
  for (const [key, v] of f) if (v >= 3) strait.push([Math.floor(key / 65536), key % 65536]); }
const near = (lon, lat, from) => { const [x, y] = project(lon, lat, W); let b = -1, d = 1e18; for (let i = from; i < nAll; i++) { const q = (bestP[i] % W - x) ** 2 + (((bestP[i] / W) | 0) - y) ** 2; if (q < d) { d = q; b = i; } } return b; };
const zoneAt = (lon, lat) => { const [x, y] = project(lon, lat, W); for (let r = 0; r < 60; r++) for (let a = 0; a < 40; a++) { const l = at(Math.round(x + r * Math.cos(a / 6.4)), Math.round(y + r * Math.sin(a / 6.4))); if (l >= nLand && l < nAll) return l; } return near(lon, lat, nLand); };
const canals = [['Kanał Sueski', zoneAt(32.4, 31.6), zoneAt(33.2, 28.6), 1869], ['Kanał Panamski', zoneAt(-79.9, 9.7), zoneAt(-79.4, 8.4), 1914], ['Kanał Kiloński', zoneAt(8.6, 54.0), zoneAt(10.5, 54.6), 1895]].filter((c) => c[1] !== c[2]).map(([n, a, b, y]) => ({ n, a, b, y }));

const U = W / 8192; const xy = (i) => [Math.round((i % W) / U * 10) / 10, Math.round(((i / W) | 0) / U * 10) / 10];
const provinces = []; for (let i = 0; i < nAll; i++) { const [x, y] = xy(bestP[i]), s = S[i]; const o = { n: names[i], x, y, r: Math.round(dist[bestP[i]] / U * 10) / 10 }; if (i < nLand) { const c0 = inP[i][0]; o.c = PR[i].c; o.t = terr[i]; o.a = Math.round(s.km); o.p = pop[i]; o.d = dev[i]; o.cont = adm0.get(PR[i].c).cont; o.lon = +lonAt(s.sx / s.px, W).toFixed(2); o.lat = +LAT[Math.min(H - 1, Math.round(s.sy / s.px))].toFixed(2); if (PR[i].cut) o.cut = CUTS.filter((_, k) => PR[i].cut & (1 << k)).map((c) => c.id); o.a1 = PR[i].names.slice().sort((a, b) => b[0] - a[0])[0][1]; if (c0) { const q = c0; o.cx = Math.round(q.x / U * 10) / 10; o.cy = Math.round(q.y / U * 10) / 10; } } o.adj = nbs[i].sort((a, b) => a - b); provinces.push(o); }
const usedC = new Set(provinces.slice(0, nLand).map((p) => p.c));
const meta = { width: 8192, height: H / U, land: nLand, provinces, straits: strait, canals, countries: Object.fromEntries([...adm0].filter(([k]) => usedC.has(k)).map(([k, v]) => [k, { n: v.name, iso: v.iso, pop: v.pop, gdp: v.gdp, cont: v.cont, sub: v.sub, sov: v.sov, cap: cap[k] }])) };
fs.writeFileSync(OUT + 'world.json', JSON.stringify(meta));
// rzeki (tlo)
const rv = []; for (const f of read('ne_10m_rivers_lake_centerlines')) { if (f.properties.scalerank > 5 || !f.geometry) continue; const ls = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates; for (const l of ls) { const q = dp(l.flatMap(([a, b]) => project(a, b, 8192)), 0.45); if (q.length >= 4) rv.push([f.properties.scalerank, ...q.map((v) => Math.round(v * 10) / 10)]); } }
fs.writeFileSync(OUT + 'rivers.json', JSON.stringify(rv));
log('gotowe', fs.readdirSync(OUT).map((f) => f + ':' + (fs.statSync(OUT + f).size / 1024).toFixed(0) + 'K').join(' '), 'przeprawy', strait.length, JSON.stringify(canals));
