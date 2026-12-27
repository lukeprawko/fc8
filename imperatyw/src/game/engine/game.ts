import type { Army, Country, GameState, LogKind, Rel, Units, War } from '../types.ts';
import type { World } from '../map/world.ts';
import { CAVALRY, GOV, TERRAIN, UNIT, UNIT_NAMES } from '../data.ts';
import { UNITS } from '../types.ts';
import { clamp, dayToDate } from './util.ts';

/**
 * Opakowanie stanu gry z danymi pochodnymi (indeksy, macierz wojen).
 * Ten sam kod dziala w przegladarce i w funkcji serwerowej.
 */
export class Game {
  readonly w: World; s: GameState;
  private owned: number[][] | null = null; private held: number[][] | null = null;
  private byProv: Map<number, Army[]> | null = null; private byC: Army[][] | null = null;
  private war: Uint8Array | null = null;
  constructor(w: World, s: GameState) { this.w = w; this.s = s; }

  // ---- losowosc deterministyczna (mulberry32) ----
  rnd() { let t = (this.s.seed = (this.s.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  // ---- uniewaznianie ----
  dirtyMap() { this.owned = this.held = null; this.nb.clear(); }
  dirtyArmies() { this.byProv = null; this.byC = null; }
  dirtyWars() { this.war = null; }

  // ---- indeksy ----
  ownedBy(c: number) { if (!this.owned) this.owned = this.index(this.s.owner); return this.owned[c]; }
  heldBy(c: number) { if (!this.held) this.held = this.index(this.s.ctrl); return this.held[c]; }
  private index(a: number[]) { const o: number[][] = this.s.countries.map(() => []); for (let i = 0; i < a.length; i++) if (a[i] >= 0) o[a[i]].push(i); return o; }
  armiesAt(p: number): Army[] { if (!this.byProv) { this.byProv = new Map(); for (const a of this.s.armies) { const l = this.byProv.get(a.p); if (l) l.push(a); else this.byProv.set(a.p, [a]); } } return this.byProv.get(p) ?? []; }
  armiesOf(c: number): Army[] { if (!this.byC) { this.byC = this.s.countries.map(() => []); for (const a of this.s.armies) this.byC[a.c].push(a); } return this.byC[c]; }
  army(id: number) { return this.s.armies.find((a) => a.id === id); }
  tagIndex(tag: string) { return this.s.countries.findIndex((c) => c.tag === tag); }

  // ---- relacje ----
  private static key(a: number, b: number) { return a < b ? `${a}:${b}` : `${b}:${a}`; }
  rel(a: number, b: number): Rel | undefined { return this.s.rel[Game.key(a, b)]; }
  relw(a: number, b: number): Rel { const k = Game.key(a, b); return (this.s.rel[k] ??= { o: 0 }); }
  opinion(a: number, b: number) { return this.rel(a, b)?.o ?? 0; }
  addOpinion(a: number, b: number, v: number) { if (a === b) return; const r = this.relw(a, b); r.o = clamp(Math.round((r.o + v) * 10) / 10, -100, 100); }
  allied(a: number, b: number) { return a === b || !!this.rel(a, b)?.al; }
  hasNap(a: number, b: number) { const r = this.rel(a, b); return !!r?.nap && r.nap > this.s.turn; }
  hasTruce(a: number, b: number) { const r = this.rel(a, b); return !!r?.truce && r.truce > this.s.turn; }
  /** Czy `host` przepuszcza wojska `guest`. */
  grants(host: number, guest: number) { const v = this.rel(host, guest)?.acc ?? 0; return !!(v & (host < guest ? 1 : 2)); }
  setAccess(host: number, guest: number, on: boolean) { const r = this.relw(host, guest), bit = host < guest ? 1 : 2; r.acc = on ? (r.acc ?? 0) | bit : (r.acc ?? 0) & ~bit; if (!r.acc) delete r.acc; }
  allies(c: number) { const o: number[] = []; for (let i = 0; i < this.s.countries.length; i++) if (i !== c && this.s.countries[i].alive && this.rel(c, i)?.al) o.push(i); return o; }

  // ---- wojny ----
  hostile(a: number, b: number) {
    if (a === b || a < 0 || b < 0) return false; const n = this.s.countries.length;
    if (!this.war) { this.war = new Uint8Array(n * n); for (const w of this.s.wars) for (const x of w.a) for (const y of w.d) { this.war[x * n + y] = 1; this.war[y * n + x] = 1; } }
    return this.war[a * n + b] === 1;
  }
  atWar(c: number) { return this.s.wars.some((w) => w.a.includes(c) || w.d.includes(c)); }
  warsOf(c: number) { return this.s.wars.filter((w) => w.a.includes(c) || w.d.includes(c)); }
  warBetween(a: number, b: number): War | undefined { return this.s.wars.find((w) => (w.a.includes(a) && w.d.includes(b)) || (w.a.includes(b) && w.d.includes(a))); }
  enemiesOf(c: number) { const o = new Set<number>(); for (const w of this.s.wars) { if (w.a.includes(c)) w.d.forEach((x) => o.add(x)); else if (w.d.includes(c)) w.a.forEach((x) => o.add(x)); } return [...o]; }

  // ---- jednostki ----
  unit(i: number) { return i === 1 && this.s.era === 'medieval' ? CAVALRY : UNIT[UNITS[i]]; }
  unitName(i: number) { return UNIT_NAMES[this.s.era][UNITS[i]]; }
  unlocked(c: number, i: number) { if (i === 5 && this.s.era === 'medieval') return false; const t = this.s.countries[c].tech; return (i === 5 ? Math.max(t[1], t[3]) : t[1]) >= this.unit(i).mil; }
  static size(u: Units) { return u[0] + u[1] + u[2] + u[3] + u[4] + u[5]; }
  static land(u: Units) { return u[0] + u[1] + u[2] + u[3]; }
  power(u: Units, c: number, def = false) { const t = this.s.countries[c].tech; let v = 0; for (let i = 0; i < 6; i++) if (i !== 4 && u[i]) { const d = this.unit(i); v += u[i] * (def ? d.def : d.atk) * (i === 5 ? 1 + 0.07 * t[3] : 1); } return v * (1 + 0.05 * t[1]); }
  landPower(c: number) { let v = 0; for (const a of this.armiesOf(c)) v += (this.power(a.u, c) + this.power(a.u, c, true)) / 2; return v; }
  soldiers(c: number) { let v = 0; for (const a of this.armiesOf(c)) v += Game.size(a.u); return v; }

  // ---- prowincje ----
  lvl(p: number, b: number) { return (this.s.bld[p] >> (3 * b)) & 7; }
  setLvl(p: number, b: number, v: number) { this.s.bld[p] = (this.s.bld[p] & ~(7 << (3 * b))) | (v << (3 * b)); }
  terrain(p: number) { return TERRAIN[this.w.meta.provinces[p].t ?? 'plains']; }
  /** Garnizon miejscowy w pulkach - broni prowincji, gdy nie ma w niej armii. */
  garrison(p: number) { const o = this.s.owner[p]; const base = Math.min(6, 0.35 + Math.sqrt(this.s.pop[p] / 1e6) * 1.1); if (o < 0) return base * 0.8; const c = this.s.countries[o]; return (base * (c.cap === p ? 1.8 : 1) + this.lvl(p, 6) * 1.6) * (1 + 0.04 * c.tech[1]); }

  /** Czy armia panstwa c moze wejsc: 0 nie, 1 swobodnie, 2 walka/zajecie */
  enter(c: number, p: number): 0 | 1 | 2 {
    if (p >= this.w.land) return this.w.ocean[p] && this.s.countries[c].tech[3] < 5 ? 0 : 1;
    const o = this.s.ctrl[p]; if (o === c) return 1; if (o < 0) return 2;
    if (this.hostile(c, o)) return 2; if (this.allied(c, o) || this.grants(o, c)) return 1;
    // teren sojusznika okupowany przez wroga trzeciego
    return 0;
  }
  get year() { return dayToDate(this.s.day)[0]; }
  ctry(i: number): Country { return this.s.countries[i]; }
  gov(i: number) { return GOV[this.s.countries[i].gov]; }

  log(k: LogKind, m: string, c: number[], p?: number) { this.s.log.push(p === undefined ? { t: this.s.turn, k, m, c } : { t: this.s.turn, k, m, c, p }); }
  id() { return this.s.nextId++; }

  /** Sasiedzi panstwa: przez lad, przeprawe lub wspolny akwen przybrzezny. */
  warNeighbours(c: number): number[] {
    const hit = this.nb.get(c); if (hit) return hit; const o = new Set<number>(), seas = new Set<number>();
    for (const p of this.ownedBy(c)) for (const l of this.w.links[p]) { if (l.to < this.w.land) { const x = this.s.owner[l.to]; if (x >= 0 && x !== c) o.add(x); } else if (!this.w.ocean[l.to]) seas.add(l.to); }
    for (const z of seas) for (const l of this.w.links[z]) if (l.to < this.w.land) { const x = this.s.owner[l.to]; if (x >= 0 && x !== c) o.add(x); }
    const r = [...o]; this.nb.set(c, r); return r;
  }
  private nb = new Map<number, number[]>();

  /** Zmiana wlasciciela wraz z porzadkami. */
  transfer(p: number, to: number) {
    const s = this.s, from = s.owner[p]; s.owner[p] = to; s.ctrl[p] = to; delete s.siege[p]; delete s.policy[p];
    s.build = s.build.filter((b) => b.p !== p); s.recruit = s.recruit.filter((r) => r.p !== p);
    if (to >= 0 && from !== to) s.stab[p] = s.core[p] === to ? Math.max(s.stab[p], 55) : Math.min(s.stab[p], 38);
    this.dirtyMap();
  }
}
