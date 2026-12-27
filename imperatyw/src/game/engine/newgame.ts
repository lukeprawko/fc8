import type { Army, Country, GameState, Rules, Scenario, Units } from '../types.ts';
import type { World } from '../map/world.ts';
import { Game } from './game.ts';
import { balance, mpMax, targetStability } from '../economy/economy.ts';
import { registerScript } from '../events/events.ts';
import { dateToDay, r1, r2 } from './util.ts';

export const DEFAULT_RULES: Rules = { difficulty: 'normal', events: true, customize: true, victory: 'none', victoryValue: 60 };

/** Buduje stan poczatkowy ze scenariusza. Wynik zalezy tylko od danych i ziarna. */
export function newGame(world: World, sc: Scenario, opt: { humans: string[]; rules?: Partial<Rules>; seed: number }): Game {
  const rules = { ...DEFAULT_RULES, ...opt.rules }; rules.customize = rules.customize && sc.canCustomize;
  const countries: Country[] = sc.countries.map((c) => ({ tag: c.tag, name: c.name, color: c.color, flag: c.flag, cap: c.cap, gov: c.gov, human: opt.humans.includes(c.tag), alive: true, gold: 0, mp: 0, budget: { tax: 50, research: 12, invest: 10, welfare: 4 }, tech: [...c.tech] as Country['tech'], focus: 0, rp: 0, stab: 60, infamy: 0, exhaustion: 0, agg: c.agg, improve: [], debt: 0, last: { inc: 0, exp: 0, army: 0, admin: 0, bld: 0, res: 0, inv: 0, wel: 0, trade: 0 } }));
  const n = world.land; const s: GameState = { v: 1, scenario: sc.id, era: sc.era, turn: 1, day: dateToDay(sc.start), turnDays: sc.turnDays, seed: opt.seed | 0, rules, incomeScale: sc.incomeScale, aggression: sc.aggression, countries, owner: sc.owner.slice(), ctrl: sc.owner.slice(), core: sc.core.slice(), pop: sc.pop.slice(), dev: sc.dev.slice(), stab: new Array(n).fill(50), bld: new Array(n).fill(0), policy: {}, siege: {}, armies: [], build: [], recruit: [], rel: {}, wars: [], offers: [], events: [], log: [], script: [], nextId: 1, hist: [] };
  const w = world.withCanals(sc.start[0]); const g = new Game(w, s); registerScript(sc.id, sc.script); const ix = new Map(sc.countries.map((c, i) => [c.tag, i]));
  countries.forEach((C, c) => {
    const own = g.ownedBy(c); if (!own.length) { C.alive = false; return; }
    const rank = own.slice().sort((a, b) => s.pop[b] * s.dev[b] - s.pop[a] * s.dev[a]); const top = Math.ceil(own.length * 0.12);
    rank.slice(0, top).forEach((p, i) => { if (sc.era === 'medieval') g.setLvl(p, 0, 1); else g.setLvl(p, 1, i < top / 3 && s.dev[p] > 45 ? 2 : 1); if (s.dev[p] > 40) g.setLvl(p, 4, 1); }); let ports = 0; const maxPorts = 1 + Math.floor(own.length / 9); for (const p of rank) if (w.coastal[p] && ports < maxPorts) { g.setLvl(p, 2, s.dev[p] > 55 && ports === 0 ? 2 : 1); ports++; } g.setLvl(C.cap, 3, 1); if (own.length > 6) { g.setLvl(C.cap, 5, 1); g.setLvl(C.cap, 6, 1); }
    for (const p of own) { s.stab[p] = s.core[p] === c ? 62 : 42; if (s.core[p] < 0) s.core[p] = c; }
  });
  countries.forEach((C, c) => {
    if (!C.alive) return; const own = g.ownedBy(c), b = balance(g, c); C.last.inc = r2(b.inc); C.gold = r1(18 * Math.sqrt(s.incomeScale) + b.inc * 5); C.mp = r1(mpMax(g, c) * 0.7);
    // armia poczatkowa: utrzymanie okolo 22% dochodu razy militaryzacja panstwa
    const budget = Math.max(0.25, b.inc * 0.22 * sc.countries[c].mil) / Math.sqrt(s.incomeScale); const mix: [number, number][] = [[0, 0.52], [1, 0.16], [2, 0.18], [3, 0.08], [5, 0.06]]; const u: Units = [0, 0, 0, 0, 0, 0]; let spare = 0; for (const [i, k] of mix) if (g.unlocked(c, i) && (i === 0 || budget > 0.8)) u[i] = (budget * k) / g.unit(i).upkeep; else spare += k; u[0] += (budget * spare) / g.unit(0).upkeep; u[0] = Math.max(1, u[0]);
    const border = own.filter((p) => w.landNb[p].some((q) => s.owner[q] !== c && s.owner[q] >= 0)); const total = Game.size(u), count = Math.max(1, Math.min(14, Math.round(Math.min(total / 4, 1 + own.length / 5)))); const spots = [C.cap]; const step = Math.max(1, Math.floor(border.length / Math.max(1, count - 1))); for (let i = 0; i < border.length && spots.length < count; i += step) if (!spots.includes(border[i])) spots.push(border[i]);
    const share = (i: number) => (i === 0 ? 1.5 : 1) / (spots.length + 0.5); spots.forEach((p, i) => { const v = u.map((x) => r1(x * share(i))) as Units; if (Game.size(v) >= 0.1) s.armies.push({ id: g.id(), c, p, u: v, m: 80, x: C.tag === 'x' ? 0 : 8, path: [] } as Army); });
    const port = own.find((p) => g.lvl(p, 2) > 0); if (port !== undefined && b.inc > 4 * Math.sqrt(s.incomeScale)) s.armies.push({ id: g.id(), c, p: port, u: [0, 0, 0, 0, r1(Math.max(1, (b.inc * 0.05 * (0.6 + C.tech[3] / 10)) / Math.sqrt(s.incomeScale) / 0.55)), 0], m: 80, x: 5, path: [] });
    C.focus = c % 2; let acc = 0, w8 = 0; for (const p of own) { s.stab[p] = r1((s.stab[p] + targetStability(g, c)) / 2); acc += s.stab[p] * s.pop[p]; w8 += s.pop[p]; } C.stab = r1(acc / w8);
  });
  g.dirtyArmies(); const I = (t: string) => ix.get(t); const pair = (a: string, b: string, f: (a: number, b: number) => void) => { const x = I(a), y = I(b); if (x !== undefined && y !== undefined && x !== y) f(x, y); };
  for (const [a, b, v] of sc.relations) pair(a, b, (x, y) => g.addOpinion(x, y, v)); for (const [a, b] of sc.alliances) pair(a, b, (x, y) => { const r = g.relw(x, y); r.al = 1; r.o = Math.max(r.o, 65); }); for (const [a, b] of sc.naps) pair(a, b, (x, y) => { const r = g.relw(x, y); r.nap = 40; r.o = Math.max(r.o, 5); });
  for (const war of sc.wars) { const a = war.a.map(I).filter((x): x is number => x !== undefined), d = war.d.map(I).filter((x): x is number => x !== undefined); if (!a.length || !d.length) continue; s.wars.push({ id: g.id(), a, d, start: 1, sa: 0, sd: 0, name: war.name }); for (const x of a) for (const y of d) { const r = g.relw(x, y); r.o = -90; delete r.al; } }
  for (const [p, c] of sc.occ ?? []) if (g.hostile(s.owner[p], c)) { s.ctrl[p] = c; for (const a of s.armies) if (a.p === p && a.c !== c) a.p = countries[a.c].cap; }
  g.dirtyMap(); g.dirtyArmies(); g.dirtyWars(); g.log('system', `Początek rozgrywki: ${sc.name}`, countries.map((_, i) => i).filter((i) => countries[i].human)); return g;
}
/** Odtworzenie obiektu gry z zapisanego stanu. */
export function loadGame(world: World, sc: Scenario, s: GameState): Game { registerScript(sc.id, sc.script); return new Game(world.withCanals(sc.start[0]), s); }
