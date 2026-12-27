import type { ScenarioCountry, ScriptEvent } from '../types.ts';
import { Game } from '../engine/game.ts';
import { clamp, dateToDay, r1, r2 } from '../engine/util.ts';
import { checkDead, declareWar, evict } from '../diplomacy/diplomacy.ts';

interface Tpl { key: string; title: string; text: (g: Game, c: number, p: number) => string; options: string[]; when: (g: Game, c: number) => boolean; run: (g: Game, c: number, o: number, p: number) => void; ai: (g: Game, c: number) => number; w: number }
const inc = (g: Game, c: number) => Math.max(1, g.ctry(c).last.inc);
const gold = (g: Game, c: number, v: number) => { g.ctry(c).gold = r2(g.ctry(c).gold + v); };
const stab = (g: Game, c: number, v: number) => { for (const p of g.ownedBy(c)) g.s.stab[p] = r1(clamp(g.s.stab[p] + v, 0, 100)); };
const pick = (g: Game, c: number) => { const o = g.ownedBy(c); return o[Math.floor(g.rnd() * o.length)]; };

export const EVENTS: Tpl[] = [
  { key: 'harvest', w: 3, title: 'Obfite zbiory', text: (g, _c, p) => `Prowincja ${g.w.name(p)} i okolice notują rekordowe plony. Co zrobić z nadwyżką?`, options: ['Sprzedać (+złoto)', 'Rozdać ludności (+stabilność)'], when: () => true, ai: (g, c) => (g.ctry(c).stab < 45 ? 1 : 0), run: (g, c, o) => { if (o === 0) gold(g, c, inc(g, c) * 1.5); else stab(g, c, 5); } },
  { key: 'drought', w: 2, title: 'Susza', text: (g, _c, p) => `W regionie ${g.w.name(p)} zapanował głód. Ludność oczekuje pomocy.`, options: ['Wysłać pomoc (-złoto)', 'Nie reagować (-ludność, -stabilność)'], when: () => true, ai: (g, c) => (g.ctry(c).gold > inc(g, c) * 3 ? 0 : 1), run: (g, c, o, p) => { if (o === 0) gold(g, c, -inc(g, c) * 1.2); else for (const q of [p, ...g.w.landNb[p]]) if (g.s.owner[q] === c) { g.s.pop[q] = Math.round(g.s.pop[q] * 0.97); g.s.stab[q] = r1(Math.max(0, g.s.stab[q] - 14)); } } },
  { key: 'strike', w: 2, title: 'Niepokoje społeczne', text: () => 'Wysokie podatki wyprowadziły ludzi na ulice miast.', options: ['Ustąpić (podatki -10)', 'Stłumić (-stabilność, +wojsko gotowe)'], when: (g, c) => g.ctry(c).budget.tax > 60, ai: () => 0, run: (g, c, o) => { if (o === 0) g.ctry(c).budget.tax = Math.max(0, g.ctry(c).budget.tax - 10); else { stab(g, c, -8); for (const a of g.armiesOf(c)) a.x = Math.min(100, a.x + 3); } } },
  { key: 'inventor', w: 2, title: 'Przełom naukowy', text: () => 'Zespół uczonych prosi o wsparcie obiecujących badań.', options: ['Sfinansować (-złoto, +nauka)', 'Odmówić'], when: (g, c) => g.ctry(c).stab > 40, ai: (g, c) => (g.ctry(c).gold > inc(g, c) * 4 ? 0 : 1), run: (g, c, o) => { if (o === 0) { gold(g, c, -inc(g, c)); g.ctry(c).rp = r2(g.ctry(c).rp + 18 + g.ctry(c).tech[g.ctry(c).focus] * 5); } } },
  { key: 'volunteers', w: 2, title: 'Fala ochotników', text: () => 'Wojna rozbudziła zapał. Tysiące ochotników zgłaszają się do służby.', options: ['Przyjąć (+rezerwy)', 'Skierować do przemysłu (+złoto)'], when: (g, c) => g.atWar(c) && g.ctry(c).exhaustion < 25, ai: () => 0, run: (g, c, o) => { if (o === 0) g.ctry(c).mp = r2(g.ctry(c).mp * 1.25 + 4); else gold(g, c, inc(g, c)); } },
  { key: 'corruption', w: 2, title: 'Afera w administracji', text: () => 'Kontrola ujawniła sprzeniewierzenie środków publicznych.', options: ['Pokazowe procesy (-złoto, +stabilność)', 'Wyciszyć sprawę (-stabilność)'], when: (g, c) => g.ownedBy(c).length > 6, ai: (g, c) => (g.ctry(c).gold > inc(g, c) * 2 ? 0 : 1), run: (g, c, o) => { if (o === 0) { gold(g, c, -inc(g, c) * 0.7); stab(g, c, 4); } else stab(g, c, -5); } },
  { key: 'border', w: 2, title: 'Incydent graniczny', text: (g, c) => `Doszło do wymiany ognia na granicy: ${nbName(g, c)}.`, options: ['Przeprosić (+relacje, -stabilność)', 'Zażądać wyjaśnień (-relacje)'], when: (g, c) => g.warNeighbours(c).length > 0, ai: (g, c) => (g.ctry(c).agg > 1 ? 1 : 0), run: (g, c, o) => { const n = g.warNeighbours(c).filter((x) => !g.hostile(c, x)); const x = n[g.s.turn % Math.max(1, n.length)]; if (x === undefined) return; if (o === 0) { g.addOpinion(c, x, 9); stab(g, c, -2); } else g.addOpinion(c, x, -14); } },
  { key: 'boom', w: 2, title: 'Ożywienie gospodarcze', text: (g, _c, p) => `Inwestorzy interesują się miastem ${g.w.name(p)}.`, options: ['Ulgi dla inwestorów (+rozwój)', 'Opodatkować (+złoto)'], when: (g, c) => g.ctry(c).stab > 50, ai: () => 0, run: (g, c, o, p) => { if (o === 0) { for (const q of [p, ...g.w.landNb[p]]) if (g.s.owner[q] === c) g.s.dev[q] = r2(Math.min(100, g.s.dev[q] + 1.8)); } else gold(g, c, inc(g, c) * 1.3); } },
];
const nbName = (g: Game, c: number) => { const n = g.warNeighbours(c).filter((x) => !g.hostile(c, x)); const x = n[g.s.turn % Math.max(1, n.length)]; return x === undefined ? 'pas graniczny' : g.ctry(x).name; };

let SCRIPTS: Record<string, ScriptEvent[]> = {};
export const registerScript = (id: string, ev: ScriptEvent[]) => { SCRIPTS = { ...SCRIPTS, [id]: ev }; };
function scriptOf(g: Game) { return SCRIPTS[g.s.scenario] ?? []; }

function runScript(g: Game, e: ScriptEvent) {
  const s = g.s; for (const f of e.effects) {
    if (f.k === 'annex') { const a = g.tagIndex(f.by), b = g.tagIndex(f.who); if (a < 0 || b < 0 || !g.ctry(a).alive || !g.ctry(b).alive || g.ctry(b).human) continue; for (const p of [...g.ownedBy(b)]) g.transfer(p, a); checkDead(g, b); evict(g, a); }
    else if (f.k === 'cede') { const a = g.tagIndex(f.from), b = g.tagIndex(f.to); if (a < 0 || b < 0 || !g.ctry(a).alive || !g.ctry(b).alive || g.ctry(a).human) continue; for (const p of f.provs) if (s.owner[p] === a) g.transfer(p, b); checkDead(g, a); evict(g, a); evict(g, b); }
    else if (f.k === 'war') { const a = g.tagIndex(f.a), b = g.tagIndex(f.d); if (a < 0 || b < 0 || !g.ctry(a).alive || !g.ctry(b).alive || g.hostile(a, b) || g.allied(a, b)) continue; g.relw(a, b).cb = [a, s.turn + 1]; declareWar(g, a, b); }
    else if (f.k === 'ally') { const a = g.tagIndex(f.a), b = g.tagIndex(f.b); if (a < 0 || b < 0 || !g.ctry(a).alive || !g.ctry(b).alive || g.hostile(a, b)) continue; g.relw(a, b).al = 1; g.addOpinion(a, b, 60); }
    else { const a = g.tagIndex(f.a), b = g.tagIndex(f.b); if (a >= 0 && b >= 0) g.addOpinion(a, b, f.v); }
  }
  g.log('event', `${e.title}. ${e.text}`, [g.tagIndex(e.actor)].filter((x) => x >= 0));
}

export function resolveEvent(g: Game, c: number, id: number, opt: number) {
  const s = g.s, e = s.events.find((x) => x.id === id && x.c === c); if (!e || !Number.isInteger(opt) || opt < 0 || opt >= e.options.length) return false; s.events = s.events.filter((x) => x !== e);
  if (e.key.startsWith('script:')) { const ev = scriptOf(g).find((x) => x.id === e.key.slice(7)); if (ev && opt === 0) runScript(g, ev); return true; }
  const t = EVENTS.find((x) => x.key === e.key); if (t) t.run(g, c, opt, e.data ?? g.ctry(c).cap); return true;
}

/** Etap 7 tury: wydarzenia losowe, scenariuszowe i bunty. */
export function eventsTurn(g: Game, defs?: Map<string, ScenarioCountry>) {
  const s = g.s; for (const e of [...s.events]) if (s.turn - e.turn >= 2 || !g.ctry(e.c).human) { const t = EVENTS.find((x) => x.key === e.key); resolveEvent(g, e.c, e.id, t ? t.ai(g, e.c) : e.key.startsWith('script:') && !g.ctry(e.c).human ? 0 : 1); }
  if (s.rules.events) {
    for (const ev of scriptOf(g)) { if (s.script.includes(ev.id) || s.day < dateToDay(ev.date)) continue; s.script.push(ev.id); if (s.day > dateToDay(ev.date) + 400) continue; const a = g.tagIndex(ev.actor); if (a < 0 || !g.ctry(a).alive || ev.needs.some((t) => { const i = g.tagIndex(t); return i < 0 || !g.ctry(i).alive; })) continue; if (g.ctry(a).human) s.events.push({ id: g.id(), c: a, key: 'script:' + ev.id, title: ev.title, text: ev.text, options: ['Zgoda', 'Odstąpić od planu'], turn: s.turn }); else runScript(g, ev); }
    for (let c = 0; c < s.countries.length; c++) { const C = s.countries[c]; if (!C.alive || g.rnd() > (C.human ? 0.09 : 0.03)) continue; const l = EVENTS.filter((e) => e.when(g, c)); let t = g.rnd() * l.reduce((a, e) => a + e.w, 0); const e = l.find((x) => (t -= x.w) <= 0) ?? l[0]; if (!e) continue; const p = pick(g, c); if (p === undefined) continue; if (C.human) { if (s.events.filter((x) => x.c === c).length < 3) s.events.push({ id: g.id(), c, key: e.key, title: e.title, text: e.text(g, c, p), options: e.options, turn: s.turn, data: p }); } else e.run(g, c, e.ai(g, c), p); }
  }
  // bunty: bardzo niska stabilnosc
  for (let p = 0; p < g.w.land; p++) {
    const o = s.owner[p]; if (o < 0 || s.stab[p] > 9 || s.ctrl[p] !== o || g.rnd() > 0.12) continue; const guard = g.armiesAt(p).filter((a) => a.c === o).reduce((a, x) => a + Game.land(x.u), 0); if (guard > 1.5) { s.stab[p] += 8; continue; }
    const core = s.core[p]; if (core >= 0 && core !== o) { const K = g.ctry(core); if (!K.alive) revive(g, core, o, p, defs); else if (!g.hostile(core, o) && s.ctrl[p] === o && !g.allied(core, o) && g.ownedBy(o).length > 1) { g.transfer(p, core); g.log('event', `Powstanie w prowincji ${g.w.name(p)}: przyłącza się do ${K.name}`, [o, core], p); s.stab[p] = 60; } else s.stab[p] = 20; }
    else { s.pop[p] = Math.round(s.pop[p] * 0.98); s.dev[p] = r2(Math.max(1, s.dev[p] - 1)); s.stab[p] = 22; if (g.ctry(o).human) g.log('event', `Zamieszki w prowincji ${g.w.name(p)}`, [o], p); }
  }
}
/** Upadle panstwo odradza sie na zbuntowanych ziemiach. */
function revive(g: Game, c: number, from: number, p: number, defs?: Map<string, ScenarioCountry>) {
  const s = g.s, C = g.ctry(c); const lands = [p]; const seen = new Set(lands); for (let i = 0; i < lands.length && lands.length < 12; i++) for (const q of g.w.landNb[lands[i]]) if (!seen.has(q) && s.owner[q] === from && s.core[q] === c && s.stab[q] < 26) { seen.add(q); lands.push(q); }
  if (lands.length >= g.ownedBy(from).length) return; for (const q of lands) { g.transfer(q, c); s.stab[q] = 62; } C.alive = true; C.human = false; C.cap = lands.includes(C.cap) ? C.cap : p; C.gold = 40 * Math.sqrt(s.incomeScale); C.mp = 6; C.infamy = 0; C.exhaustion = 0; C.debt = 0; C.agg = defs?.get(C.tag)?.agg ?? C.agg;
  const o = g.ctry(from); C.tech = o.tech.map((v) => Math.max(1, v - 1)) as typeof C.tech; s.armies.push({ id: g.id(), c, p: C.cap, u: [4 + lands.length * 2, 0, 1, 0, 0, 0], m: 80, x: 5, path: [] }); g.dirtyArmies(); g.dirtyMap(); g.log('event', `${C.name} odzyskuje niepodległość od: ${o.name}`, [c, from], p); if (!g.hostile(c, from)) declareWar(g, c, from, true); C.infamy = 0; evict(g, from);
}
