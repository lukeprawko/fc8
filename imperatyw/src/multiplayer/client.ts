import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { asset } from '../services/assets.ts';
import type { Rules } from '../game/types.ts';
export interface RoomSettings extends Rules { turnLimit: number; timeoutRule: 'proceed' | 'ai' | 'extend'; countries: 'all' | 'majors'; lateJoin: boolean }
export interface Room { id: string; code: string; name: string; host_id: string; is_private: boolean; has_password: boolean; scenario: string; max_players: number; status: 'lobby' | 'running' | 'finished'; settings: RoomSettings; turn: number; deadline: string | null; updated_at: string; resolving_at: string | null }
export interface Player { room_id: string; user_id: string; nick: string; country: string | null; ready: boolean; status: 'active' | 'ai' | 'left'; missed: number; last_seen: string; joined_at: string }
export interface Message { id: number; user_id: string; nick: string; body: string; created_at: string }
let p: Promise<SupabaseClient | null> | null = null; let base = '', key = '';
/** Adres i klucz publiczny z builda (VITE_*) albo z pliku config.json obok gry. Klucz service_role nigdy tu nie trafia. */
export function getClient(): Promise<SupabaseClient | null> {
  return (p ??= (async () => { let url = import.meta.env.VITE_SUPABASE_URL ?? '', anon = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''; if (!url || !anon) { try { const c = await (await fetch(asset('config.json'), { cache: 'no-cache' })).json(); url = c.supabaseUrl || ''; anon = c.supabaseAnonKey || ''; } catch { /* brak pliku */ } } if (!url || !anon) return null; base = url.replace(/\/$/, ''); key = anon; return createClient(base, key, { auth: { storageKey: 'imperatyw.auth', detectSessionInUrl: false }, realtime: { heartbeatIntervalMs: 15000 } }); })());
}
export class ServerError extends Error { retry: boolean; constructor(m: string, retry = false) { super(m); this.retry = retry; } }
export async function game<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { ok?: boolean; stale?: boolean; resolved?: boolean }> {
  const c = await getClient(); const s = (await c!.auth.getSession()).data.session; if (!s) throw new ServerError('Zaloguj się ponownie'); let r: Response; try { r = await fetch(`${base}/functions/v1/game`, { method: 'POST', headers: { Authorization: `Bearer ${s.access_token}`, apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new ServerError('Brak połączenia z serwerem', true); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new ServerError(j.error ?? `Błąd serwera (${r.status})`, r.status >= 500); return j;
}
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> { const c = await getClient(); const { data, error } = await c!.rpc(fn, args); if (error) throw new ServerError(/fetch|network/i.test(error.message) ? 'Brak połączenia z serwerem' : /violates check/.test(error.message) ? 'Nieprawidłowa nazwa lub ustawienia pokoju' : error.message); return data as T; }
