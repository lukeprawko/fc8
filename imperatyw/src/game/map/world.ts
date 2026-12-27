import type { WorldMeta } from '../types.ts';

export const HOP_LAND = 0, HOP_COAST = 1, HOP_SEA = 2, HOP_STRAIT = 3;
export interface Link { to: number; km: number; k: number }

const D = Math.PI / 180;
const patt = (lat: number) => { const p = lat * D, q = p * p; return p * (1.0148 + q * q * (0.23185 + q * (-0.14499 + q * 0.02406))); };

/** Statyczny graf swiata: prowincje ladowe [0, land) i strefy morskie [land, n). */
export class World {
  readonly n: number; readonly land: number; readonly links: Link[][]; readonly landNb: number[][];
  readonly coastal: Uint8Array; readonly ocean: Uint8Array; readonly lat: Float64Array; readonly lon: Float64Array;
  readonly meta: WorldMeta;
  constructor(meta: WorldMeta) {
    this.meta = meta; const P = meta.provinces; this.n = P.length; this.land = meta.land;
    this.lat = new Float64Array(this.n); this.lon = new Float64Array(this.n);
    this.coastal = new Uint8Array(this.n); this.ocean = new Uint8Array(this.n);
    const top = patt(84);
    P.forEach((p, i) => {
      const t = top - (p.y / meta.width) * 2 * Math.PI; let lo = -89, hi = 89;
      for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (patt(m) < t) lo = m; else hi = m; }
      this.lat[i] = (lo + hi) / 2; this.lon[i] = -169.5 + (p.x / meta.width) * 360;
      if (i >= this.land && p.n.startsWith('Ocean')) this.ocean[i] = 1;
    });
    this.links = P.map((p, i) => p.adj.map((j) => {
      const a = i < this.land, b = j < this.land; if (a && !b) this.coastal[i] = 1;
      return { to: j, km: this.dist(i, j), k: a && b ? HOP_LAND : a || b ? HOP_COAST : HOP_SEA };
    }));
    for (const [a, b] of meta.straits) { const km = this.dist(a, b); this.links[a].push({ to: b, km, k: HOP_STRAIT }); this.links[b].push({ to: a, km, k: HOP_STRAIT }); }
    this.landNb = this.links.map((l, i) => (i < this.land ? l.filter((x) => x.to < this.land).map((x) => x.to) : []));
  }
  /** Kanaly zaleza od roku, wiec doklejamy je przy starcie gry. */
  withCanals(year: number): World {
    const w = Object.create(World.prototype) as World; Object.assign(w, this);
    const links = this.links.slice();
    for (const c of this.meta.canals) if (year >= c.y) { links[c.a] = [...links[c.a], { to: c.b, km: 250, k: HOP_SEA }]; links[c.b] = [...links[c.b], { to: c.a, km: 250, k: HOP_SEA }]; }
    (w as { links: Link[][] }).links = links; return w;
  }
  isSea(p: number) { return p >= this.land; }
  name(p: number) { return this.meta.provinces[p]?.n ?? '?'; }
  dist(a: number, b: number) {
    const la = this.lat[a] * D, lb = this.lat[b] * D, s = Math.sin((la - lb) / 2), t = Math.sin(((this.lon[a] - this.lon[b]) * D) / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(s * s + Math.cos(la) * Math.cos(lb) * t * t)));
  }
}
