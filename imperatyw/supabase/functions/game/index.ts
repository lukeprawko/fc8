// Edge Function `game`: jedyne miejsce, ktore zapisuje stan rozgrywki.
// Silnik jest ten sam co w przegladarce (plik engine.js powstaje z `npm run build:functions`).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkOrders, resolveTurn, startGame, validTag, WORLD, SCENARIOS } from './engine.js';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Fail extends Error { constructor(m: string, public code = 400) { super(m); } }
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const must = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => { if (r.error) throw new Error(r.error.message); if (r.data === null || r.data === undefined) throw new Fail('Nie znaleziono', 404); return r.data as NonNullable<T>; };
const seed = () => crypto.getRandomValues(new Int32Array(1))[0]; const UUID = /^[0-9a-f-]{36}$/i;
interface Room { id: string; host_id: string; status: string; scenario: string; turn: number; settings: Record<string, unknown>; deadline: string | null; extended: boolean; resolving_at: string | null }
interface Player { user_id: string; country: string | null; ready: boolean; status: string; last_seen: string }

const getRoom = async (id: string) => must(await db.from('rooms').select('*').eq('id', id).maybeSingle()) as Room;
const getPlayers = async (id: string) => must(await db.from('room_players').select('user_id,country,ready,status,last_seen').eq('room_id', id)) as Player[];
const scenario = (r: Room) => { const s = SCENARIOS[r.scenario]; if (!s) throw new Fail('Nieznany scenariusz'); return s; };

async function resolve(room: Room, players: Player[], late: boolean) {
  if (!must(await db.rpc('srv_claim_turn', { p_room: room.id, p_turn: room.turn }))) return { resolved: false };
  try {
    const st = must(await db.from('game_states').select('state,turn').eq('room_id', room.id).single()); if (st.turn !== room.turn) return { resolved: false };
    const orders: { country: string; command: unknown }[] = []; for (let from = 0; ; from += 1000) { const page = must(await db.from('game_orders').select('country,command').eq('room_id', room.id).eq('turn', room.turn).order('id').range(from, from + 999)); orders.push(...page); if (page.length < 1000) break; }
    const missed = late ? players.filter((p) => p.status === 'active' && !p.ready).map((p) => p.user_id) : []; const aiRule = room.settings.timeoutRule === 'ai';
    const seats = players.filter((p) => p.country && p.status !== 'left').map((p) => ({ country: p.country!, ai: p.status === 'ai' || (aiRule && missed.includes(p.user_id)) }));
    const { state, rejected } = resolveTurn(WORLD, scenario(room), st.state, orders, seats, seed());
    const ok = must(await db.rpc('srv_commit_turn', { p_room: room.id, p_turn: room.turn, p_state: state, p_summary: { orders: orders.length, rejected, missed: missed.length, log: state.log.filter((e: { t: number; k: string }) => e.t === room.turn && ['war', 'peace'].includes(e.k)).slice(0, 40) }, p_finished: !!state.over, p_missed: missed })); return { resolved: ok };
  } catch (e) { await db.rpc('srv_release_turn', { p_room: room.id, p_turn: room.turn }); throw e; }
}
const everyoneReady = (p: Player[]) => { const a = p.filter((x) => x.status === 'active' && x.country); return a.length > 0 && a.every((x) => x.ready); };

async function handle(user: string, b: Record<string, unknown>) {
  if (typeof b.room !== 'string' || !UUID.test(b.room)) throw new Fail('Nieprawidłowy pokój'); const room = await getRoom(b.room); const players = await getPlayers(room.id); const me = players.find((p) => p.user_id === user); if (!me) throw new Fail('Nie należysz do tego pokoju', 403);
  switch (b.action) {
    case 'pick': {
      const tag = b.country as string | null; const late = room.status === 'running' && room.settings.lateJoin === true && !me.country; if (room.status !== 'lobby' && !late) throw new Fail('Nie można już zmienić państwa');
      if (tag !== null) { if (typeof tag !== 'string' || !validTag(scenario(room), tag, room.settings.countries === 'majors')) throw new Fail('To państwo jest niedostępne'); if (late) { const st = must(await db.from('game_states').select('state').eq('room_id', room.id).single()); if (!st.state.countries.find((c: { tag: string; alive: boolean }) => c.tag === tag)?.alive) throw new Fail('To państwo już nie istnieje'); } }
      const r = await db.from('room_players').update({ country: tag, ready: false, last_seen: new Date().toISOString() }).eq('room_id', room.id).eq('user_id', user); if (r.error) throw new Fail(r.error.code === '23505' ? 'To państwo wybrał już ktoś inny' : 'Nie udało się wybrać państwa', 409); return { ok: true };
    }
    case 'start': {
      if (room.host_id !== user) throw new Fail('Tylko host może rozpocząć grę', 403); if (room.status !== 'lobby') throw new Fail('Rozgrywka już trwa'); if (players.some((p) => !p.country)) throw new Fail('Nie wszyscy wybrali państwo'); if (players.some((p) => p.user_id !== user && !p.ready)) throw new Fail('Nie wszyscy są gotowi');
      const s = room.settings; const state = startGame(WORLD, scenario(room), players.map((p) => p.country!), { difficulty: s.difficulty, events: s.events, customize: s.customize, victory: s.victory, victoryValue: s.victoryValue }, seed()); if (!must(await db.rpc('srv_start_game', { p_room: room.id, p_state: state }))) throw new Fail('Rozgrywka już trwa'); return { ok: true };
    }
    case 'orders': {
      if (room.status !== 'running') throw new Fail('Rozgrywka nie trwa'); if (!me.country) throw new Fail('Nie masz państwa'); if (b.turn !== room.turn) return { ok: false, stale: true, turn: room.turn }; const list = b.orders as { id: string; cmd: unknown }[]; if (!Array.isArray(list) || !list.length || list.length > 60 || list.some((o) => typeof o?.id !== 'string' || !UUID.test(o.id) || JSON.stringify(o.cmd ?? null).length > 6000)) throw new Fail('Nieprawidłowe rozkazy');
      const [st, prev] = await Promise.all([db.from('game_states').select('state,turn').eq('room_id', room.id).single(), db.from('game_orders').select('client_id,command').eq('room_id', room.id).eq('turn', room.turn).eq('user_id', user).order('id').limit(1000)]); const state = must(st), before = must(prev); if (state.turn !== room.turn) return { ok: false, stale: true, turn: state.turn }; if (before.length > 900) throw new Fail('Zbyt wiele rozkazów w jednej turze', 429);
      const known = new Set(before.map((o) => o.client_id)); const fresh = list.filter((o) => !known.has(o.id)); const errs = checkOrders(WORLD, scenario(room), state.state, me.country, before.map((o) => o.command), fresh.map((o) => o.cmd)); const good = fresh.filter((_, i) => errs[i] === null); if (good.length && !must(await db.rpc('srv_add_orders', { p_room: room.id, p_turn: room.turn, p_user: user, p_country: me.country, p_orders: good }))) return { ok: false, stale: true, turn: room.turn };
      return { ok: true, errors: Object.fromEntries(fresh.flatMap((o, i) => (errs[i] ? [[o.id, errs[i]]] : []))) };
    }
    case 'ready': {
      if (room.status !== 'running') throw new Fail('Rozgrywka nie trwa'); if (b.turn !== room.turn) return { ok: false, stale: true, turn: room.turn }; if (!me.country) throw new Fail('Nie masz państwa');
      must(await db.from('room_players').update({ ready: b.on === true, status: 'active', missed: 0, last_seen: new Date().toISOString() }).eq('room_id', room.id).eq('user_id', user).select('user_id')); const now = await getPlayers(room.id); if (everyoneReady(now)) return { ok: true, ...(await resolve(room, now, false)) }; return { ok: true, resolved: false };
    }
    case 'tick': { // ktorys klient zglasza uplyw czasu; o tym, czy naprawde minal, decyduje zegar serwera
      if (room.status !== 'running' || b.turn !== room.turn) return { ok: false, stale: true, turn: room.turn }; if (everyoneReady(players)) return { ok: true, ...(await resolve(room, players, false)) }; const over = room.deadline !== null && Date.parse(room.deadline) <= Date.now();
      const absent = players.filter((p) => p.status === 'active' && p.country && !p.ready); const force = b.force === true && room.host_id === user && me.ready && absent.every((p) => Date.now() - Date.parse(p.last_seen) > 90000); if (b.force === true && !force && !over) throw new Fail('Można pominąć tylko graczy nieobecnych od półtorej minuty'); if (!over && !force) return { ok: true, resolved: false };
      if (over && room.settings.timeoutRule === 'extend' && !room.extended) { await db.rpc('srv_extend', { p_room: room.id, p_turn: room.turn, p_secs: Math.max(30, Math.round(Number(room.settings.turnLimit) / 2)) }); return { ok: true, resolved: false, extended: true }; } return { ok: true, ...(await resolve(room, players, true)) };
    }
    default: throw new Fail('Nieznana akcja');
  }
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS }); if (req.method !== 'POST') return json({ error: 'Metoda niedozwolona' }, 405);
  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''); const { data, error } = await db.auth.getUser(token); if (error || !data.user) return json({ error: 'Sesja wygasła, zaloguj się ponownie' }, 401);
    if (Number(req.headers.get('content-length') ?? 0) > 400000) return json({ error: 'Za duże żądanie' }, 413); return json(await handle(data.user.id, await req.json()));
  } catch (e) { if (e instanceof Fail) return json({ error: e.message }, e.code); console.error(e); return json({ error: 'Błąd serwera gry' }, 500); }
});
