import type { Army, Offer, Terms, War } from '../types.ts';
import { Game } from '../engine/game.ts';
import { balance, buildCost, mpMax, recruitCap, unitCost } from '../economy/economy.ts';
import { applyCommand, canDeclare, mergeArmies } from '../engine/commands.ts';
import { acceptOffer, declareWar, evaluate, hasCB, joinWar, provValue, rejectOffer, termsCost, warScore } from '../diplomacy/diplomacy.ts';
import { combatPower, odds } from '../battles/battle.ts';
import { armySpeed, canEmbark, findPath, hopCost } from '../map/path.ts';
import { HOP_COAST, HOP_STRAIT } from '../map/world.ts';
import { Heap } from '../engine/util.ts';

/** Etap 5 tury: decyzje wszystkich panstw komputerowych. */
export function aiTurn(g: Game, only?: number[]) {
  const s = g.s; const list = only ?? s.countries.map((_, i) => i).filter((i) => s.countries[i].alive && !s.countries[i].human);
  answerOffers(g); const pow = s.countries.map((c, i) => (c.alive ? g.landPower(i) : 0));
  for (const c of list) { const C = s.countries[c]; if (!C.alive || !g.ownedBy(c).length) continue; const war = g.atWar(c); economy(g, c, war, pow); if ((s.turn + c) % 4 === 0) relations(g, c, war, pow); if (war) { peaceTalks(g, c); if (!C.alive) continue; } else ambitions(g, c, pow); military(g, c, war); }
}

function answerOffers(g: Game) {
  for (const o of [...g.s.offers]) { const M = g.ctry(o.to); if (M.human || !g.s.offers.includes(o)) continue; g.s.offers = g.s.offers.filter((x) => x !== o); if (!M.alive || !g.ctry(o.from).alive) continue; if (evaluate(g, o).score >= 0 && valid(g, o)) acceptOffer(g, o); else rejectOffer(g, o); }
}
const valid = (g: Game, o: Offer) => (o.terms.give ?? []).every((p) => g.s.owner[p] === o.from) && (o.terms.take ?? []).every((p) => g.s.owner[p] === o.to) && !((o.terms.gold ?? 0) > g.ctry(o.from).gold);
/** Oferta AI: do AI rozstrzygana od razu, do gracza trafia jako propozycja. */
function propose(g: Game, from: number, to: number, kind: Offer['kind'], terms: Terms = {}): boolean {
  const o: Offer = { id: g.id(), from, to, kind, terms, turn: g.s.turn }; if (g.ctry(to).human) { if (!g.s.offers.some((x) => x.from === from && x.to === to && x.kind === kind)) { g.s.offers.push(o); if (kind === 'ultimatum') g.log('diplo', `${g.ctry(from).name} stawia ultimatum: ${g.ctry(to).name}`, [from, to]); } return false; }
  if (kind === 'ultimatum') g.log('diplo', `${g.ctry(from).name} stawia ultimatum: ${g.ctry(to).name}`, [from, to]); if (evaluate(g, o).score >= 0) { acceptOffer(g, o); return true; } if (kind === 'ultimatum') rejectOffer(g, o); return false;
}

// ---------- gospodarka ----------
function economy(g: Game, c: number, war: boolean, pow: number[]) {
  const s = g.s, C = g.ctry(c), own = g.ownedBy(c);
  if ((s.turn + c) % 3 === 0) {
    const b = balance(g, c); C.budget.tax = C.stab < 38 ? 38 : C.stab < 50 ? 48 : war ? 62 : 54; const poor = C.gold < b.inc && b.net < 0; C.budget.welfare = C.stab < 42 ? 18 : C.stab < 55 ? 9 : 3; C.budget.research = poor ? 4 : war ? 8 : 15; C.budget.invest = poor ? 0 : war ? 4 : 14;
    if (war && C.stab < 30) C.budget.welfare = 24; if (own.length > 1) for (const p of own) { if (s.stab[p] < 26 && s.ctrl[p] === c) s.policy[p] = 2; else if (s.policy[p] === 2 && s.stab[p] > 46) delete s.policy[p]; }
  }
  const inc = Math.max(0.5, C.last.inc), up = C.last.army;
  let threat = 0; for (const n of g.warNeighbours(c)) if (!g.allied(c, n)) threat = Math.max(threat, pow[n] * (g.hostile(c, n) ? 1.6 : g.opinion(c, n) < -20 || C.ai?.target === n ? 1 : 0.55)); if (war) for (const e of g.enemiesOf(c)) threat = Math.max(threat, pow[e] * 1.2);
  const want = Math.max(2 + own.length * 0.5, threat); const cap = inc * (war ? 0.7 : 0.36) * (0.8 + 0.25 * C.agg) + Math.max(0, C.gold) / (war ? 12 : 45);
  if (pow[c] < want * 1.15 && up < cap && C.gold > inc * (war ? 0.2 : 0.8) && C.mp > 1) recruit(g, c, war, cap - up);
  else if (C.gold < 0 && up > inc * 0.4) { const l = g.armiesOf(c).filter((a) => a.p < g.w.land).sort((a, b) => Game.size(a.u) - Game.size(b.u)); if (l.length > 1 && !war) applyCommand(g, c, { t: 'disband', a: l[0].id }); else if (l[0]) l[0].u = l[0].u.map((v) => Math.round(v * 80) / 100) as Army['u']; }
  // budowa
  const active = s.build.reduce((a, b) => a + (b.c === c ? 1 : 0), 0); if (active >= 1 + Math.floor(own.length / 10) + Math.min(12, Math.floor(C.gold / (inc * 8 + 1))) || C.gold < inc * (war ? 7 : 2.4) + 15) return;
  let best: [number, number, number] | null = null; for (let k = 0; k < 9; k++) { const p = own[Math.floor(g.rnd() * own.length)]; if (s.ctrl[p] !== c || s.build.some((b) => b.p === p)) continue; const popM = s.pop[p] / 1e6; const nb = g.w.landNb[p]; const border = nb.some((q) => s.owner[q] >= 0 && s.owner[q] !== c && !g.allied(c, s.owner[q])); const opt: [number, number][] = [[1, 5 + popM * 3.2 * (s.dev[p] / 50)], [4, 3.4 + popM * 1.2], [0, 2 + popM * 1.4 * (s.dev[p] < 40 ? 1.4 : 0.7)], [2, g.w.coastal[p] ? 4.2 + (s.dev[p] / 60) * 2 - (own.length > 60 ? 1 : 0) : 0], [3, C.cap === p ? 5 : popM * 0.8], [5, s.stab[p] < 45 ? 6 : own.length > 25 ? 3 : 1], [6, border ? 2.5 + (threat > pow[c] ? 5 : 0) + (C.cap === p ? 2 : 0) : 0]]; for (const [b, v] of opt) { const l = g.lvl(p, b); if (l >= 4) continue; const sc = v / buildCost(g, p, b) / (1 + l * 0.5); if (!best || sc > best[2]) best = [p, b, sc]; } }
  if (best && C.gold > inc * 14) for (const p of own) { if (s.build.length > 400 || C.gold < inc * 12) break; if (g.lvl(p, 1) < 3 && s.ctrl[p] === c && s.pop[p] > 4e5 && g.rnd() < 0.08) applyCommand(g, c, { t: "build", p, b: 1 }); }
  if (best && C.gold > buildCost(g, best[0], best[1]) + inc * 0.6) applyCommand(g, c, { t: 'build', p: best[0], b: best[1] });
}

function recruit(g: Game, c: number, war: boolean, room: number) {
  const s = g.s, C = g.ctry(c), own = g.ownedBy(c); let p = C.cap; const good = (q: number) => s.owner[q] === c && s.ctrl[q] === c && !g.armiesAt(q).some((a) => g.hostile(a.c, c));
  if (!good(p) || g.rnd() < 0.6) { let bs = -1, bp = -1; for (let k = 0; k < 14; k++) { const q = own[Math.floor(g.rnd() * own.length)]; if (!good(q)) continue; const front = g.w.landNb[q].some((x) => s.ctrl[x] >= 0 && g.hostile(c, s.ctrl[x])); const v = recruitCap(g, q) * (s.core[q] === c ? 1 : 0.4) * (front ? 0.7 : 1); if (v > bs) { bs = v; bp = q; } } if (bp >= 0) p = bp; } if (!good(p)) return;
  // proporcje rodzajow broni
  const have = [0, 0, 0, 0, 0, 0]; for (const a of g.armiesOf(c)) a.u.forEach((v, i) => { have[i] += v; }); const t = have[0] + have[1] + have[2] + have[3] + have[5] + 0.1; const rich = C.last.inc > 12 * Math.sqrt(s.incomeScale); const mix = [0.62, rich ? 0.16 : 0.06, 0.14, rich ? 0.06 : 0.02, 0, rich ? 0.08 : 0]; let u = 0, gap = -1; for (const i of [0, 1, 2, 3, 5]) { if (!g.unlocked(c, i)) continue; const d = mix[i] - have[i] / t; if (d > gap) { gap = d; u = i; } }
  if (rich && !war && have[4] < C.last.inc * 0.05 + 1 && g.rnd() < 0.3) { const port = own.find((q) => g.lvl(q, 2) > 0 && good(q)); if (port !== undefined) { p = port; u = 4; } }
  const q = s.recruit.reduce((a, r) => a + (r.p === p ? r.n : 0), 0); const n = Math.floor(Math.min(recruitCap(g, p) - q, (C.gold * (war ? 0.75 : 0.45)) / unitCost(g, u, p), C.mp / g.unit(u).mp, room / g.unit(u).upkeep + 1)); if (n >= 1) applyCommand(g, c, { t: 'recruit', p, u, n });
}

// ---------- dyplomacja ----------
function relations(g: Game, c: number, war: boolean, pow: number[]) {
  const s = g.s, C = g.ctry(c), nb = g.warNeighbours(c).filter((x) => g.ctry(x).alive && !g.hostile(c, x)); const allies = g.allies(c);
  let danger = -1, dv = pow[c] * 1.15 + 3; for (const n of nb) if (!g.allied(c, n) && !g.hasNap(c, n)) { const v = pow[n] * (g.opinion(c, n) < 0 ? 1.3 : 0.9) + g.ctry(n).infamy; if (v > dv) { dv = v; danger = n; } }
  // poprawiaj relacje z grozniejszym sasiadem i potencjalnym sojusznikiem
  const want = new Set<number>(); if (danger >= 0 && C.agg < 1.6) want.add(danger); let bestAlly = -1, bv = 0; const pool = new Set<number>(nb); if (danger >= 0) for (const x of g.warNeighbours(danger)) if (x !== c && !g.hostile(c, x)) pool.add(x); for (const a of allies) pool.delete(a); if (C.ai?.target !== undefined) pool.delete(C.ai.target); pool.delete(danger);
  for (const x of pool) { const v = pow[x] * 0.4 + g.opinion(c, x) * 0.5 + 12 - g.ctry(x).infamy; if (v > bv && g.ctry(x).alive) { bv = v; bestAlly = x; } } if (bestAlly >= 0 && allies.length < 2) want.add(bestAlly); C.improve = [...want].slice(0, 2);
  if (bestAlly >= 0 && allies.length < 2 && g.opinion(c, bestAlly) > 28) propose(g, c, bestAlly, 'alliance'); if (danger >= 0 && !g.hasTruce(c, danger) && g.opinion(c, danger) > -45 && g.rnd() < 0.5) propose(g, c, danger, 'nap');
  // sojusz z agresorem przestaje sie oplacac
  for (const a of allies) if (g.ctry(a).infamy > 45 && g.opinion(c, a) < 20 && !war) applyCommand(g, c, { t: 'break', what: 'alliance', c: a });
  void s;
}
function coalition(g: Game, c: number, vs: number, pow: number[]) { let v = pow[c]; for (const a of g.allies(c)) if (a !== vs && !g.allied(a, vs) && !g.hasTruce(a, vs)) v += pow[a] * 0.3; return v; }
function defenders(g: Game, t: number, vs: number, pow: number[]) { let v = pow[t] + g.ownedBy(t).length * 0.25; for (const a of g.allies(t)) if (a !== vs && !g.allied(a, vs)) v += pow[a] * 0.8; return v; }

/** Plan ekspansji: wybor celu -> narastanie napiecia -> ultimatum -> wojna. */
function ambitions(g: Game, c: number, pow: number[]) {
  const s = g.s, C = g.ctry(c); const drive = C.agg * s.aggression * (s.rules.difficulty === 'hard' ? 1.2 : s.rules.difficulty === 'easy' ? 0.75 : 1); if (drive <= 0.05) return; const ai = (C.ai ??= {});
  if (ai.target !== undefined) {
    const t = ai.target, T = g.ctry(t); const drop = () => { delete ai.target; delete ai.since; delete ai.ult; }; const ratio = coalition(g, c, t, pow) / (defenders(g, t, c, pow) + 0.5); if (!T.alive || g.allied(c, t) || g.hasNap(c, t) || g.hasTruce(c, t) || ratio < 1.15 || C.stab < 32) return drop();
    g.addOpinion(c, t, -5); const age = s.turn - (ai.since ?? s.turn);
    if (age === 3 && !hasCB(g, c, t)) { const take = borderDemand(g, c, t); if (take.length) { ai.ult = s.turn; propose(g, c, t, 'ultimatum', { take }); } return; } if (g.s.offers.some((o) => o.from === c && o.to === t && o.kind === 'ultimatum')) return;
    if (age >= 5 && (hasCB(g, c, t) || C.agg > 1.2)) { drop(); if (!canDeclare(g, c, t)) { const w = declareWar(g, c, t); for (const a of g.allies(c)) if (!g.allied(a, t) && !g.hostile(a, t)) { if (g.ctry(a).human) propose(g, c, a, 'call', { war: w.id }); else if (evaluate(g, { id: 0, from: c, to: a, kind: 'call', terms: { war: w.id }, turn: s.turn }).score >= 0) joinWar(g, w, a, true); } } } else if (age > 12) drop(); return;
  }
  if ((s.turn + c * 7) % 6 !== 0 || s.turn < 5 || C.exhaustion > 14 || C.infamy > 14 + drive * 12 || C.stab < 42 || C.gold < 0) return;
  let best = -1, bs = 0; for (const t of g.warNeighbours(c)) { if (canDeclare(g, c, t)) continue; const T = g.ctry(t); const op = g.opinion(c, t); const claims = g.ownedBy(t).some((p) => s.core[p] === c); if (op > (claims ? 40 : 12)) continue; if (pow[c] < pow[t] * 1.05 && !g.atWar(t)) continue; let ratio = coalition(g, c, t, pow) / (defenders(g, t, c, pow) + 1); if (T.human) ratio *= s.rules.difficulty === 'hard' ? 1.1 : s.rules.difficulty === 'easy' ? 0.7 : 0.95; if (g.atWar(t)) ratio *= 1.25; const need = 2.35 - Math.min(1, drive * 0.6) - (claims ? 0.35 : 0) - (op < -40 ? 0.2 : 0); if (ratio < need) continue; const v = Math.min(4, ratio) + (claims ? 2.5 : 0) - op * 0.02 + Math.min(2, T.infamy * 0.05) + Math.min(2, g.ownedBy(t).length * 0.1); if (v > bs) { bs = v; best = t; } }
  if (best >= 0 && g.rnd() < 0.25 + drive * 0.3) { ai.target = best; ai.since = s.turn; if (g.ctry(best).human) g.log('diplo', `${C.name} gromadzi wojska i wysuwa roszczenia wobec: ${g.ctry(best).name}`, [c, best]); }
}
function borderDemand(g: Game, c: number, t: number) { const l = g.ownedBy(t).filter((p) => p !== g.ctry(t).cap && (g.s.core[p] === c || g.w.landNb[p].some((q) => g.s.owner[q] === c))); l.sort((a, b) => (g.s.core[b] === c ? 1 : 0) - (g.s.core[a] === c ? 1 : 0) || provValue(g, b) - provValue(g, a)); return l.slice(0, Math.max(1, Math.min(3, Math.floor(g.ownedBy(t).length / 6)))); }

function peaceTalks(g: Game, c: number) {
  const s = g.s; for (const w of g.warsOf(c)) {
    const att = w.a.includes(c), mine = att ? w.a : w.d, foes = att ? w.d : w.a; const len = s.turn - w.start; if (len < 5 || (s.turn + c) % 3) continue; const lead = mine[0] === c;
    if (!lead) { if (g.ctry(c).exhaustion > 40 && warScore(g, w, c, foes[0]) < -20) propose(g, c, foes[0], 'peace', concession(g, w, c, foes[0])); continue; }
    for (const f of [...foes]) {
      if (!s.wars.includes(w) || !foes.includes(f)) continue; const sc = warScore(g, w, c, f), leader = f === foes[0]; const occ = g.ownedBy(f).filter((p) => mine.includes(s.ctrl[p])); const all = g.ownedBy(f).length;
      if (sc > 22 && occ.length && (sc > 55 || len > 12 || occ.length >= Math.min(6, all * 0.4)) && occ.length < all) { if (all <= 4 && sc > 60) continue; const T: Terms = { take: [] }; occ.sort((a, b) => score(b) - score(a)); function score(p: number) { return (s.core[p] === c ? 5 : 0) + (g.w.landNb[p].some((q) => s.owner[q] === c) ? 3 : 0) + provValue(g, p) * 0.2; } for (const p of occ) { T.take!.push(p); if (termsCost(g, c, f, T) > sc * 0.85) { T.take!.pop(); break; } } if (T.take!.length && propose(g, c, f, 'peace', T)) { if (leader) break; } }
      else if (leader && sc < -28) propose(g, c, f, 'peace', concession(g, w, c, f)); else if (leader && Math.abs(sc) < 14 && len > 18) propose(g, c, f, 'peace');
    }
  }
}
function concession(g: Game, w: War, c: number, f: number): Terms { const foes = w.a.includes(c) ? w.d : w.a; const sc = -warScore(g, w, c, f); const lost = g.ownedBy(c).filter((p) => foes.includes(g.s.ctrl[p]) && p !== g.ctry(c).cap).sort((a, b) => provValue(g, a) - provValue(g, b)); const T: Terms = { give: [] }; const tv = g.ownedBy(c).reduce((a, p) => a + provValue(g, p), 1); let v = 0; for (const p of lost) { if (v > sc * 0.55) break; T.give!.push(p); v += (provValue(g, p) / tv) * 100; } if (!T.give!.length) delete T.give; return T; }

// ---------- wojsko ----------
const D = new Float64Array(8192), V = new Int32Array(8192), PREV = new Int32Array(8192); let stamp = 0;
interface Goal { to: number; score: number }
/** Ograniczone wyszukiwanie: najlepszy cel w zasiegu armii. */
function search(g: Game, a: Army, range: number, value: (p: number, d: number, landing: boolean) => number): Goal | null {
  const w = g.w; stamp++; const h = new Heap(); D[a.p] = 0; V[a.p] = stamp; PREV[a.p] = -1; h.push(0, a.p); const done = new Set<number>(); let best: Goal | null = null; const embark = canEmbark(g, a, a.p); let n = 0;
  while (h.size && n < 620) { const u = h.pop(); if (done.has(u)) continue; done.add(u); n++; const pv = PREV[u]; const landing = pv >= w.land && u < w.land; if (u !== a.p) { const v = value(u, D[u], landing); if (v > 0 && (!best || v > best.score)) best = { to: u, score: v }; if (u < w.land && g.enter(a.c, u) === 2) continue; }
    for (const l of w.links[u]) { if (done.has(l.to)) continue; const e = g.enter(a.c, l.to); if (!e) continue; if (l.k === HOP_COAST && u < w.land && !(u === a.p ? embark : g.lvl(u, 2) > 0)) continue; const nd = D[u] + hopCost(g, a.c, u, l.to, l.km, l.k) + (l.k === HOP_COAST || l.k === HOP_STRAIT ? 140 : 0); if (nd > range) continue; if (V[l.to] !== stamp || nd < D[l.to]) { V[l.to] = stamp; D[l.to] = nd; PREV[l.to] = u; h.push(nd, l.to); } } }
  if (best) { const path: number[] = []; for (let u = best.to; u !== a.p && u >= 0; u = PREV[u]) path.push(u); a.path = path.reverse(); } return best;
}

function military(g: Game, c: number, war: boolean) {
  const s = g.s, C = g.ctry(c); if (!war && (s.turn + c) % 3) return; let list = g.armiesOf(c).slice(); if (!list.length) return;
  // laczenie oddzialow w jednej prowincji
  const at = new Map<number, Army[]>(); for (const a of list) { const k = (Game.land(a.u) + a.u[5] < 0.05 ? 1 : 0) * 1e5 + a.p; const l = at.get(k); if (l) l.push(a); else at.set(k, [a]); } for (const l of at.values()) if (l.length > 1 && l.reduce((x, a) => x + Game.size(a.u), 0) < 70) mergeArmies(g, l); list = g.armiesOf(c).slice().sort((a, b) => Game.size(b.u) - Game.size(a.u));
  const claimed = new Map<number, number>(); const own = g.ownedBy(c); const avg = Math.max(2.5, list.reduce((x, a) => x + Game.land(a.u), 0) / Math.max(1, Math.min(list.length, 3 + own.length / 6))); let seaPlans = 0; const enemies = war ? g.enemiesOf(c) : [];
  // wojsko wewnatrz duzego panstwa dzielimy, gdy jedna armia jest za wielka
  if (war && list[0] && Game.land(list[0].u) > 16 && list.length < 2 + own.length / 8 && list[0].p < g.w.land) { const u = list[0].u.map((v) => Math.round(v * 50) / 100) as Army['u']; applyCommand(g, c, { t: 'split', a: list[0].id, u }); }
  for (const a of list) {
    const land = Game.land(a.u); if (land + a.u[5] < 0.05) { navy(g, a, war, enemies); continue; } const sp = armySpeed(g, a);
    if (war) {
      if (s.siege[a.p]?.[0] === c && !g.armiesAt(a.p).some((x) => g.hostile(x.c, c))) { a.path = []; continue; } if (a.m < 38 && a.p < g.w.land && s.ctrl[a.p] === c) { a.path = []; continue; }
      const goal = search(g, a, sp * 7, (p, d, landing) => {
        if (p >= g.w.land) return 0; const o = s.ctrl[p]; const foe = g.armiesAt(p).some((x) => g.hostile(c, x.c)); const hostile = o >= 0 && g.hostile(c, o); if (!hostile && !foe && o >= 0) return 0; const r = odds(g, [a], p, landing); if (r < (foe && !hostile ? 0.95 : 1.15)) return 0; let v = 2 + provValue(g, p); if (s.owner[p] === c) v += 6; if (foe) v += s.owner[p] === c ? 9 : 2; if (hostile && g.ctry(o).cap === p) v += 9; if (o < 0) v *= 0.25; if (s.core[p] === c) v += 3; if (landing) v *= 0.6; return v / (1 + d / sp + (claimed.get(p) ?? 0) * 1.6); });
      if (goal) { claimed.set(goal.to, (claimed.get(goal.to) ?? 0) + 1); continue; }
      a.path = []; // brak celu: dolacz do wiekszej armii albo idz na front
      const big = list.find((b) => b !== a && Game.land(b.u) >= land && b.p < g.w.land); if (land < avg && big && big.p !== a.p) { const r = findPath(g, a, big.p, sp * 14); if (typeof r !== 'string') { a.path = r.path; continue; } }
      if (land >= 3 && seaPlans < 2 && C.last.inc > 3) { seaPlans++; if (overseas(g, a, enemies)) continue; } if (g.enter(c, a.p) !== 1 || a.p >= g.w.land) goHome(g, a);
    } else {
      if (a.path.length) continue; if (a.p >= g.w.land || s.ctrl[a.p] !== c) { goHome(g, a); continue; }
      const goal = search(g, a, sp * 6, (p, d, landing) => { if (p >= g.w.land) return 0; const o = s.ctrl[p]; if (o < 0) return odds(g, [a], p, landing) > 1.5 && C.agg > 0.2 ? (1 + provValue(g, p)) / (1 + d / sp + (claimed.get(p) ?? 0) * 3) : 0; if (o !== c) return 0; let t = 0; for (const q of g.w.landNb[p]) { const x = s.ctrl[q]; if (x >= 0 && x !== c && !g.allied(x, c)) t = Math.max(t, (C.ai?.target === x ? 6 : 1) * (1 - g.opinion(c, x) / 100)); } if (!t) return 0; const here = g.armiesAt(p).filter((x) => x.c === c).length + (claimed.get(p) ?? 0); return (0.35 * t) / (1 + d / sp / 2 + here * 2.5); });
      if (goal) { claimed.set(goal.to, (claimed.get(goal.to) ?? 0) + 1); const cur = g.w.landNb[a.p].some((q) => s.ctrl[q] >= 0 && s.ctrl[q] !== c); if (cur && s.ctrl[goal.to] === c && goal.score < 0.6) a.path = []; }
    }
  }
}
function goHome(g: Game, a: Army) { let b = -1, d = Infinity; for (const p of g.heldBy(a.c)) { const k = g.w.dist(a.p, p); if (k < d) { d = k; b = p; } } if (b >= 0 && b !== a.p) { const r = findPath(g, a, b); if (typeof r !== 'string') a.path = r.path; } }
/** Desant: najblizsza slabo broniona prowincja nadbrzezna wroga. */
function overseas(g: Game, a: Army, enemies: number[]) {
  let from = a.p; if (!canEmbark(g, a, a.p)) { let d = Infinity; from = -1; for (const p of g.heldBy(a.c)) if (g.lvl(p, 2) > 0) { const k = g.w.dist(a.p, p); if (k < d) { d = k; from = p; } } if (from < 0) return false; }
  let best = -1, bd = Infinity; for (const e of enemies) for (const p of g.heldBy(e)) { if (!g.w.coastal[p]) continue; const d = g.w.dist(from, p) + (g.s.owner[p] === a.c ? -800 : 0); if (d < bd && odds(g, [a], p, true) > 1.25) { bd = d; best = p; } } if (best < 0 || bd > 6500) return false; const r = findPath(g, a, best, 9000); if (typeof r === 'string') return false; a.path = r.path; return true;
}
function navy(g: Game, a: Army, war: boolean, enemies: number[]) {
  if (!war) { if (a.p >= g.w.land && !a.path.length) goHome(g, a); return; } const set = new Set(enemies); const mine = combatPower(g, a, g.w.land, false, false);
  search(g, a, armySpeed(g, a) * 5, (p, d) => { if (p < g.w.land) return 0; let foe = 0, seen = false; for (const x of g.armiesAt(p)) if (set.has(x.c)) { seen = true; foe += combatPower(g, x, p, true, false); } if (seen) return mine > foe * 1.1 ? 8 / (1 + d / 200) : 0; return g.w.links[p].some((l) => l.to < g.w.land && set.has(g.s.ctrl[l.to])) ? 1 / (1 + d / 400) : 0; });
}
void mpMax;
