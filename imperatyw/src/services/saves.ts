import { openDB, type IDBPDatabase } from 'idb';
import type { GameState } from '../game/types.ts';
export interface SaveMeta { id: string; name: string; scenario: string; country: string; flag: string; tag: string; turn: number; day: number; ts: number; auto: boolean }
let db: Promise<IDBPDatabase> | null = null;
const open = () => (db ??= openDB('imperatyw', 1, { upgrade(d) { d.createObjectStore('meta', { keyPath: 'id' }); d.createObjectStore('state'); } }));
export async function saveGame(s: GameState, me: number, name: string, id: string, auto = false) {
  const C = s.countries[me]; const m: SaveMeta = { id, name, scenario: s.scenario, country: C.name, flag: C.flag, tag: C.tag, turn: s.turn, day: s.day, ts: Date.now(), auto }; const d = await open(); const tx = d.transaction(['meta', 'state'], 'readwrite'); await Promise.all([tx.objectStore('meta').put(m), tx.objectStore('state').put(JSON.stringify(s), id), tx.done]); return m;
}
export async function listSaves(): Promise<SaveMeta[]> { return ((await (await open()).getAll('meta')) as SaveMeta[]).sort((a, b) => b.ts - a.ts); }
export async function readSave(id: string): Promise<{ meta: SaveMeta; state: GameState }> { const d = await open(); const meta = (await d.get('meta', id)) as SaveMeta | undefined, raw = (await d.get('state', id)) as string | undefined; if (!meta || !raw) throw new Error('Zapis nie istnieje'); return { meta, state: JSON.parse(raw) }; }
export async function deleteSave(id: string) { const d = await open(); await Promise.all([d.delete('meta', id), d.delete('state', id)]); }
export async function exportSave(id: string) { const s = await readSave(id); const u = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' })); const a = document.createElement('a'); a.href = u; a.download = `imperatyw-${s.meta.country.replace(/\s+/g, '-')}-tura-${s.meta.turn}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
export async function importSave(f: File) { const s = JSON.parse(await f.text()) as { meta: SaveMeta; state: GameState }; if (s?.state?.v !== 1 || !Array.isArray(s.state.owner) || !Array.isArray(s.state.countries) || !s.meta?.tag) throw new Error('To nie jest plik zapisu gry'); const me = s.state.countries.findIndex((c) => c.tag === s.meta.tag); if (me < 0) throw new Error('Uszkodzony plik zapisu'); return saveGame(s.state, me, String(s.meta.name).slice(0, 60), crypto.randomUUID()); }
