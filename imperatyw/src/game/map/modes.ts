import type { Game } from '../engine/game.ts';
import { provinceIncome } from '../economy/economy.ts';
import { TERRAIN } from '../data.ts';

export const MAP_MODES = [
  { id: 'political', name: 'Polityczna' }, { id: 'terrain', name: 'Terenowa' }, { id: 'population', name: 'Ludność' },
  { id: 'economy', name: 'Gospodarcza' }, { id: 'military', name: 'Wojskowa' }, { id: 'diplomacy', name: 'Dyplomatyczna' },
] as const;
export type MapMode = (typeof MAP_MODES)[number]['id'];
export const NEUTRAL = '#6a675b';

const ramp = (stops: string[]) => { const c = stops.map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))); return (t: number) => { const v = Math.max(0, Math.min(0.9999, t)) * (c.length - 1), i = Math.floor(v), f = Math.round((v - i) * 8) / 8; return `rgb(${c[i].map((a, k) => Math.round(a + (c[i + 1][k] - a) * f)).join(',')})`; }; };
export const POP = ramp(['#2d3440', '#3f5a73', '#5c8a93', '#a5b98a', '#e2cf83', '#d98e4a']);
export const ECO = ramp(['#33302a', '#5c4a30', '#8a6d35', '#b9953f', '#dcc26a', '#f0e6b2']);
export const MIL = ramp(['#34383a', '#54504a', '#80594a', '#a8503f', '#cf4a35', '#f07a4a']);
export const DIPLO = { me: '#4d78b0', ally: '#4f9a6b', access: '#7bab8a', nap: '#5fa3a8', war: '#b5403a', truce: '#8c8576' };
const OPI = ramp(['#8a4a42', '#7d6058', '#77746a', '#7d8770', '#8a9e78']);

/** Kolory wszystkich prowincji ladowych dla wybranego widoku. */
export function modeColors(g: Game, mode: MapMode, me: number): string[] {
  const s = g.s, n = g.w.land, out = new Array<string>(n); const P = g.w.meta.provinces;
  if (mode === 'political') { for (let p = 0; p < n; p++) out[p] = s.owner[p] < 0 ? NEUTRAL : s.countries[s.owner[p]].color; return out; }
  if (mode === 'terrain') { for (let p = 0; p < n; p++) out[p] = TERRAIN[P[p].t!].color; return out; }
  if (mode === 'population') { for (let p = 0; p < n; p++) out[p] = POP(Math.log10(1 + s.pop[p] / (P[p].a ?? 1)) / 3); return out; }
  if (mode === 'economy') { const v = new Float64Array(n); for (let p = 0; p < n; p++) v[p] = s.owner[p] < 0 ? 0 : provinceIncome(g, p); const m = Float64Array.from(v).sort()[Math.floor(n * 0.985)] || 1; for (let p = 0; p < n; p++) out[p] = ECO(Math.sqrt(v[p] / m)); return out; }
  if (mode === 'military') { const v = new Float64Array(n); for (const a of s.armies) if (a.p < n) v[a.p] += a.u.reduce((x, y) => x + y, 0); const m = Float64Array.from(v).sort()[n - 12] || 1; for (let p = 0; p < n; p++) out[p] = v[p] ? MIL(0.2 + 0.8 * Math.sqrt(v[p] / m)) : g.lvl(p, 6) ? '#4a4a55' : '#34383a'; return out; }
  const col = s.countries.map((c, i) => (i === me ? DIPLO.me : me < 0 ? c.color : g.hostile(me, i) ? DIPLO.war : g.allied(me, i) ? DIPLO.ally : g.hasNap(me, i) ? DIPLO.nap : g.grants(i, me) ? DIPLO.access : g.hasTruce(me, i) ? DIPLO.truce : OPI((g.opinion(me, i) + 80) / 160))); for (let p = 0; p < n; p++) out[p] = s.owner[p] < 0 ? '#4a4a44' : col[s.owner[p]]; return out;
}
