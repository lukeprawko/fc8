import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadMap, type MapAssets } from '../../services/assets.ts';
import { useGame, toggleAuto } from '../../store/game.ts';
import { useApp } from '../../store/app.ts';
import { useSettings } from '../../store/settings.ts';
import { MapView } from '../MapView.tsx';
import type { MapRenderer } from '../../game/map/renderer.ts';
import { MAP_MODES } from '../../game/map/modes.ts';
import { reachable } from '../../game/map/path.ts';
import { odds } from '../../game/battles/battle.ts';
import { provinceIncome } from '../../game/economy/economy.ts';
import { canDeclare } from '../../game/engine/commands.ts';
import { TERRAIN } from '../../game/data.ts';
import { Game } from '../../game/engine/game.ts';
import { gold, num, people, troops } from '../../utils/format.ts';
import { BottomBar, Rail, TopBar } from './TopBar.tsx';
import { ArmyPanel, ProvincePanel } from './Selection.tsx';
import { ArmiesPanel, CountryPanel, DiplomacyPanel, EconomyPanel, LogPanel, RankingPanel, TechPanel } from './Panels.tsx';
import { Alerts, TermsPanel } from './Dialogs.tsx';
import { Loading, Modal } from '../ui.tsx';
import { Flag } from '../Flag.tsx';
import { SettingsForm } from '../screens/Settings.tsx';

export function GameScreen({ end, chat, unread, overlay, onQuit }: { end?: ReactNode; chat?: ReactNode; unread?: number; overlay?: ReactNode; onQuit?: () => void }) {
  const S = useGame(); const { g, me, ver, armies, prov, panel, draft, mapMode, menu, turnTick, fly, mode } = S; const [assets, setAssets] = useState<MapAssets | null>(null); const api = useRef<MapRenderer | null>(null); const toast = useApp((s) => s.toast), go = useApp((s) => s.go);
  useEffect(() => { loadMap().then(setAssets).catch((e) => toast(String(e.message), 'error')); }, [toast]); useEffect(() => { if (!g && mode === 'sp') go('menu'); }, [g, go, mode]);
  const reach = useMemo(() => { if (!g || armies.length !== 1 || draft) return null; const a = g.army(armies[0]); return a ? reachable(g, a) : null; }, [g, armies, ver, draft]); const pick = useMemo(() => (draft ? new Set([...draft.give, ...draft.take]) : null), [draft]);

  const onProvince = useCallback((p: number, e: { shift: boolean; right: boolean }) => {
    const s = useGame.getState(), G = s.g; if (!G) return; if (s.draft) { const d = s.draft, o = p < G.w.land ? G.s.owner[p] : -1; if (o === d.to) useGame.setState({ draft: { ...d, take: d.take.includes(p) ? d.take.filter((x) => x !== p) : [...d.take, p] } }); else if (o === s.me && d.kind !== 'ultimatum') useGame.setState({ draft: { ...d, give: d.give.includes(p) ? d.give.filter((x) => x !== p) : [...d.give, p] } }); return; }
    if (s.armies.length && !e.right) {
      const first = G.army(s.armies[0]); if (first && first.p === p) { s.selectProv(p); return; } let ok = 0, err = ''; for (const id of s.armies) { const r = s.cmd({ t: 'move', a: id, to: p }, true); if (r.ok) ok++; else err = r.error; }
      if (!ok && err) { const o = p < G.w.land ? G.s.ctrl[p] : -1; const w = o >= 0 && o !== s.me && !canDeclare(G, s.me, o); toast(err, 'error', w ? { label: 'Dyplomacja', run: () => s.openCountry(o) } : undefined); } return;
    } s.selectProv(p);
  }, [toast]);
  const onArmies = useCallback((ids: number[], shift: boolean) => { const s = useGame.getState(); if (s.draft) return; s.selectArmies(shift ? [...new Set([...s.armies, ...ids])] : ids); }, []);
  const tip = useCallback((p: number) => { const s = useGame.getState(), G = s.g; if (!G) return null; const land = p < G.w.land; const o = land ? G.s.owner[p] : -1; const ar = G.armiesAt(p); const by = new Map<number, number>(); for (const a of ar) by.set(a.c, (by.get(a.c) ?? 0) + Game.size(a.u)); const at = s.armies.map((i) => G.army(i)).filter((x) => !!x); const fight = at.length > 0 && land && G.enter(s.me, p) === 2; const r = fight ? odds(G, at, p) : 0;
    return <><b>{G.w.name(p)}</b>{land && <span className="tn">{o >= 0 ? <><Flag code={G.ctry(o).flag} w={18} />{G.ctry(o).name}</> : 'Ziemie niczyje'}</span>}{land && s.mapMode === 'population' && <span>Ludność: {people(G.s.pop[p])}</span>}{land && s.mapMode === 'economy' && <span>Dochód: {gold(provinceIncome(G, p))}</span>}{land && s.mapMode === 'terrain' && <span>{TERRAIN[G.w.meta.provinces[p].t!].name}</span>}{land && s.mapMode === 'diplomacy' && o >= 0 && o !== s.me && <span>Relacje: {num(G.opinion(s.me, o))}</span>}{[...by].map(([c, n]) => <span key={c}>{G.ctry(c).name}: {troops(n)}</span>)}{fight && <span className={r > 1.15 ? 'good' : r < 0.85 ? 'bad' : 'mid'}>Szanse ataku: {r > 20 ? 'pewne zwycięstwo' : `${num(r, 1)} : 1`}</span>}</>; }, []);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return; const s = useGame.getState(); if (e.key === 'Escape') { if (s.draft) useGame.setState({ draft: null }); else if (s.armies.length) useGame.setState({ armies: [] }); else if (s.prov >= 0) useGame.setState({ prov: -1 }); else if (s.panel) useGame.setState({ panel: null }); else useGame.setState({ menu: !s.menu }); } else if (e.key === 'Enter' && s.mode === 'sp' && !document.querySelector('.modal') && (e.target as HTMLElement).tagName !== 'BUTTON') void s.endTurn(); else if (e.key.toLowerCase() === 'p' && s.mode === 'sp') toggleAuto(); else if (/^[1-6]$/.test(e.key)) useGame.setState({ mapMode: MAP_MODES[+e.key - 1].id }); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  if (!assets || !g) return <Loading text={mode === 'mp' ? 'Łączenie z rozgrywką' : undefined} />; const P = draft ? <TermsPanel /> : panel === 'country' ? <CountryPanel /> : panel === 'economy' ? <EconomyPanel /> : panel === 'tech' ? <TechPanel /> : panel === 'army' ? <ArmiesPanel /> : panel === 'diplomacy' ? <DiplomacyPanel /> : panel === 'ranking' ? <RankingPanel /> : panel === 'log' ? <LogPanel /> : panel === 'chat' ? chat : null;
  return <div className="game"><MapView assets={assets} g={g} ver={ver} me={me} mode={mapMode} selected={prov} armies={armies} reach={reach} pick={pick} tick={turnTick} fly={fly} onProvince={onProvince} onArmies={onArmies} tooltip={tip} api={(r) => { api.current = r; const c = assets.world.meta.provinces[g.s.countries[me].cap]; r.jump(c.x, c.y, 1.9); }} /><TopBar /><Rail chat={!!chat} unread={unread} />{P}{!draft && (armies.length ? <ArmyPanel /> : prov >= 0 ? <ProvincePanel /> : null)}<Alerts /><BottomBar zoom={(f) => { const r = api.current; if (r) r.zoomAt(innerWidth / 2, innerHeight / 2, f); }} end={end} />{overlay}{menu && <GameMenu onQuit={onQuit} />}{g.s.over && <Over />}</div>;
}
function Over() { const { g, me } = useGame(); const [hide, setHide] = useState(false); const o = g!.s.over!; if (hide) return null; const w = g!.ctry(o.winner); return <Modal title={o.winner === me ? 'Zwycięstwo' : g!.ctry(me).alive ? 'Koniec rozgrywki' : 'Twoje państwo upadło'} onClose={() => setHide(true)}><div className="crest"><Flag code={w.flag} w={90} /><div><h3>{w.name}</h3><p>{o.reason}. Tura {g!.s.turn}.</p></div></div><div className="acts end"><button className="btn" onClick={() => setHide(true)}>Obejrzyj mapę</button><button className="btn on" onClick={() => { useGame.getState().quit(); useApp.getState().go('menu'); }}>Menu główne</button></div></Modal>; }
function GameMenu({ onQuit }: { onQuit?: () => void }) {
  const { mode, save, g, me } = useGame(); const go = useApp((s) => s.go); const [v, setV] = useState<'main' | 'save' | 'set'>('main'); const [name, setName] = useState(`${g!.ctry(me).name}, tura ${g!.s.turn}`); const close = () => useGame.setState({ menu: false }); const leave = async (to: 'menu' | 'load') => { if (mode === 'sp') { if (useSettings.getState().autosave) await save().catch(() => {}); useGame.getState().quit(); go(to); } else onQuit?.(); };
  return <Modal title={v === 'main' ? 'Menu' : v === 'save' ? 'Zapisz grę' : 'Ustawienia'} onClose={v === 'main' ? close : () => setV('main')}>{v === 'main' && <div className="acts col"><button className="btn on" onClick={close}>Wróć do gry</button>{mode === 'sp' ? <><button className="btn" onClick={() => setV('save')}>Zapisz grę</button><button className="btn" onClick={() => void leave('load')}>Wczytaj grę</button></> : <button className="btn" onClick={() => { void save(`Online: ${g!.ctry(me).name}, tura ${g!.s.turn}`); close(); }}>Zapisz kopię do gry solo</button>}<button className="btn" onClick={() => setV('set')}>Ustawienia</button><button className="btn danger" onClick={() => void leave('menu')}>{mode === 'sp' ? 'Zapisz i wyjdź' : 'Wyjdź do lobby'}</button></div>}{v === 'save' && <><label className="field"><span>Nazwa zapisu</span><input value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} /></label><div className="acts end"><button className="btn on" onClick={() => { save(name.trim() || g!.ctry(me).name).then(close).catch(() => useApp.getState().toast('Nie udało się zapisać gry', 'error')); }}>Zapisz</button></div></>}{v === 'set' && <SettingsForm />}</Modal>;
}
