import type { GameState } from '../types.ts';
import { Game } from '../engine/game.ts';
import { movementTurn, recruitTurn } from '../armies/movement.ts';
import { economyTurn } from '../economy/economy.ts';
import { aiTurn } from '../ai/ai.ts';
import { diplomacyTurn } from '../diplomacy/diplomacy.ts';
import { eventsTurn } from '../events/events.ts';

/**
 * Pelna tura. Kolejnosc: ruch i bitwy -> gospodarka i ludnosc -> AI -> dyplomacja -> wydarzenia.
 * `seed` podaje serwer, dzieki czemu klient nie moze przewidziec wyniku bitew.
 */
export function processTurn(g: Game, seed?: number): GameState {
  const s = g.s; if (s.over) return s; if (seed !== undefined) s.seed = seed | 0;
  trimLog(s);
  movementTurn(g); economyTurn(g); recruitTurn(g); aiTurn(g); diplomacyTurn(g); eventsTurn(g);
  stats(g); victory(g); s.turn++; s.day += s.turnDays; return s;
}
function trimLog(s: GameState) {
  const human = new Set(s.countries.flatMap((c, i) => (c.human ? [i] : [])));
  s.log = s.log.filter((e) => { const age = s.turn - e.t; if (age < 2) return true; if (age > 40) return false; return e.c.some((x) => human.has(x)) ? age < 25 : e.k === 'war' || e.k === 'peace' ? age < 25 : age < 4; }); if (s.log.length > 500) s.log = s.log.slice(-500);
}
function stats(g: Game) {
  const s = g.s; if (s.turn % 3) return; const l = s.countries.map((c, i) => [i, g.ownedBy(i).length, Math.round(c.last.inc), Math.round(g.landPower(i)), c.human ? 1 : 0]).filter((x) => x[1] > 0).sort((a, b) => b[2] - a[2]);
  s.hist.push({ t: s.turn, top: l.filter((x, i) => i < 12 || x[4]).map((x) => [x[0], x[1], x[2], x[3]] as [number, number, number, number]) }); if (s.hist.length > 80) s.hist = s.hist.filter((_, i) => i % 2 === 0);
}
function victory(g: Game) {
  const s = g.s, alive = s.countries.map((_, i) => i).filter((i) => s.countries[i].alive); const humans = alive.filter((i) => s.countries[i].human); const had = s.countries.some((c) => c.human);
  if (had && !humans.length) { s.over = { winner: best(g, alive), reason: 'Państwa graczy upadły' }; return; }
  if (alive.length === 1) { s.over = { winner: alive[0], reason: 'Ostatnie państwo na świecie' }; return; }
  if (s.rules.victory === 'domination') { const owned = s.owner.filter((o) => o >= 0).length; for (const i of alive) if (g.ownedBy(i).length >= (owned * s.rules.victoryValue) / 100) { s.over = { winner: i, reason: `Kontrola ${s.rules.victoryValue}% prowincji świata` }; return; } }
  if (s.rules.victory === 'turns' && s.turn + 1 >= s.rules.victoryValue) s.over = { winner: best(g, alive), reason: 'Upłynął limit tur' };
}
export const powerIndex = (g: Game, i: number) => g.ctry(i).last.inc * 1.2 + g.landPower(i) * 0.6 + g.ownedBy(i).length;
const best = (g: Game, l: number[]) => l.reduce((a, b) => (powerIndex(g, b) > powerIndex(g, a) ? b : a), l[0]);
