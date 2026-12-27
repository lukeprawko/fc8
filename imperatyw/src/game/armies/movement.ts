import type { Army, Units } from '../types.ts';
import { Game } from '../engine/game.ts';
import { battle, retreat } from '../battles/battle.ts';
import { armySpeed, canEmbark, hopCost } from '../map/path.ts';
import { HOP_COAST, HOP_STRAIT } from '../map/world.ts';
import { annexInfamy, checkDead } from '../diplomacy/diplomacy.ts';
import { clamp, r2 } from '../engine/util.ts';

const alive = (a: Army) => Game.size(a.u) >= 0.1;
/** Wymagana sila oblezenia prowincji. */
export const siegeNeed = (g: Game, p: number) => g.garrison(p) * 0.5 + g.lvl(p, 6) * 7;
export function siegePower(g: Game, l: Army[]) { let v = 0; for (const a of l) for (let i = 0; i < 6; i++) v += a.u[i] * g.unit(i).siege; return Math.min(v, 14) + Math.sqrt(Math.max(0, v - 14)); }

/** Etapy 1-2 tury: ruch w podkrokach i natychmiastowe rozstrzyganie bitew. */
export function movementTurn(g: Game) {
  const s = g.s, budget = new Map<number, number>(), moved = new Set<number>(), fought = new Set<number>();
  for (const a of s.armies) budget.set(a.id, armySpeed(g, a));
  for (let step = 0; step < 6; step++) {
    const groups = new Map<string, Army[]>();
    for (const a of s.armies) {
      if (!a.path.length || fought.has(a.id) || !alive(a)) continue; const to = a.path[0]; const l = g.w.links[a.p].find((x) => x.to === to); if (!l) { a.path = []; continue; }
      const e = g.enter(a.c, to); if (!e) { a.path = []; if (g.ctry(a.c).human) g.log('system', `Marsz wstrzymany: brak wstępu do ${g.w.name(to)}`, [a.c], a.p); continue; }
      if (l.k === HOP_COAST && a.p < g.w.land && !canEmbark(g, a, a.p)) { a.path = []; continue; }
      const cost = hopCost(g, a.c, a.p, to, l.km, l.k), left = budget.get(a.id)!; if (moved.has(a.id) && cost > left) continue; if (step && !moved.has(a.id)) continue;
      const k = `${to}:${a.c}`; const arr = groups.get(k); if (arr) arr.push(a); else groups.set(k, [a]);
    }
    if (!groups.size) break; const keys = [...groups.keys()]; for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(g.rnd() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
    for (const k of keys) {
      const L = groups.get(k)!.filter((a) => alive(a) && !fought.has(a.id)); if (!L.length) continue; const to = +k.split(':')[0], c = L[0].c; const foes = g.armiesAt(to).filter((x) => g.hostile(c, x.c) && alive(x)); let pass = true;
      if (foes.length) {
        const from = L[0].p, hk = g.w.links[from].find((x) => x.to === to)!.k; const landing = to < g.w.land && (hk === HOP_COAST || hk === HOP_STRAIT); const dc = foes[0].c; const res = battle(g, L, foes, to, landing); for (const a of L) fought.add(a.id);
        const w = g.warBetween(c, dc); if (w) { const ka = res.lossD, kd = res.lossA; if (w.a.includes(c)) { w.sa = r2(w.sa + ka); w.sd = r2(w.sd + kd); } else { w.sd = r2(w.sd + ka); w.sa = r2(w.sa + kd); } }
        g.ctry(c).exhaustion += res.lossA * 0.05; g.ctry(dc).exhaustion += res.lossD * 0.05;
        g.log('battle', `Bitwa: ${g.w.name(to)}. ${g.ctry(res.attackerWon ? c : dc).name} zwycięża ${g.ctry(res.attackerWon ? dc : c).name}. Straty ${res.lossA.toFixed(1)} : ${res.lossD.toFixed(1)} tys.`, [c, dc], to);
        if (res.attackerWon) { for (const f of foes) { fought.add(f.id); if (alive(f)) retreat(g, f, to); } } else { pass = false; for (const a of L) { a.path = []; if (!alive(a)) a.u = [0, 0, 0, 0, 0, 0]; } if (from >= g.w.land) for (const a of L) a.path = []; }
      }
      if (pass) for (const a of L) { if (!alive(a)) continue; const l = g.w.links[a.p].find((x) => x.to === to)!; budget.set(a.id, budget.get(a.id)! - hopCost(g, c, a.p, to, l.km, l.k)); a.p = to; a.path.shift(); moved.add(a.id); if (to < g.w.land && g.enter(c, to) === 2) { a.path = []; fought.add(a.id); } }
      g.dirtyArmies();
    }
    s.armies = s.armies.filter(alive); g.dirtyArmies();
  }
  sieges(g);
  // morale i doswiadczenie
  for (const a of s.armies) { const rest = !moved.has(a.id) && !fought.has(a.id), friendly = a.p < g.w.land && (s.ctrl[a.p] === a.c || g.allied(a.c, s.ctrl[a.p])); const C = g.ctry(a.c); a.m = r2(clamp(a.m + (rest ? (friendly ? 14 : 6) : friendly ? 5 : -1) - (C.gold < 0 ? 8 : 0), 5, 70 + C.stab * 0.3)); if (a.p >= g.w.land && Game.land(a.u) > 0 && !g.w.ocean[a.p]) a.m = r2(Math.max(20, a.m - 2)); }
}

function sieges(g: Game) {
  const s = g.s; const at = new Map<number, Army[]>(); for (const a of s.armies) if (a.p < g.w.land && s.ctrl[a.p] !== a.c) { const o = s.ctrl[a.p]; if (o >= 0 && !g.hostile(a.c, o)) continue; if (Game.land(a.u) < 0.1) continue; const l = at.get(a.p); if (l) l.push(a); else at.set(a.p, [a]); }
  for (const k of Object.keys(s.siege)) if (!at.has(+k)) delete s.siege[+k];
  for (const [p, L] of at) {
    if (g.armiesAt(p).some((x) => g.hostile(L[0].c, x.c))) continue; const byC = new Map<number, number>(); for (const a of L) byC.set(a.c, (byC.get(a.c) ?? 0) + Game.land(a.u)); const c = [...byC].sort((a, b) => b[1] - a[1])[0][0]; const need = siegeNeed(g, p), prev = s.siege[p]?.[0] === c ? s.siege[p][1] : 0; const prog = prev + siegePower(g, L);
    const drain = clamp((g.garrison(p) * 0.09) / Math.max(1, L.reduce((x, a) => x + Game.land(a.u), 0)), 0.002, 0.18); for (const a of L) { a.u = a.u.map((v, i) => (i === 4 ? v : r2(v * (1 - drain)))) as Units; }
    if (prog < need) { s.siege[p] = [c, r2(prog)]; continue; } delete s.siege[p]; const o = s.owner[p];
    if (o < 0) { s.core[p] = s.core[p] < 0 ? c : s.core[p]; g.transfer(p, c); s.stab[p] = 40; g.ctry(c).infamy += 0.15; if (g.ctry(c).human) g.log('conquest', `${g.ctry(c).name} zajmuje ziemie: ${g.w.name(p)}`, [c], p); continue; }
    // wyzwolenie ziem sojusznika oddaje je wlascicielowi
    const was = s.ctrl[p]; if (g.allied(c, o) || o === c || s.wars.some((w) => (w.a.includes(c) && w.a.includes(o)) || (w.d.includes(c) && w.d.includes(o)))) s.ctrl[p] = o; else s.ctrl[p] = c; g.dirtyMap(); s.stab[p] = Math.max(0, s.stab[p] - 8); s.bld[p] = s.bld[p]; s.build = s.build.filter((b) => b.p !== p); s.recruit = s.recruit.filter((r) => r.p !== p);
    g.log('conquest', s.ctrl[p] === o ? `Wyzwolono: ${g.w.name(p)} (${g.ctry(o).name})` : `${g.ctry(c).name} zdobywa: ${g.w.name(p)} (${g.ctry(o).name})`, [c, was, o].filter((v, i, a) => a.indexOf(v) === i), p);
  }
  void annexInfamy; void checkDead; s.armies = s.armies.filter(alive); g.dirtyArmies();
}

/** Dostarczenie zrekrutowanych oddzialow. */
export function recruitTurn(g: Game) {
  const s = g.s, rest = []; for (const r of s.recruit) { if (s.owner[r.p] !== r.c || !g.ctry(r.c).alive) continue; if (s.ctrl[r.p] !== r.c) { rest.push(r); continue; } if (--r.left > 0) { rest.push(r); continue; } const host = g.armiesAt(r.p).find((a) => a.c === r.c && !a.path.length); if (host) { const n = Game.size(host.u); host.u[r.u] = r2(host.u[r.u] + r.n); host.x = r2((host.x * n) / (n + r.n)); host.m = r2((host.m * n + 65 * r.n) / (n + r.n)); } else { const u: Units = [0, 0, 0, 0, 0, 0]; u[r.u] = r.n; s.armies.push({ id: g.id(), c: r.c, p: r.p, u, m: 65, x: 0, path: [] }); g.dirtyArmies(); } } s.recruit = rest;
}
