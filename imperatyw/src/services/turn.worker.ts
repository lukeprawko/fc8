// Tura liczona poza watkiem interfejsu.
import { Game, World, loadGame, processTurn, type GameState, type Scenario, type WorldMeta } from '../game/engine/index.ts';
let world: World | null = null; let sc: Scenario | null = null; void Game;
self.onmessage = (e: MessageEvent<{ meta?: WorldMeta; sc?: Scenario; state?: GameState }>) => { const m = e.data; if (m.meta) world = new World(m.meta); if (m.sc) sc = m.sc; if (m.state && world && sc) { try { const g = loadGame(world, sc, m.state); processTurn(g); self.postMessage({ state: g.s }); } catch (err) { self.postMessage({ error: String(err) }); } } };
