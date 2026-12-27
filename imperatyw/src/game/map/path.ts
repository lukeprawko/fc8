import type { Army } from '../types.ts';
import { Game } from '../engine/game.ts';
import { ERA_SPEED } from '../data.ts';
import { HOP_COAST, HOP_SEA, HOP_STRAIT } from './world.ts';
import { Heap } from '../engine/util.ts';

/** Koszt przejscia w km efektywnych. */
export function hopCost(g: Game, c: number, from: number, to: number, km: number, k: number) {
  if (k === HOP_SEA) return km * (0.24 - Math.min(0.1, g.ctry(c).tech[3] * 0.006));
  if (k === HOP_COAST) return 45 + km * 0.25;
  if (k === HOP_STRAIT) return 70 + km * 0.5;
  const t = (g.terrain(from).move + g.terrain(to).move) / 2, inf = (g.lvl(from, 4) + g.lvl(to, 4)) / 2;
  return km * t * (1 - inf * 0.07);
}
export function armySpeed(g: Game, a: Army) {
  let v = 9; for (let i = 0; i < 6; i++) if (a.u[i] > 0) v = Math.min(v, g.unit(i).speed); if (v === 9) v = 1;
  return ERA_SPEED[g.s.era] * v * (1 + 0.015 * g.ctry(a.c).tech[1]);
}
/** Zaokretowanie: port w prowincji albo wlasna flota w armii / na przyleglym akwenie. */
export function canEmbark(g: Game, a: Army, from: number) {
  if (from >= g.w.land) return true; if (Game.land(a.u) + a.u[5] < 0.05) return true;
  if (g.lvl(from, 2) > 0 || a.u[4] >= Game.land(a.u) * 0.2) return true;
  return g.w.links[from].some((l) => l.to >= g.w.land && g.armiesAt(l.to).some((x) => x.c === a.c && x.u[4] > 0.5));
}

export interface Route { path: number[]; cost: number; turns: number }
/** Dijkstra po grafie ladowo-morskim. Zwraca trase bez punktu startowego albo powod niepowodzenia. */
export function findPath(g: Game, a: Army, to: number, limit = 60000): Route | string {
  if (a.p === to) return 'Armia już tam jest';
  const last = g.enter(a.c, to); const w = g.w;
  if (to >= w.n || to < 0) return 'Nieprawidłowy cel';
  if (!last) { if (to >= w.land) return `Otwarty ocean wymaga floty na poziomie ${5}`; return `Brak zgody na przemarsz: ${g.ctry(g.s.ctrl[to]).name} nie jest wrogiem ani sojusznikiem`; }
  const navyOnly = Game.land(a.u) + a.u[5] < 0.05; if (navyOnly && to < w.land && !(g.s.ctrl[to] === a.c && w.coastal[to])) return 'Flota może zawijać tylko do własnych prowincji nadbrzeżnych';
  const dist = new Float64Array(w.n).fill(Infinity), prev = new Int32Array(w.n).fill(-1); const h = new Heap(); dist[a.p] = 0; h.push(0, a.p);
  const done = new Uint8Array(w.n); let blockedSea = false;
  while (h.size) {
    const u = h.pop(); if (done[u]) continue; done[u] = 1; if (u === to) break; if (dist[u] > limit) break;
    if (u !== a.p && u < w.land && g.enter(a.c, u) === 2) continue; // przez wroga nie przechodzimy na wylot
    for (const l of w.links[u]) {
      if (done[l.to]) continue; const e = g.enter(a.c, l.to); if (!e) continue; if (e === 2 && l.to !== to) continue;
      if (navyOnly) { if (l.k !== HOP_SEA && l.k !== HOP_COAST) continue; if (l.to < w.land && l.to !== to) continue; }
      if (l.k === HOP_COAST && u < w.land && !(u === a.p ? canEmbark(g, a, u) : g.lvl(u, 2) > 0 || a.u[4] >= Game.land(a.u) * 0.2)) { blockedSea = true; continue; }
      const nd = dist[u] + hopCost(g, a.c, u, l.to, l.km, l.k); if (nd < dist[l.to]) { dist[l.to] = nd; prev[l.to] = u; h.push(nd, l.to); }
    }
  }
  if (!isFinite(dist[to])) return blockedSea ? 'Brak drogi lądowej, a do zaokrętowania potrzebny jest port lub flota' : 'Cel jest nieosiągalny: brak połączenia';
  const path: number[] = []; for (let u = to; u !== a.p; u = prev[u]) path.push(u); path.reverse();
  return { path, cost: dist[to], turns: estimateTurns(g, a, path) };
}
export function estimateTurns(g: Game, a: Army, path: number[]) {
  const sp = armySpeed(g, a); let turns = 1, left = sp, u = a.p, first = true;
  for (const v of path) { const l = g.w.links[u].find((x) => x.to === v); const c = l ? hopCost(g, a.c, u, v, l.km, l.k) : 100; if (c > left && !first) { turns++; left = sp; } left -= c; first = false; u = v; if (left <= 0 && v !== path[path.length - 1]) { turns++; left = sp; first = true; } }
  return turns;
}
/** Prowincje osiagalne w jednej turze - podswietlane po wybraniu armii. */
export function reachable(g: Game, a: Army): Map<number, number> {
  const out = new Map<number, number>(), h = new Heap(), best = new Map<number, number>([[a.p, 0]]); h.push(0, a.p); const sp = armySpeed(g, a); const w = g.w;
  const navyOnly = Game.land(a.u) + a.u[5] < 0.05;
  while (h.size) {
    const u = h.pop(), d = best.get(u)!; if (out.has(u)) continue; out.set(u, u === a.p ? 1 : g.enter(a.c, u)); if (u !== a.p && u < w.land && g.enter(a.c, u) === 2) continue; if (d >= sp) continue;
    for (const l of w.links[u]) { const e = g.enter(a.c, l.to); if (!e || out.has(l.to)) continue; if (navyOnly && (l.k !== HOP_SEA && l.k !== HOP_COAST || (l.to < w.land && g.s.ctrl[l.to] !== a.c))) continue; if (l.k === HOP_COAST && u < w.land && !(u === a.p ? canEmbark(g, a, u) : g.lvl(u, 2) > 0)) continue; const nd = d + hopCost(g, a.c, u, l.to, l.km, l.k); if (u !== a.p && nd > sp) continue; if (nd < (best.get(l.to) ?? Infinity)) { best.set(l.to, nd); h.push(nd, l.to); } }
  }
  out.delete(a.p); return out;
}
