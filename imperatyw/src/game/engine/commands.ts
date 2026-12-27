import { BUILDINGS, type Army, type Command, type Offer, type Result, type Terms, type Units } from '../types.ts';
import { BUILDING, GOV, GOV_BY_ERA, MAX_LEVEL, MAX_TECH } from '../data.ts';
import { Game } from './game.ts';
import { clamp, r1, r2 } from './util.ts';
import { buildCost, recruitCap, unitCost } from '../economy/economy.ts';
import { findPath } from '../map/path.ts';
import { acceptOffer, declareWar, rejectOffer } from '../diplomacy/diplomacy.ts';
import { resolveEvent } from '../events/events.ts';

const ok: Result = { ok: true }; const no = (error: string): Result => ({ ok: false, error });
const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const FLAG = /^(iso:[a-z]{2}|g:[a-z0-9]{1,12}(:[0-9a-f]{6}){1,3}(:[a-z0-9]{1,12}(:[0-9a-f]{6})?)?)$/;
export const COLOR = /^#[0-9a-f]{6}$/;

function cleanTerms(g: Game, from: number, to: number, t: Terms | undefined): Terms | string {
  const out: Terms = {}; if (!t) return out; const list = (v: unknown, owner: number): number[] | string => { if (v === undefined) return []; if (!Array.isArray(v) || v.length > 400 || !v.every(int)) return 'Nieprawidłowa lista prowincji'; const u = [...new Set(v as number[])]; if (u.some((p) => g.s.owner[p] !== owner)) return 'Prowincja nie należy do właściwej strony'; return u; };
  const give = list(t.give, from), take = list(t.take, to); if (typeof give === 'string') return give; if (typeof take === 'string') return take; if (give.length) out.give = give; if (take.length) out.take = take;
  if (t.gold !== undefined) { if (typeof t.gold !== 'number' || !isFinite(t.gold) || Math.abs(t.gold) > 1e7) return 'Nieprawidłowa kwota'; const v = Math.round(t.gold); if (v > 0 && g.ctry(from).gold < v) return 'Brak środków w skarbcu'; if (v) out.gold = v; } if (int(t.war)) out.war = t.war; return out;
}

/**
 * Jedyna droga, ktora gracz zmienia stan gry. Kazda komenda jest w pelni sprawdzana,
 * bo dokladnie ta funkcja dziala rowniez po stronie serwera.
 */
export function applyCommand(g: Game, c: number, cmd: Command): Result {
  const s = g.s, C = s.countries[c]; if (!C || !C.alive) return no('Państwo nie istnieje'); if (s.over) return no('Rozgrywka jest zakończona');
  const own = (p: unknown): p is number => int(p) && p >= 0 && p < g.w.land && s.owner[p] === c;
  const army = (id: unknown): Army | undefined => { const a = int(id) ? g.army(id) : undefined; return a && a.c === c ? a : undefined; };
  const other = (x: unknown): x is number => int(x) && x >= 0 && x < s.countries.length && x !== c && s.countries[x].alive;
  switch (cmd.t) {
    case 'budget': {
      const b = { ...C.budget }; for (const [k, mx] of [['tax', 100], ['research', 50], ['invest', 50], ['welfare', 50]] as const) { const v = cmd[k]; if (v !== undefined) { if (typeof v !== 'number' || !isFinite(v)) return no('Nieprawidłowa wartość budżetu'); b[k] = clamp(Math.round(v), 0, mx); } }
      if (b.research + b.invest + b.welfare > 100) return no('Wydatki nie mogą przekroczyć 100% dochodu'); C.budget = b; return ok;
    }
    case 'focus': if (!int(cmd.tech) || cmd.tech < 0 || cmd.tech > 3) return no('Nieznana technologia'); if (C.tech[cmd.tech] >= MAX_TECH) return no('Technologia w pełni rozwinięta'); C.focus = cmd.tech; return ok;
    case 'gov': {
      if (!Object.hasOwn(GOV, cmd.gov) || !GOV_BY_ERA[s.era].includes(cmd.gov)) return no('Ustrój niedostępny w tej epoce'); if (cmd.gov === C.gov) return no('To obecny ustrój'); if (C.stab < 45) return no('Zmiana ustroju wymaga stabilności co najmniej 45'); const cost = r1(20 + C.last.inc * 4); if (C.gold < cost) return no(`Reforma kosztuje ${cost}`);
      C.gold = r2(C.gold - cost); C.gov = cmd.gov; for (const p of g.ownedBy(c)) s.stab[p] = Math.max(0, s.stab[p] - 18); C.stab = Math.max(0, C.stab - 18); g.log('event', `${C.name}: nowy ustrój – ${GOV[cmd.gov].name}`, [c]); return ok;
    }
    case 'custom': {
      if (!s.rules.customize) return no('Zasady rozgrywki nie pozwalają na zmiany'); if (cmd.name !== undefined) { const n = String(cmd.name).replace(/[<>\u0000-\u001f]/g, '').trim(); if (n.length < 2 || n.length > 32) return no('Nazwa musi mieć od 2 do 32 znaków'); if (s.countries.some((x, i) => i !== c && x.name.toLowerCase() === n.toLowerCase())) return no('Taka nazwa już istnieje'); C.name = n; }
      if (cmd.color !== undefined) { if (!COLOR.test(cmd.color)) return no('Nieprawidłowy kolor'); C.color = cmd.color; } if (cmd.flag !== undefined) { if (!FLAG.test(cmd.flag)) return no('Nieprawidłowa flaga'); C.flag = cmd.flag; } return ok;
    }
    case 'build': {
      if (!own(cmd.p)) return no('To nie jest twoja prowincja'); if (!int(cmd.b) || cmd.b < 0 || cmd.b > 6) return no('Nieznany budynek'); if (s.ctrl[cmd.p] !== c) return no('Prowincja jest okupowana'); if (s.build.some((b) => b.p === cmd.p)) return no('W prowincji trwa już budowa'); if (g.lvl(cmd.p, cmd.b) >= MAX_LEVEL) return no('Osiągnięto maksymalny poziom'); if (cmd.b === 2 && !g.w.coastal[cmd.p]) return no('Port wymaga dostępu do morza');
      const cost = buildCost(g, cmd.p, cmd.b); if (C.gold < cost) return no(`Brak środków: potrzeba ${cost}`); C.gold = r2(C.gold - cost); s.build.push({ p: cmd.p, b: cmd.b, left: BUILDING[BUILDINGS[cmd.b]].turns, c }); return ok;
    }
    case 'cancelBuild': { const b = s.build.find((x) => x.p === cmd.p && x.c === c); if (!b) return no('Brak budowy'); C.gold = r2(C.gold + buildCost(g, b.p, b.b) * 0.75); s.build = s.build.filter((x) => x !== b); return ok; }
    case 'policy': if (!own(cmd.p)) return no('To nie jest twoja prowincja'); if (!int(cmd.v) || cmd.v < 0 || cmd.v > 3) return no('Nieznana polityka'); if (cmd.v) s.policy[cmd.p] = cmd.v; else delete s.policy[cmd.p]; return ok;
    case 'recruit': {
      if (!own(cmd.p)) return no('To nie jest twoja prowincja'); if (s.ctrl[cmd.p] !== c) return no('Prowincja jest okupowana'); if (!int(cmd.u) || cmd.u < 0 || cmd.u > 5 || !int(cmd.n) || cmd.n < 1 || cmd.n > 500) return no('Nieprawidłowe zamówienie'); if (!g.unlocked(c, cmd.u)) return no(`${g.unitName(cmd.u)}: potrzebna technologia wojskowa ${g.unit(cmd.u).mil}`); if (cmd.u === 4 && g.lvl(cmd.p, 2) < 1) return no('Flota wymaga portu');
      const q = s.recruit.filter((r) => r.p === cmd.p).reduce((a, r) => a + r.n, 0), cap = recruitCap(g, cmd.p); if (q + cmd.n > cap) return no(`Limit rekrutacji prowincji: ${cap} (zajęte ${q})`); const cost = r1(unitCost(g, cmd.u, cmd.p) * cmd.n), mp = g.unit(cmd.u).mp * cmd.n; if (C.gold < cost) return no(`Brak środków: potrzeba ${cost}`); if (C.mp < mp) return no('Brak rezerw ludzkich');
      C.gold = r2(C.gold - cost); C.mp = r2(C.mp - mp); const e = s.recruit.find((r) => r.p === cmd.p && r.u === cmd.u && r.left === g.unit(cmd.u).turns); if (e) e.n += cmd.n; else s.recruit.push({ p: cmd.p, u: cmd.u, n: cmd.n, left: g.unit(cmd.u).turns, c }); return ok;
    }
    case 'move': { const a = army(cmd.a); if (!a) return no('Nie dowodzisz tą armią'); if (!int(cmd.to) || cmd.to < 0 || cmd.to >= g.w.n) return no('Nieprawidłowy cel'); const r = findPath(g, a, cmd.to); if (typeof r === 'string') return no(r); a.path = r.path; return ok; }
    case 'halt': { const a = army(cmd.a); if (!a) return no('Nie dowodzisz tą armią'); a.path = []; return ok; }
    case 'merge': {
      if (!Array.isArray(cmd.a) || cmd.a.length < 2 || cmd.a.length > 200) return no('Wybierz co najmniej dwie armie'); const l = [...new Set(cmd.a)].map(army); if (l.some((x) => !x) || l.length < 2) return no('Nie dowodzisz tą armią'); const L = l as Army[]; if (L.some((x) => x.p !== L[0].p)) return no('Armie muszą stać w jednej prowincji'); mergeArmies(g, L); return ok;
    }
    case 'split': {
      const a = army(cmd.a); if (!a) return no('Nie dowodzisz tą armią'); if (!Array.isArray(cmd.u) || cmd.u.length !== 6 || cmd.u.some((v) => typeof v !== 'number' || !isFinite(v) || v < 0)) return no('Nieprawidłowy podział'); const u = cmd.u.map((v, i) => r2(Math.min(v, a.u[i]))) as Units; const n = Game.size(u); if (n < 0.1 || Game.size(a.u) - n < 0.1) return no('Obie armie muszą mieć żołnierzy');
      a.u = a.u.map((v, i) => r2(v - u[i])) as Units; s.armies.push({ id: g.id(), c, p: a.p, u, m: a.m, x: a.x, path: [] }); g.dirtyArmies(); return ok;
    }
    case 'disband': { const a = army(cmd.a); if (!a) return no('Nie dowodzisz tą armią'); C.mp = r2(C.mp + Game.size(a.u) * 0.7); s.armies = s.armies.filter((x) => x !== a); g.dirtyArmies(); return ok; }
    case 'rename': { const a = army(cmd.a); if (!a) return no('Nie dowodzisz tą armią'); const n = String(cmd.name).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 28); if (n) a.name = n; else delete a.name; return ok; }
    case 'war': { const r = canDeclare(g, c, cmd.c); if (r) return no(r); declareWar(g, c, cmd.c); return ok; }
    case 'offer': return makeOffer(g, c, cmd);
    case 'respond': { const o = s.offers.find((x) => x.id === cmd.id && x.to === c); if (!o) return no('Oferta wygasła'); s.offers = s.offers.filter((x) => x !== o); if (cmd.yes) { const bad = offerStillValid(g, o); if (bad) return no(bad); acceptOffer(g, o); } else rejectOffer(g, o); return ok; }
    case 'break': {
      if (!other(cmd.c)) return no('Nieprawidłowe państwo'); const r = g.rel(c, cmd.c); if (cmd.what === 'alliance') { if (!r?.al) return no('Nie ma sojuszu'); delete r.al; r.truce = Math.max(r.truce ?? 0, s.turn + 3); g.addOpinion(c, cmd.c, -35); C.infamy = r2(C.infamy + 2); g.log('diplo', `${C.name} wypowiada sojusz: ${g.ctry(cmd.c).name}`, [c, cmd.c]); }
      else if (cmd.what === 'nap') { if (!g.hasNap(c, cmd.c)) return no('Nie ma paktu'); delete r!.nap; r!.truce = Math.max(r!.truce ?? 0, s.turn + 3); g.addOpinion(c, cmd.c, -25); C.infamy = r2(C.infamy + 3); g.log('diplo', `${C.name} zrywa pakt o nieagresji: ${g.ctry(cmd.c).name}`, [c, cmd.c]); }
      else if (cmd.what === 'access') { if (!g.grants(c, cmd.c)) return no('Nie udzielono prawa przemarszu'); g.setAccess(c, cmd.c, false); } else return no('Nieznane polecenie'); return ok;
    }
    case 'improve': { if (!other(cmd.c)) return no('Nieprawidłowe państwo'); if (!cmd.on) { C.improve = C.improve.filter((x) => x !== cmd.c); return ok; } if (g.hostile(c, cmd.c)) return no('Trwa wojna'); if (C.improve.includes(cmd.c)) return ok; if (C.improve.length >= 3) return no('Możesz jednocześnie poprawiać relacje z 3 państwami'); C.improve = [...C.improve, cmd.c]; return ok; }
    case 'event': return resolveEvent(g, c, cmd.id, cmd.opt) ? ok : no('Wydarzenie wygasło');
    default: return no('Nieznane polecenie');
  }
}

export function mergeArmies(g: Game, L: Army[]) { const [a, ...rest] = L; for (const b of rest) { const na = Game.size(a.u), nb = Game.size(b.u), t = na + nb || 1; a.m = r2((a.m * na + b.m * nb) / t); a.x = r2((a.x * na + b.x * nb) / t); a.u = a.u.map((v, i) => r2(v + b.u[i])) as Units; a.name ??= b.name; } a.path = []; const del = new Set(rest); g.s.armies = g.s.armies.filter((x) => !del.has(x)); g.dirtyArmies(); return a; }

export function canDeclare(g: Game, a: number, b: unknown): string | null {
  if (!int(b) || b === a || !g.s.countries[b]?.alive) return 'Nieprawidłowe państwo'; if (g.hostile(a, b)) return 'Wojna już trwa'; if (g.allied(a, b)) return 'Najpierw wypowiedz sojusz'; if (g.hasNap(a, b)) return 'Obowiązuje pakt o nieagresji'; if (g.hasTruce(a, b)) return `Obowiązuje rozejm (jeszcze ${g.rel(a, b)!.truce! - g.s.turn} tur)`; return null;
}
function offerStillValid(g: Game, o: Offer): string | null { const t = cleanTerms(g, o.from, o.to, o.terms); if (typeof t === 'string') return 'Warunki są nieaktualne'; if ((o.terms.give?.length ?? 0) !== (t.give?.length ?? 0) || (o.terms.take?.length ?? 0) !== (t.take?.length ?? 0)) return 'Warunki są nieaktualne'; if ((o.terms.gold ?? 0) < 0 && o.kind === 'trade' && g.ctry(o.to).gold < -o.terms.gold!) return 'Brak środków w skarbcu'; return null; }

export function makeOffer(g: Game, c: number, cmd: Extract<Command, { t: 'offer' }>): Result {
  const s = g.s, to = cmd.c; if (!int(to) || to === c || !s.countries[to]?.alive) return no('Nieprawidłowe państwo'); if (!['alliance', 'nap', 'access', 'peace', 'trade', 'ultimatum', 'call'].includes(cmd.kind)) return no('Nieznana oferta');
  if (s.offers.some((o) => o.from === c && o.to === to && o.kind === cmd.kind)) return no('Taka oferta czeka już na odpowiedź'); if (s.offers.filter((o) => o.from === c).length >= 24) return no('Zbyt wiele otwartych ofert');
  const t = cleanTerms(g, c, to, cmd.terms); if (typeof t === 'string') return no(t); const war = g.hostile(c, to);
  if (cmd.kind === 'peace') { if (!war) return no('Nie trwa wojna z tym państwem'); } else if (war) return no('Trwa wojna – możliwe są tylko rozmowy pokojowe');
  if (cmd.kind === 'alliance' && g.allied(c, to)) return no('Sojusz już istnieje'); if (cmd.kind === 'nap' && g.hasNap(c, to)) return no('Pakt już obowiązuje'); if (cmd.kind === 'access' && g.grants(to, c)) return no('Masz już prawo przemarszu');
  if (cmd.kind === 'trade' && !t.give && !t.take && !t.gold) return no('Oferta jest pusta'); if (cmd.kind === 'ultimatum') { if (g.allied(c, to)) return no('Nie można stawiać ultimatum sojusznikowi'); if (g.hasNap(c, to) || g.hasTruce(c, to)) return no('Obowiązuje pakt lub rozejm'); if (!t.take && !((t.gold ?? 0) < 0)) return no('Ultimatum musi zawierać żądanie'); if (t.give || (t.gold ?? 0) > 0) return no('Ultimatum zawiera wyłącznie żądania'); }
  if (cmd.kind === 'call') { if (!g.allied(c, to)) return no('To nie jest twój sojusznik'); const w = s.wars.find((x) => x.id === t.war); if (!w || !(w.a.includes(c) || w.d.includes(c))) return no('Nieprawidłowa wojna'); if (w.a.includes(to) || w.d.includes(to)) return no('Sojusznik już uczestniczy w tej wojnie'); }
  s.offers.push({ id: g.id(), from: c, to, kind: cmd.kind, terms: t, turn: s.turn }); if (cmd.kind === 'ultimatum') g.log('diplo', `${g.ctry(c).name} stawia ultimatum: ${g.ctry(to).name}`, [c, to]); return ok;
}
