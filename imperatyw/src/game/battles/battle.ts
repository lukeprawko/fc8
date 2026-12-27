import type { Army, Units } from '../types.ts';
import { Game } from '../engine/game.ts';
import { clamp, r2 } from '../engine/util.ts';

const loss = (a: Army, f: number) => { for (let i = 0; i < 6; i++) if (a.u[i]) { const w = i === 4 ? 0.7 : i === 2 || i === 5 ? 0.75 : 1; a.u[i] = r2(Math.max(0, a.u[i] * (1 - f * w))); if (a.u[i] < 0.05) a.u[i] = 0; } };
const total = (l: Army[]) => l.reduce((s, a) => s + Game.size(a.u), 0);
export interface BattleResult { attackerWon: boolean; lossA: number; lossD: number }

/** Sila armii w danej sytuacji (teren, morale, doswiadczenie, broń polaczona). */
export function combatPower(g: Game, a: Army, p: number, def: boolean, landing: boolean) {
  const t = g.ctry(a.c).tech, f = (0.45 + 0.55 * (a.m / 100)) * (1 + a.x * 0.004);
  if (p >= g.w.land) return (a.u[4] * g.unit(4).atk + a.u[5] * 1.8 + 0.02 * Game.land(a.u)) * (1 + 0.07 * t[3]) * f;
  const ter = g.terrain(p); let v = 0; const kinds = a.u.filter((n, i) => i !== 4 && n > 0.5).length;
  for (let i = 0; i < 6; i++) { if (i === 4 || !a.u[i]) continue; const d = g.unit(i); let k = a.u[i] * (def ? d.def : d.atk); if (i === 1) k *= ter.tank; if (i === 3 && ter.def > 1.15) k *= 1.25; if (landing) k *= i === 3 ? 0.9 : 0.6; if (i === 5) k *= 1 + 0.07 * t[3]; v += k; }
  if (def) v *= ter.def * (1 + 0.12 * g.lvl(p, 6)); return v * f * (1 + 0.05 * t[1]) * (1 + 0.05 * Math.max(0, kinds - 1));
}

/** Bitwa rozgrywana w calosci w jednej turze; przegrany wycofuje sie lub zostaje rozbity. */
export function battle(g: Game, att: Army[], def: Army[], p: number, landing: boolean): BattleResult {
  const a0 = total(att), d0 = total(def); let round = 0; const mor = (l: Army[]) => { const t = total(l); return t ? l.reduce((s, a) => s + a.m * Game.size(a.u), 0) / t : 0; };
  while (round++ < 9) {
    const pa = att.reduce((s, a) => s + combatPower(g, a, p, false, landing), 0) * (0.85 + 0.3 * g.rnd()), pd = def.reduce((s, a) => s + combatPower(g, a, p, true, false), 0) * (0.85 + 0.3 * g.rnd());
    const sa = total(att), sd = total(def); if (sa < 0.1 || sd < 0.1) break;
    const fa = clamp((pd / sa) * 0.045, 0.004, 0.4), fd = clamp((pa / sd) * 0.045, 0.004, 0.4);
    const q = pa / Math.max(0.001, pa + pd);
    for (const a of att) { loss(a, fa); a.m = r2(clamp(a.m - 26 * (1 - q) - 2, 0, 100)); } for (const a of def) { loss(a, fd); a.m = r2(clamp(a.m - 26 * q - 2, 0, 100)); }
    if (mor(att) < 18 || mor(def) < 18 || total(att) < 0.1 || total(def) < 0.1) break;
  }
  const ma = mor(att), md = mor(def), ta = total(att), td = total(def); const attackerWon = td < 0.1 || (ta >= 0.1 && (ma > md || (ma === md && ta > td)));
  for (const a of attackerWon ? att : def) { a.x = r2(Math.min(100, a.x + 6)); a.m = r2(Math.min(100, a.m + 12)); }
  for (const a of attackerWon ? def : att) { loss(a, 0.12); a.x = r2(Math.min(100, a.x + 2)); }
  return { attackerWon, lossA: r2(a0 - total(att)), lossD: r2(d0 - total(def)) };
}

/** Odwrot do przyjaznej prowincji; brak drogi oznacza kapitulacje armii. */
export function retreat(g: Game, a: Army, from: number) {
  let best = -1, bs = -1; for (const l of g.w.links[from]) { if (g.enter(a.c, l.to) !== 1) continue; if (from >= g.w.land !== l.to >= g.w.land && !(from >= g.w.land && g.s.ctrl[l.to] === a.c)) continue; if (g.armiesAt(l.to).some((x) => g.hostile(x.c, a.c))) continue; const v = (g.s.ctrl[l.to] === a.c ? 2 : 1) + g.lvl(l.to, 6) + g.rnd() * 0.5; if (v > bs) { bs = v; best = l.to; } }
  a.path = []; a.left = undefined; if (best < 0) { a.u = [0, 0, 0, 0, 0, 0] as Units; return false; } a.p = best; a.m = Math.max(a.m, 12); g.dirtyArmies(); return true;
}
/** Prognoza dla interfejsu i AI: stosunek sil atak/obrona. */
export function odds(g: Game, att: Army[], p: number, landing = false) {
  const pa = att.reduce((s, a) => s + combatPower(g, a, p, false, landing), 0); const c = att[0]?.c ?? 0; let pd = 0; for (const d of g.armiesAt(p)) if (g.hostile(c, d.c)) pd += combatPower(g, d, p, true, false);
  if (p < g.w.land && g.s.ctrl[p] !== c) pd += g.garrison(p) * (g.lvl(p, 6) ? 0.9 : 0.5); return pd < 0.01 ? 99 : pa / pd;
}
