import type { Offer, OfferKind, Terms, War } from '../types.ts';
import { NAP_TURNS, TRUCE_TURNS } from '../data.ts';
import { Game } from '../engine/game.ts';
import { clamp, r1, r2 } from '../engine/util.ts';
import { provinceIncome } from '../economy/economy.ts';

export const provValue = (g: Game, p: number) => 1 + Math.pow(g.s.pop[p] / 1e6, 0.6) * (g.s.dev[p] / 40) * 3 + (g.s.bld[p] ? 1 : 0);
export const totalValue = (g: Game, c: number) => g.ownedBy(c).reduce((a, p) => a + provValue(g, p), 0) + 2;
export const hasCB = (g: Game, a: number, b: number) => { const r = g.rel(a, b); return !!(r?.cb && r.cb[0] === a && r.cb[1] >= g.s.turn) || g.ownedBy(b).some((p) => g.s.core[p] === a); };

// ---------- wojna ----------
export function declareWar(g: Game, a: number, b: number, quiet = false): War {
  const s = g.s, A = s.countries[a], B = s.countries[b]; const cb = hasCB(g, a, b);
  const war: War = { id: g.id(), a: [a], d: [b], start: s.turn, sa: 0, sd: 0, name: `Wojna: ${A.name} – ${B.name}` };
  s.wars.push(war); g.dirtyWars(); const r = g.relw(a, b); delete r.al; delete r.nap; delete r.acc; delete r.cb; g.addOpinion(a, b, -80);
  if (!cb) { A.infamy = r2(A.infamy + 7); A.stab = Math.max(0, A.stab - 4); }
  if (!quiet) g.log('war', `${A.name} wypowiada wojnę: ${B.name}${cb ? ' (casus belli)' : ''}`, [a, b]);
  // sojusznicy obroncy przystepuja automatycznie
  for (const c of g.allies(b)) if (c !== a && !g.allied(c, a) && !g.hostile(c, a)) joinWar(g, war, c, false);
  s.offers = s.offers.filter((o) => !((o.from === a && o.to === b) || (o.from === b && o.to === a)));
  for (const c of g.warNeighbours(b)) if (c !== a) g.addOpinion(c, a, cb ? -3 : -8);
  return war;
}
export function joinWar(g: Game, w: War, c: number, attacker: boolean) {
  const mine = attacker ? w.a : w.d, foes = attacker ? w.d : w.a; if (mine.includes(c) || foes.includes(c)) return;
  mine.push(c); g.dirtyWars(); for (const f of foes) { const r = g.relw(c, f); delete r.al; delete r.nap; delete r.acc; g.addOpinion(c, f, -50); }
  g.log('war', `${g.ctry(c).name} przystępuje do wojny po stronie: ${g.ctry(mine[0]).name}`, [c, mine[0], foes[0]]);
}
/** Wynik wojny z perspektywy `me` wobec `foe` (-100..100). */
export function warScore(g: Game, w: War, me: number, foe: number) {
  const s = g.s, att = w.a.includes(me), mine = att ? w.a : w.d, foes = att ? w.d : w.a; let won = 0, lost = 0;
  for (const p of g.ownedBy(foe)) if (mine.includes(s.ctrl[p])) won += provValue(g, p); for (const p of g.ownedBy(me)) if (foes.includes(s.ctrl[p])) lost += provValue(g, p);
  const capW = mine.includes(s.ctrl[g.ctry(foe).cap]) ? 15 : 0, capL = foes.includes(s.ctrl[g.ctry(me).cap]) ? 15 : 0;
  const bt = ((att ? 1 : -1) * (w.sa - w.sd)) / (w.sa + w.sd + 15); return r1(clamp((won / totalValue(g, foe)) * 100 - (lost / totalValue(g, me)) * 100 + bt * 25 + capW - capL, -100, 100));
}
/** Koszt zadan w punktach wyniku wojny. */
export function termsCost(g: Game, from: number, to: number, t: Terms) {
  let v = 0; for (const p of t.take ?? []) v += (provValue(g, p) / totalValue(g, to)) * 100 * (g.s.core[p] === from ? 0.6 : 1); for (const p of t.give ?? []) v -= (provValue(g, p) / totalValue(g, to)) * 100;
  const inc = Math.max(2, g.ctry(to).last.inc); if (t.gold) v -= (t.gold / inc) * 2.2; return r1(v);
}
function sendHome(g: Game, c: number, others: number[]) {
  for (const a of g.armiesOf(c)) { if (a.p >= g.w.land || g.enter(c, a.p) === 1) { a.path = []; continue; } if (!others.includes(g.s.ctrl[a.p]) && g.s.ctrl[a.p] >= 0 && g.enter(c, a.p) === 1) continue; let best = -1, d = Infinity; for (const p of g.heldBy(c)) { const k = g.w.dist(a.p, p); if (k < d) { d = k; best = p; } } if (best >= 0) a.p = best; a.path = []; a.left = undefined; }
  g.dirtyArmies();
}
export function annexInfamy(g: Game, by: number, p: number) { if (g.s.core[p] === by) return 0; return 0.35 + Math.sqrt(g.s.pop[p] / 1e6) * 0.55; }
/** Zawarcie pokoju miedzy stronami from/to na podanych warunkach. */
export function makePeace(g: Game, w: War, from: number, to: number, t: Terms) {
  const s = g.s; for (const p of t.take ?? []) if (s.owner[p] === to) { g.ctry(from).infamy = r2(g.ctry(from).infamy + annexInfamy(g, from, p)); g.transfer(p, from); }
  for (const p of t.give ?? []) if (s.owner[p] === from) { g.ctry(to).infamy = r2(g.ctry(to).infamy + annexInfamy(g, to, p) * 0.7); g.transfer(p, to); }
  if (t.gold) { const pay = t.gold > 0 ? Math.min(t.gold, Math.max(0, g.ctry(from).gold)) : -Math.min(-t.gold, Math.max(0, g.ctry(to).gold)); g.ctry(from).gold = r2(g.ctry(from).gold - pay); g.ctry(to).gold = r2(g.ctry(to).gold + pay); }
  const fromLead = w.a[0] === from || w.d[0] === from, toLead = w.a[0] === to || w.d[0] === to; let A: number[], B: number[];
  if (fromLead && toLead) { A = w.a.slice(); B = w.d.slice(); s.wars = s.wars.filter((x) => x !== w); }
  else { const out = fromLead ? to : from; const inA = w.a.includes(out); A = [out]; B = (inA ? w.d : w.a).slice(); if (inA) w.a = w.a.filter((x) => x !== out); else w.d = w.d.filter((x) => x !== out); }
  settle(g, A, B); const gain = (t.take ?? []).length, loss = (t.give ?? []).length;
  g.log('peace', gain || loss ? `Pokój: ${g.ctry(from).name} – ${g.ctry(to).name}. ${gain ? `${g.ctry(from).name} zyskuje ${gain} prow.` : ''}${loss ? ` ${g.ctry(to).name} zyskuje ${loss} prow.` : ''}` : `Biały pokój: ${g.ctry(from).name} – ${g.ctry(to).name}`, [from, to]);
  checkDead(g, from); checkDead(g, to);
}
function settle(g: Game, A: number[], B: number[]) {
  const s = g.s; g.dirtyWars(); for (const a of A) for (const b of B) if (!g.hostile(a, b)) { const r = g.relw(a, b); r.truce = s.turn + TRUCE_TURNS; r.o = Math.max(r.o, -55); }
  for (const [X, Y] of [[A, B], [B, A]]) for (const x of X) for (const p of g.ownedBy(x)) if (Y.includes(s.ctrl[p]) && !g.hostile(x, s.ctrl[p])) { s.ctrl[p] = x; delete s.siege[p]; } g.dirtyMap(); for (const x of A) sendHome(g, x, B); for (const x of B) sendHome(g, x, A);
}
export function checkDead(g: Game, c: number) {
  const C = g.ctry(c); if (!C.alive || g.ownedBy(c).length) { if (C.alive && g.s.owner[C.cap] !== c) { const own = g.ownedBy(c); C.cap = own.reduce((a, p) => (provinceIncome(g, p) > provinceIncome(g, a) ? p : a), own[0]); } return; }
  eliminate(g, c); g.log('conquest', `${C.name} przestaje istnieć`, [c]);
}
export function eliminate(g: Game, c: number) {
  const s = g.s, C = g.ctry(c); C.alive = false; C.improve = []; s.armies = s.armies.filter((a) => a.c !== c); s.recruit = s.recruit.filter((r) => r.c !== c); s.build = s.build.filter((r) => r.c !== c); s.offers = s.offers.filter((o) => o.from !== c && o.to !== c); s.events = s.events.filter((e) => e.c !== c);
  for (const w of s.wars) { w.a = w.a.filter((x) => x !== c); w.d = w.d.filter((x) => x !== c); } const dead = s.wars.filter((w) => !w.a.length || !w.d.length); s.wars = s.wars.filter((w) => w.a.length && w.d.length); for (const w of dead) settle(g, w.a.length ? w.a : [], w.d.length ? w.d : []);
  for (const k of Object.keys(s.rel)) { const [a, b] = k.split(':'); if (+a === c || +b === c) delete s.rel[k]; } for (let p = 0; p < s.ctrl.length; p++) if (s.ctrl[p] === c) s.ctrl[p] = s.owner[p]; g.dirtyArmies(); g.dirtyWars(); g.dirtyMap();
}
/** Calkowita kapitulacja: panstwo nie kontroluje juz niczego istotnego. */
export function capitulations(g: Game) {
  for (const w of [...g.s.wars]) for (const [mine, foes] of [[w.d, w.a], [w.a, w.d]]) for (const c of [...mine]) {
    if (!g.s.wars.includes(w) || !g.ctry(c).alive) continue; const own = g.ownedBy(c); const held = own.filter((p) => g.s.ctrl[p] === c); const capLost = g.s.ctrl[g.ctry(c).cap] !== c; if (!own.length) { checkDead(g, c); continue; }
    if (held.length && !(capLost && held.length <= own.length * 0.12)) continue; const occ = new Map<number, number>(); for (const p of own) { const k = g.s.ctrl[p]; if (k !== c && k >= 0) occ.set(k, (occ.get(k) ?? 0) + 1); }
    const main = [...occ].filter(([k]) => foes.includes(k)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? foes[0]; if (main === undefined) continue;
    g.log('conquest', `${g.ctry(c).name} kapituluje przed: ${g.ctry(main).name}`, [c, main], g.ctry(c).cap);
    for (const p of own) { const k = g.s.ctrl[p]; const to = k !== c && g.hostile(c, k) ? k : main; g.ctry(to).infamy = r2(g.ctry(to).infamy + annexInfamy(g, to, p) * 0.7); g.transfer(p, to); } checkDead(g, c);
  }
}

// ---------- oferty ----------
export const OFFER_NAMES: Record<OfferKind, string> = { alliance: 'Sojusz', nap: 'Pakt o nieagresji', access: 'Prawo przemarszu', peace: 'Pokój', trade: 'Wymiana', ultimatum: 'Ultimatum', call: 'Wezwanie do wojny' };
export interface Verdict { score: number; why: [string, number][] }
/** Przejrzysta ocena oferty przez AI; interfejs pokazuje te same skladniki graczowi. */
export function evaluate(g: Game, o: Offer): Verdict {
  const why: [string, number][] = []; const add = (n: string, v: number) => { if (Math.abs(v) >= 0.5) why.push([n, Math.round(v)]); }; const me = o.to, him = o.from, op = g.opinion(me, him), F = g.ctry(him), M = g.ctry(me); const pm = g.landPower(me) + 1, ph = g.landPower(him) + 1; const terms = o.terms;
  const common = () => { const a = g.enemiesOf(me), b = g.enemiesOf(him); return a.filter((x) => b.includes(x)).length; };
  if (o.kind === 'alliance') { add('Relacje', op * 0.8 - 32); add('Wspólny wróg', common() * 30); add('Siła partnera', clamp((ph / pm - 0.5) * 12, -10, 22)); add('Liczba sojuszy', -12 * Math.max(0, g.allies(me).length - 1)); add('Zła sława', -F.infamy * 0.9); if (g.atWar(him) && !common()) add('Trwająca wojna', -35); add('Ustrój', F.gov === M.gov ? 8 : -4); if (g.ownedBy(him).some((p) => g.s.core[p] === me)) add('Roszczenia', -40); if (F.human && g.s.rules.difficulty === 'hard') add('Trudność', -10); }
  else if (o.kind === 'nap') { add('Relacje', op * 0.6 + 4); add('Obawa przed siłą', clamp((ph / pm - 1) * 16, -12, 30)); add('Zła sława', -F.infamy * 0.5); add('Zajęci wojną', g.atWar(me) ? 18 : 0); if (M.ai?.target === him) add('Własne plany', -45); }
  else if (o.kind === 'access') { add('Relacje', op * 0.7 - 18); add('Sojusz', g.allied(me, him) ? 60 : 0); add('Wspólny wróg', common() * 35); add('Zła sława', -F.infamy * 0.6); add('Obawa przed siłą', clamp((ph / pm - 1.5) * 8, 0, 18)); }
  else if (o.kind === 'peace') { const w = g.warBetween(me, him); if (!w) return { score: -100, why: [['Brak wojny', -100]] }; const sc = warScore(g, w, him, me); const cost = termsCost(g, him, me, terms); add('Wynik wojny', sc); add('Warunki', -cost * 1.05); add('Zmęczenie wojną', M.exhaustion * 0.45); const len = g.s.turn - w.start; add('Długość wojny', Math.min(18, len * 0.6)); if (len < 4) add('Zbyt wcześnie', -20); add('Stosunek sił', clamp((ph / pm - 1) * 9, -22, 25)); add('Opór', -8); }
  else if (o.kind === 'trade') { const v = -termsCost(g, him, me, terms) * 1.6; add('Wartość oferty', v); if (terms.take?.length) add('Niechęć do oddawania ziem', -14 - 6 * terms.take.length); add('Relacje', op * 0.12); if (terms.take?.includes(M.cap)) add('Stolica', -200); }
  else if (o.kind === 'ultimatum') { const allies = g.allies(me).reduce((a, c) => a + g.landPower(c) * 0.6, 0); add('Przewaga siły', clamp((ph / (pm + allies) - 1) * 26, -60, 85)); add('Żądania', -termsCost(g, him, me, terms) * 2.2); add('Duma narodowa', -28); add('Zajęci wojną', g.atWar(me) ? 14 : 0); if (terms.take?.includes(M.cap)) add('Stolica', -200); }
  else if (o.kind === 'call') { const w = g.s.wars.find((x) => x.id === terms.war); if (!w) return { score: -100, why: [['Wojna zakończona', -100]] }; const foes = w.a.includes(him) ? w.d : w.a; add('Relacje', op * 0.6 - 10); const fp = foes.reduce((a, c) => a + g.landPower(c), 0); add('Szanse', clamp(((pm + ph) / (fp + 1) - 1) * 22, -35, 30)); add('Zajęci wojną', g.atWar(me) ? -30 : 0); add('Rozejm', foes.some((f) => g.hasTruce(me, f) || g.allied(me, f)) ? -80 : 0); const near = foes.some((f) => g.warNeighbours(me).includes(f)); add('Odległość', near ? 8 : -22); }
  return { score: why.reduce((a, x) => a + x[1], 0), why };
}

export function acceptOffer(g: Game, o: Offer) {
  const s = g.s, A = g.ctry(o.from), B = g.ctry(o.to), r = g.relw(o.from, o.to), who = [o.from, o.to];
  if (o.kind === 'alliance') { if (g.hostile(o.from, o.to)) return; r.al = 1; g.addOpinion(o.from, o.to, 15); g.log('diplo', `Sojusz: ${A.name} i ${B.name}`, who); }
  else if (o.kind === 'nap') { r.nap = s.turn + NAP_TURNS; g.addOpinion(o.from, o.to, 6); g.log('diplo', `Pakt o nieagresji: ${A.name} i ${B.name}`, who); }
  else if (o.kind === 'access') { g.setAccess(o.to, o.from, true); g.log('diplo', `${B.name} przepuszcza wojska: ${A.name}`, who); }
  else if (o.kind === 'peace') { const w = g.warBetween(o.from, o.to); if (w) makePeace(g, w, o.from, o.to, o.terms); }
  else if (o.kind === 'call') { const w = s.wars.find((x) => x.id === o.terms.war); if (w) joinWar(g, w, o.to, w.a.includes(o.from)); }
  else { // wymiana albo ultimatum
    const t = o.terms; const gold = t.gold ?? 0; if (gold > 0 && A.gold < gold) return; if (gold < 0 && B.gold < -gold && o.kind === 'trade') return; const pay = gold < 0 ? -Math.min(-gold, Math.max(0, B.gold)) : gold; A.gold = r2(A.gold - pay); B.gold = r2(B.gold + pay);
    for (const p of t.give ?? []) if (s.owner[p] === o.from) g.transfer(p, o.to); for (const p of t.take ?? []) if (s.owner[p] === o.to) { if (o.kind === 'ultimatum') A.infamy = r2(A.infamy + annexInfamy(g, o.from, p) * 0.5); g.transfer(p, o.from); }
    if (o.kind === 'ultimatum') { g.addOpinion(o.from, o.to, -30); r.truce = s.turn + 12; g.log('diplo', `${B.name} ulega ultimatum: ${A.name}`, who); } else { g.addOpinion(o.from, o.to, clamp(-termsCost(g, o.from, o.to, t) * 2, 2, 25)); g.log('diplo', `Umowa wymiany: ${A.name} i ${B.name}`, who); }
    checkDead(g, o.from); checkDead(g, o.to); evict(g, o.from); evict(g, o.to);
  }
}
/** Po zmianie granic armie nie moga stac na zakazanym terenie. */
export function evict(g: Game, c: number) { if (g.ctry(c).alive && g.armiesOf(c).some((a) => a.p < g.w.land && g.enter(c, a.p) === 0)) sendHome(g, c, []); }
export function rejectOffer(g: Game, o: Offer) {
  if (o.kind === 'ultimatum') { const r = g.relw(o.from, o.to); r.cb = [o.from, g.s.turn + 10]; g.addOpinion(o.from, o.to, -25); g.log('diplo', `${g.ctry(o.to).name} odrzuca ultimatum: ${g.ctry(o.from).name}`, [o.from, o.to]); }
  else if (o.kind === 'call') { g.addOpinion(o.from, o.to, -18); g.log('diplo', `${g.ctry(o.to).name} odmawia udziału w wojnie`, [o.from, o.to]); }
  else if (g.ctry(o.from).human || g.ctry(o.to).human) g.log('diplo', `${g.ctry(o.to).name} odrzuca propozycję: ${OFFER_NAMES[o.kind]} (${g.ctry(o.from).name})`, [o.from, o.to]);
}

/** Etap 6 tury. */
export function diplomacyTurn(g: Game) {
  const s = g.s, n = s.countries.length;
  s.offers = s.offers.filter((o) => { if (s.turn - o.turn < 3 && s.countries[o.from].alive && s.countries[o.to].alive) return true; if (o.kind === 'ultimatum' && s.countries[o.to].alive && s.countries[o.from].alive) rejectOffer(g, o); return false; });
  for (let c = 0; c < n; c++) { const C = s.countries[c]; if (!C.alive) continue; C.improve = C.improve.filter((x) => s.countries[x].alive && !g.hostile(c, x)); for (const x of C.improve) if (g.opinion(c, x) < 75) g.addOpinion(c, x, 1.6); if (C.infamy > 12) for (const x of g.warNeighbours(c)) if (!g.allied(c, x)) g.addOpinion(c, x, -Math.min(1.2, (C.infamy - 12) * 0.03)); }
  for (const k of Object.keys(s.rel)) { const r = s.rel[k]; const tgt = r.al ? 60 : r.nap && r.nap > s.turn ? 15 : 0; if (r.o > tgt) r.o = r1(Math.max(tgt, r.o - 0.25)); else if (r.o < tgt) r.o = r1(Math.min(tgt, r.o + (r.al ? 0.8 : 0.2))); if (r.nap && r.nap <= s.turn) delete r.nap; if (r.truce && r.truce <= s.turn) delete r.truce; if (r.cb && r.cb[1] < s.turn) delete r.cb; if (!r.o && !r.al && !r.nap && !r.truce && !r.acc && !r.cb) delete s.rel[k]; }
  capitulations(g);
}
