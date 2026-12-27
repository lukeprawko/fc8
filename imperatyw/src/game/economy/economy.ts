import { BUILDINGS, type Country } from '../types.ts';
import { BUILDING, MAX_TECH } from '../data.ts';
import { Game } from '../engine/game.ts';
import { clamp, r1, r2 } from '../engine/util.ts';

/** Dochod prowincji przed podzialem budzetu. */
export function provinceIncome(g: Game, p: number, owner = g.s.owner[p]) {
  if (owner < 0) return 0; const s = g.s, c = s.countries[owner];
  const base = 0.12 + (Math.pow(s.pop[p] / 1e6, 0.88) * Math.pow(s.dev[p] / 50, 1.35));
  let m = (1 + 0.04 * c.tech[0]) * (1 + 0.04 * g.lvl(p, 0) + 0.14 * g.lvl(p, 1) + 0.05 * g.lvl(p, 4)) * (0.45 + 0.0055 * s.stab[p]);
  if (s.core[p] !== owner) m *= 0.75; const pol = s.policy[p]; if (pol === 1) m *= 0.7; else if (pol === 2) m *= 0.6;
  if (s.ctrl[p] !== owner) m *= 0.1;
  const extra = 0.35 * g.lvl(p, 1) + (g.w.coastal[p] ? 0.45 * g.lvl(p, 2) * (0.5 + s.dev[p] / 100) : 0);
  return (base * m + extra) * s.incomeScale;
}
export const armyUpkeep = (g: Game, c: number) => { let v = 0; for (const a of g.armiesOf(c)) for (let i = 0; i < 6; i++) v += a.u[i] * g.unit(i).upkeep; return v * g.s.incomeScale ** 0.5; };
export const costScale = (g: Game) => Math.sqrt(g.s.incomeScale);
export const unitCost = (g: Game, u: number, p: number) => r1(g.unit(u).cost * costScale(g) * (1 - 0.05 * g.lvl(p, 3)));
export const buildCost = (g: Game, p: number, b: number) => r1(BUILDING[BUILDINGS[b]].cost * costScale(g) * (1 + 0.55 * g.lvl(p, b)));
export const recruitCap = (g: Game, p: number) => Math.max(1, Math.round(2 + Math.sqrt(g.s.pop[p] / 1e6) * 4 + 8 * g.lvl(p, 3)));
export const techCost = (c: Country, t: number) => Math.round(40 * Math.pow(1.24, c.tech[t]) + 16 * c.tech[t]);
export function mpMax(g: Game, c: number) { let v = 1; const s = g.s; for (const p of g.ownedBy(c)) if (s.ctrl[p] === c) v += (s.pop[p] / 1e6) * 5 * (s.core[p] === c ? 1 : 0.4) * (s.policy[p] === 3 ? 1.6 : 1) + 0.15; return Math.max(2, v * g.gov(c).mp); }

export interface Balance { gross: number; inc: number; army: number; admin: number; bld: number; res: number; inv: number; wel: number; trade: number; exp: number; net: number }
export function balance(g: Game, c: number): Balance {
  const s = g.s, C = s.countries[c]; let gross = 0, bld = 0, admB = 0; const own = g.ownedBy(c);
  for (const p of own) { gross += provinceIncome(g, p); const v = s.bld[p]; if (v) for (let b = 0; b < 7; b++) { const l = (v >> (3 * b)) & 7; if (l) { bld += l * BUILDING[BUILDINGS[b]].upkeep; if (b === 5) admB += l; } } }
  bld *= costScale(g); let trade = 0; for (let i = g.allies(c).length; i > 0; i--) trade += Math.min(gross, 0.02 * gross + 0.1); trade = Math.min(trade, gross * 0.12);
  let inc = gross * (0.25 + C.budget.tax * 0.015) * g.gov(c).income + trade;
  if (!C.human && s.rules.difficulty !== 'normal') inc *= s.rules.difficulty === 'hard' ? 1.25 : 0.85;
  const admin = 0.05 * Math.pow(own.length, 1.22) * Math.max(0.3, 1 - 0.04 * C.tech[2] - 0.03 * admB) * costScale(g);
  const army = armyUpkeep(g, c), res = (inc * C.budget.research) / 100, inv = (inc * C.budget.invest) / 100, wel = (inc * C.budget.welfare) / 100;
  const exp = army + admin + bld + res + inv + wel;
  return { gross, inc, army, admin, bld, res, inv, wel, trade, exp, net: inc - exp };
}

export function targetStability(g: Game, c: number) {
  const C = g.ctry(c), w = C.budget.welfare; return clamp(58 + g.gov(c).stab + C.tech[2] + w * 0.7 - (C.budget.tax - 50) * 0.55 - C.exhaustion * 0.45 * g.gov(c).war - (C.gold < 0 ? 18 : 0), 5, 95);
}
/** Etap 3 i 4 tury: gospodarka oraz ludnosc. */
export function economyTurn(g: Game) {
  const s = g.s, years = s.turnDays / 365;
  // budowy
  const rest = []; for (const b of s.build) { if (s.owner[b.p] !== b.c) continue; if (s.ctrl[b.p] !== b.c) { rest.push(b); continue; } b.left--; if (b.left > 0) rest.push(b); else { g.setLvl(b.p, b.b, Math.min(5, g.lvl(b.p, b.b) + 1)); if (b.b === 1 || b.b === 4) s.dev[b.p] = Math.min(100, s.dev[b.p] + 1.5); if (s.countries[b.c].human) g.log('econ', `Ukończono budowę: ${BUILDING[BUILDINGS[b.b]].name} (${g.w.name(b.p)})`, [b.c], b.p); } } s.build = rest;
  for (let c = 0; c < s.countries.length; c++) {
    const C = s.countries[c]; if (!C.alive) continue; const b = balance(g, c), own = g.ownedBy(c);
    C.gold = r2(C.gold + b.net); C.last = { inc: r2(b.inc), exp: r2(b.exp), army: r2(b.army), admin: r2(b.admin), bld: r2(b.bld), res: r2(b.res), inv: r2(b.inv), wel: r2(b.wel), trade: r2(b.trade) };
    C.debt = C.gold < 0 ? C.debt + 1 : 0;
    if (C.debt > 3) { // niewyplacalnosc: czesc wojsk dezerteruje
      for (const a of g.armiesOf(c)) for (let i = 0; i < 6; i++) a.u[i] = r2(a.u[i] * 0.93); if (C.debt === 4) g.log('econ', `${C.name}: skarb jest pusty, wojsko dezerteruje`, [c]);
      C.gold = Math.max(C.gold, -b.inc * 6 - 20);
    }
    // nauka
    C.rp = r2(C.rp + (Math.pow(Math.max(0, b.res), 0.72) * 1.9 + 0.35) * g.gov(c).research);
    if (C.tech[C.focus] < MAX_TECH && C.rp >= techCost(C, C.focus)) { C.rp = r2(C.rp - techCost(C, C.focus)); C.tech[C.focus]++; if (C.human) g.log('econ', `Nowy poziom technologii: ${['Gospodarka', 'Wojsko', 'Administracja', 'Flota i lotnictwo'][C.focus]} ${C.tech[C.focus]}`, [c]); if (!C.human) { const pri = g.atWar(c) ? 1 : 0; let bst = pri; for (let i = 0; i < 4; i++) if (C.tech[i] < C.tech[bst] - (i === 3 ? 3 : 0)) bst = i; C.focus = bst; } }
    // rezerwy
    const mx = mpMax(g, c); C.mp = r2(Math.min(mx, C.mp + mx * 0.035)); if (C.mp > mx) C.mp = r2(mx);
    // stabilnosc i ludnosc
    const ts = targetStability(g, c); const invPer = b.inv / Math.max(1, Math.pow(own.length, 0.75)); let acc = 0, w = 0;
    for (const p of own) {
      const pol = s.policy[p]; let t = ts - (s.core[p] === c ? 0 : 20) + 5 * g.lvl(p, 5) + (pol === 2 ? 22 : pol === 3 ? -14 : pol === 1 ? 4 : 0); if (s.ctrl[p] !== c) t -= 25; for (const q of g.w.landNb[p]) if (s.owner[q] === c && g.lvl(q, 5)) { t += 3; break; }
      const st = s.stab[p] + clamp(t - s.stab[p], -2.5, pol === 2 ? 2.4 : 1.3); s.stab[p] = r1(clamp(st, 0, 100));
      const growth = (0.012 - s.dev[p] * 0.00011) * (1 + 0.25 * g.lvl(p, 0)) * (s.stab[p] < 30 ? -0.6 : 1) - (s.ctrl[p] !== c ? 0.02 : 0); s.pop[p] = Math.max(200, Math.round(s.pop[p] * (1 + growth * years)));
      const cap = 100; const dg = (0.006 * Math.sqrt(Math.max(0, invPer)) * (pol === 1 ? 2.2 : 1) + (pol === 1 ? 0.03 : 0) + 0.004 * (g.lvl(p, 1) + g.lvl(p, 4))) * (1 - s.dev[p] / cap) * (s.stab[p] > 25 ? 1 : -1); if (dg) s.dev[p] = r2(clamp(s.dev[p] + dg, 1, cap));
      const pw = s.pop[p]; acc += s.stab[p] * pw; w += pw;
    }
    C.stab = w ? r1(acc / w) : 50; C.infamy = r2(Math.max(0, C.infamy - 0.28)); C.exhaustion = r2(clamp(C.exhaustion + (g.atWar(c) ? 0.22 : -0.9), 0, 80));
  }
}
