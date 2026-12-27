import { create } from 'zustand';
import { applyCommand, loadGame, type Command, type GameState, type Offer, type OfferKind, type Result, type Scenario, type WorldMeta } from '../game/engine/index.ts';
import type { Game } from '../game/engine/index.ts';
import type { MapMode } from '../game/map/modes.ts';
import { loadMap, loadScenario } from '../services/assets.ts';
import { saveGame } from '../services/saves.ts';
import { useApp } from './app.ts';
import { useSettings } from './settings.ts';

export type Panel = 'country' | 'economy' | 'tech' | 'army' | 'diplomacy' | 'ranking' | 'log' | 'chat';
export interface TermsDraft { kind: Extract<OfferKind, 'peace' | 'trade' | 'ultimatum'>; to: number; give: number[]; take: number[]; gold: number }
export interface NetLink { send: (c: Command) => Promise<Result>; ready: (on: boolean) => Promise<void> }
interface GameStore {
  g: Game | null; sc: Scenario | null; me: number; mode: 'sp' | 'mp'; ver: number; turnTick: number; busy: boolean; saveId: string; net: NetLink | null;
  prov: number; armies: number[]; panel: Panel | null; country: number; mapMode: MapMode; auto: boolean; speed: 1 | 2 | 4; draft: TermsDraft | null; offer: Offer | null; menu: boolean; fly: { p: number; n: number } | null;
  begin: (g: Game, sc: Scenario, me: number, o?: { mode?: 'sp' | 'mp'; saveId?: string; net?: NetLink }) => void; replace: (s: GameState, animate?: boolean) => void; cmd: (c: Command, quiet?: boolean) => Result; endTurn: () => Promise<void>; bump: () => void; quit: () => void;
  selectProv: (p: number) => void; selectArmies: (a: number[]) => void; setPanel: (p: Panel | null) => void; openCountry: (c: number) => void; flyTo: (p: number) => void; save: (name?: string) => Promise<void>;
}
let worker: Worker | null = null; let workerSc = '';
async function runTurn(s: GameState, sc: Scenario, meta: WorldMeta): Promise<GameState> {
  if (!worker) { worker = new Worker(new URL('../services/turn.worker.ts', import.meta.url), { type: 'module' }); worker.postMessage({ meta }); workerSc = ''; } if (workerSc !== sc.id) { worker.postMessage({ sc }); workerSc = sc.id; }
  return new Promise((ok, bad) => { worker!.onmessage = (e: MessageEvent<{ state?: GameState; error?: string }>) => (e.data.state ? ok(e.data.state) : bad(new Error(e.data.error))); worker!.onerror = (e) => { worker?.terminate(); worker = null; bad(new Error(e.message)); }; worker!.postMessage({ state: s }); });
}
let timer = 0;
export const useGame = create<GameStore>((set, get) => ({
  g: null, sc: null, me: -1, mode: 'sp', ver: 0, turnTick: 0, busy: false, saveId: '', net: null, prov: -1, armies: [], panel: null, country: -1, mapMode: 'political', auto: false, speed: 1, draft: null, offer: null, menu: false, fly: null,
  begin: (g, sc, me, o = {}) => { clearTimeout(timer); set({ g, sc, me, mode: o.mode ?? 'sp', saveId: o.saveId ?? crypto.randomUUID(), net: o.net ?? null, ver: get().ver + 1, prov: -1, armies: [], panel: null, country: -1, auto: false, busy: false, draft: null, offer: null, menu: false, mapMode: 'political', fly: { p: g.s.countries[me].cap, n: Date.now() } }); },
  replace: (s, animate = true) => { const { sc, g, armies } = get(); if (!sc || !g) return; const ng = loadGameFast(g, sc, s); const ids = new Set(s.armies.map((a) => a.id)); set({ g: ng, ver: get().ver + 1, turnTick: animate ? get().turnTick + 1 : get().turnTick, armies: armies.filter((a) => ids.has(a)), offer: null }); },
  bump: () => set({ ver: get().ver + 1 }),
  cmd: (c, quiet) => {
    const { g, me, busy, net } = get(); if (!g) return { ok: false, error: 'Brak rozgrywki' }; if (busy) return { ok: false, error: 'Trwa przetwarzanie tury' }; const r = applyCommand(g, me, c); if (!r.ok) { if (!quiet) useApp.getState().toast(r.error, 'error'); return r; } g.dirtyArmies(); set({ ver: get().ver + 1 });
    if (net) void net.send(c).then((x) => { if (!x.ok) useApp.getState().toast(`Serwer odrzucił rozkaz: ${x.error}`, 'error'); }); return r;
  },
  endTurn: async () => {
    const { g, sc, busy, mode, me } = get(); if (!g || !sc || busy || mode !== 'sp' || g.s.over) return; set({ busy: true }); try { const s = await runTurn(g.s, sc, g.w.meta); if (get().g !== g) return; set({ busy: false }); get().replace(s); const st = useSettings.getState(); if (st.autosave && s.turn % st.autosave === 0) void saveGame(s, me, 'Zapis automatyczny', 'auto:' + get().saveId, true).catch(() => {});
      if (s.over) set({ auto: false }); if (get().auto) { if (st.pauseOnEvents && (s.events.some((e) => e.c === me) || s.offers.some((o) => o.to === me))) { set({ auto: false }); useApp.getState().toast('Pauza: czekają decyzje', 'info'); } else timer = window.setTimeout(() => { if (get().auto) void get().endTurn(); }, 1500 / get().speed ** 1.6); }
    } catch (e) { set({ busy: false, auto: false }); useApp.getState().toast(`Błąd przetwarzania tury: ${(e as Error).message}`, 'error'); }
  },
  quit: () => { clearTimeout(timer); set({ g: null, sc: null, auto: false, net: null, menu: false, armies: [], prov: -1, panel: null, draft: null, offer: null, busy: false }); },
  selectProv: (p) => set({ prov: p, armies: [] }), selectArmies: (a) => { const g = get().g; const f = g && a.length ? g.army(a[0]) : undefined; set({ armies: a, prov: f ? f.p : get().prov }); }, setPanel: (p) => set({ panel: get().panel === p ? null : p, country: p === 'diplomacy' ? get().country : -1 }),
  openCountry: (c) => set({ country: c, panel: 'diplomacy' }), flyTo: (p) => set({ fly: { p, n: Date.now() } }),
  save: async (name) => { const { g, me, saveId } = get(); if (!g) return; const id = name ? crypto.randomUUID() : saveId; await saveGame(g.s, me, name || g.s.countries[me].name, id); useApp.getState().toast('Zapisano grę', 'ok'); },
}));
function loadGameFast(g: Game, sc: Scenario, s: GameState) { const n = loadGame(g.w, sc, s); (n as { w: typeof g.w }).w = g.w; return n; }
export async function startFromSave(state: GameState, tag: string, id: string) { const [m, sc] = await Promise.all([loadMap(), loadScenario(state.scenario)]); const g = loadGame(m.world, sc, state); useGame.getState().begin(g, sc, state.countries.findIndex((c) => c.tag === tag), { saveId: id.replace(/^auto:/, '') }); useApp.getState().go('game'); }
export function toggleAuto() { const s = useGame.getState(); if (s.auto) { clearTimeout(timer); useGame.setState({ auto: false }); } else { useGame.setState({ auto: true }); void s.endTurn(); } }
