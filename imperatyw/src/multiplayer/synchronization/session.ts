// Synchronizacja rozgrywki: stan autorytatywny z serwera + lokalny podglad wlasnych rozkazow.
import { applyCommand, loadGame, type Command, type GameState, type Result } from '../../game/engine/index.ts';
import { loadMap, loadScenario } from '../../services/assets.ts';
import { useApp } from '../../store/app.ts';
import { useGame } from '../../store/game.ts';
import { game, getClient, type Room } from '../client.ts';
import { useMp } from '../store.ts';
interface Item { id: string; cmd: Command; done: (r: Result) => void }
let queue: Item[] = [], timer = 0, sending: Promise<void> | null = null, loading: Promise<void> | null = null, turn = 0, roomId = '';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pobiera stan tury i odtwarza na nim wlasne, juz przyjete rozkazy. */
export async function syncTurn(room: Room, tag: string, force = false): Promise<void> {
  if (loading) { await loading; if (!force && turn >= room.turn && roomId === room.id) return; } if (!force && roomId === room.id && turn >= room.turn && useGame.getState().g) return;
  loading = (async () => {
    const c = (await getClient())!, me = useMp.getState().session!.user.id; const [m, sc, st] = await Promise.all([loadMap(), loadScenario(room.scenario), c.from('game_states').select('turn,state').eq('room_id', room.id).single()]); if (st.error) throw new Error('Nie udało się pobrać stanu gry'); const { data: ord } = await c.from('game_orders').select('command').eq('room_id', room.id).eq('turn', st.data.turn).eq('user_id', me).order('id').limit(1000);
    const s = st.data.state as GameState; const same = roomId === room.id && useGame.getState().mode === 'mp' && !!useGame.getState().g; const newTurn = st.data.turn !== turn; roomId = room.id; turn = st.data.turn; if (newTurn) queue = []; const g = loadGame(m.world, sc, s); const ix = s.countries.findIndex((x) => x.tag === tag); for (const o of ord ?? []) applyCommand(g, ix, o.command as Command); for (const q of queue) applyCommand(g, ix, q.cmd);
    if (same) { useGame.getState().replace(g.s, newTurn); useGame.setState({ busy: false }); } else useGame.getState().begin(g, sc, ix, { mode: 'mp', net: { send, ready } });
  })(); try { await loading; } finally { loading = null; }
}
const send = (cmd: Command) => new Promise<Result>((done) => { queue.push({ id: crypto.randomUUID(), cmd, done }); clearTimeout(timer); timer = window.setTimeout(() => void flush(), 140); });
/** Wysyla rozkazy paczkami; identyfikatory pozwalaja bezpiecznie ponawiac zadania. */
async function flush(): Promise<void> {
  clearTimeout(timer); if (sending) { await sending; if (!queue.length) return; } if (!queue.length) return;
  sending = (async () => { while (queue.length) { const batch = queue.slice(0, 50), t = turn; let r: Awaited<ReturnType<typeof game<{ errors?: Record<string, string> }>>> | null = null; for (let i = 0; i < 5 && !r; i++) { try { r = await game<{ errors?: Record<string, string> }>({ action: 'orders', room: roomId, turn: t, orders: batch.map(({ id, cmd }) => ({ id, cmd })) }); } catch (e) { if (!(e as { retry?: boolean }).retry || i === 4) { queue = queue.filter((q) => !batch.includes(q)); batch.forEach((b) => b.done({ ok: false, error: (e as Error).message })); await resync(); return; } await wait(600 * 2 ** i); } } if (turn !== t) return; queue = queue.filter((q) => !batch.includes(q)); if (r!.stale) { batch.forEach((b) => b.done({ ok: false, error: 'tura już się zakończyła' })); await useMp.getState().refresh(); return; } const bad = r!.errors ?? {}; batch.forEach((b) => b.done(bad[b.id] ? { ok: false, error: bad[b.id] } : { ok: true })); if (Object.keys(bad).length) await resync(); } })(); try { await sending; } finally { sending = null; }
}
async function resync() { const { room, players, session } = useMp.getState(); const p = players.find((x) => x.user_id === session?.user.id); if (room && p?.country) await syncTurn(room, p.country, true).catch(() => {}); }
async function ready(on: boolean) { await flush(); const r = await game({ action: 'ready', room: roomId, turn, on }); if (r.stale || r.resolved) await useMp.getState().refresh(); }
export async function tick(force = false) { try { const r = await game({ action: 'tick', room: roomId, turn, force }); if (r.stale || r.resolved || 'extended' in r) await useMp.getState().refresh(); } catch (e) { if (force) useApp.getState().toast((e as Error).message, 'error'); } }
export function dropSession() { queue = []; turn = 0; roomId = ''; clearTimeout(timer); }
