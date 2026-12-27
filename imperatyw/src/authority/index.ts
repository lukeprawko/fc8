// Zaufana logika serwerowa niezalezna od transportu: te funkcje wywoluje Edge Function i testy.
import { World, applyCommand, loadGame, newGame, processTurn, type Command, type GameState, type Rules, type Scenario, type WorldMeta } from '../game/engine/index.ts';
export interface Order { country: string; command: Command }
export interface Seat { country: string; ai: boolean }
const worlds = new WeakMap<WorldMeta, World>(); const world = (m: WorldMeta) => { let w = worlds.get(m); if (!w) worlds.set(m, (w = new World(m))); return w; };
export const validTag = (sc: Scenario, tag: string, majorsOnly: boolean) => sc.countries.some((c, i) => c.tag === tag && (!majorsOnly || c.major) && sc.owner.includes(i));
export function startGame(meta: WorldMeta, sc: Scenario, humans: string[], rules: Partial<Rules>, seed: number): GameState { return newGame(world(meta), sc, { humans, rules, seed }).s; }
/** Sprawdza nowe rozkazy na stanie uwzgledniajacym wczesniejsze rozkazy tego gracza w tej turze. */
export function checkOrders(meta: WorldMeta, sc: Scenario, s: GameState, tag: string, before: Command[], fresh: Command[]): (string | null)[] {
  const g = loadGame(world(meta), sc, s); const c = g.tagIndex(tag); for (const o of before) applyCommand(g, c, o); return fresh.map((o) => { if (!o || typeof o !== 'object') return 'Nieprawidłowy rozkaz'; try { const r = applyCommand(g, c, o); return r.ok ? null : r.error; } catch { return 'Nieprawidłowy rozkaz'; } });
}
/** Rozstrzyga ture: rozkazy ludzi w kolejnosci nadejscia, potem pelna tura silnika. */
export function resolveTurn(meta: WorldMeta, sc: Scenario, s: GameState, orders: Order[], seats: Seat[], seed: number): { state: GameState; rejected: number } {
  const g = loadGame(world(meta), sc, s); const seat = new Map(seats.map((x) => [x.country, x])); let rejected = 0; for (const o of orders) { const c = g.tagIndex(o.country); try { if (c < 0 || !applyCommand(g, c, o.command).ok) rejected++; } catch { rejected++; } }
  for (const C of g.s.countries) { const x = seat.get(C.tag); C.human = !!x && !x.ai; } g.dirtyArmies(); g.dirtyMap(); g.dirtyWars(); processTurn(g, seed); for (const C of g.s.countries) C.human = seat.has(C.tag); if (g.s.over && g.s.over.reason === 'Państwa graczy upadły' && g.s.countries.some((c) => c.alive && c.human)) delete g.s.over; return { state: g.s, rejected };
}
