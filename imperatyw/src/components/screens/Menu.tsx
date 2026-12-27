import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../store/app.ts';
import { listSaves, readSave, type SaveMeta } from '../../services/saves.ts';
import { startFromSave } from '../../store/game.ts';
import { usePreview } from './CountryPicker.tsx';
import { MapView } from '../MapView.tsx';
import type { MapRenderer } from '../../game/map/renderer.ts';
export function MenuScreen() {
  const go = useApp((s) => s.go), toast = useApp((s) => s.toast); const { d } = usePreview('e1444'); const [last, setLast] = useState<SaveMeta | null>(null); const r = useRef<MapRenderer | null>(null); useEffect(() => { listSaves().then((l) => setLast(l[0] ?? null)).catch(() => {}); }, []);
  const cont = async () => { if (!last) return; try { const s = await readSave(last.id); await startFromSave(s.state, last.tag, last.id); } catch (e) { toast((e as Error).message, 'error'); } };
  return <main className="menu"><div className="menu-map" aria-hidden="true">{d && <MapView assets={d.a} g={d.g} ver={0} me={-1} mode="political" showArmies={false} interactive={false} start={[innerWidth > 900 ? 4300 : 4420, 960, innerWidth > 900 ? 2.1 : 1.6]} api={(x) => { r.current = x; }} />}</div><div className="menu-col"><h1>Imperatyw</h1><p>Strategia na mapie świata</p><nav>{last && <button className="cont" onClick={() => void cont()}><b>Kontynuuj</b><small>{last.country}, tura {last.turn}</small></button>}<button onClick={() => go('new')}>Singleplayer</button><button onClick={() => go('mp')}>Multiplayer</button><button onClick={() => go('scenarios')}>Scenariusze</button><button onClick={() => go('load')}>Wczytaj grę</button><button onClick={() => go('settings')}>Ustawienia</button><button onClick={() => go('credits')}>Twórcy</button></nav></div></main>;
}
