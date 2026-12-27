import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteSave, exportSave, importSave, listSaves, readSave, type SaveMeta } from '../../services/saves.ts';
import { loadIndex, type ScenarioInfo } from '../../services/assets.ts';
import { startFromSave } from '../../store/game.ts';
import { useApp } from '../../store/app.ts';
import { fmtDate } from '../../game/engine/util.ts';
import { Flag } from '../Flag.tsx';
import { Icon } from '../Icon.tsx';
import { Back } from './Settings.tsx';
import { Loading } from '../ui.tsx';
export function LoadScreen() {
  const [l, setL] = useState<SaveMeta[] | null>(null), [idx, setIdx] = useState<ScenarioInfo[]>([]), [busy, setBusy] = useState(false); const toast = useApp((s) => s.toast); const file = useRef<HTMLInputElement>(null); const err = useCallback((e: unknown) => toast((e as Error).message || 'Błąd zapisu', 'error'), [toast]); const refresh = useCallback(() => listSaves().then(setL).catch((e) => { setL([]); err(e); }), [err]); useEffect(() => { void refresh(); loadIndex().then(setIdx).catch(() => {}); }, [refresh]);
  const load = async (m: SaveMeta) => { setBusy(true); try { const s = await readSave(m.id); await startFromSave(s.state, m.tag, m.id); } catch (e) { err(e); setBusy(false); } }; if (busy) return <Loading text="Wczytywanie zapisu" />;
  return <main className="sheet"><Back>Wczytaj grę</Back>{l?.length === 0 && <p className="note">Nie masz jeszcze żadnych zapisów. Gra zapisuje się sama co kilka tur.</p>}<div className="saves">{l?.map((m) => <div className="save" key={m.id}><button className="grow" onClick={() => void load(m)}><Flag code={m.flag} w={48} /><span><b>{m.name}</b><small>{m.country} · {idx.find((x) => x.id === m.scenario)?.name ?? m.scenario} · tura {m.turn} · {fmtDate(m.day)}</small><small>{new Date(m.ts).toLocaleString('pl-PL')}</small></span></button><button className="btn" title="Pobierz plik zapisu" aria-label="Pobierz plik zapisu" onClick={() => exportSave(m.id).catch(err)}><Icon n="save" s={15} /></button><button className="btn danger" title="Usuń zapis" aria-label="Usuń zapis" onClick={() => { if (confirm(`Usunąć zapis „${m.name}”?`)) deleteSave(m.id).then(refresh).catch(err); }}><Icon n="trash" s={15} /></button></div>)}</div><input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importSave(f).then(refresh).then(() => toast('Zapis dodany', 'ok')).catch(() => toast('To nie jest prawidłowy plik zapisu', 'error')); e.target.value = ''; }} /><button className="btn" onClick={() => file.current?.click()}>Wczytaj z pliku</button></main>;
}
