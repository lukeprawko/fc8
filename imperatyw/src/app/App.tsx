import { lazy, Suspense, useEffect } from 'react';
import { useApp } from '../store/app.ts';
import { useSettings } from '../store/settings.ts';
import { useGame } from '../store/game.ts';
import { MenuScreen } from '../components/screens/Menu.tsx';
import { NewGameScreen, ScenariosScreen } from '../components/screens/NewGame.tsx';
import { LoadScreen } from '../components/screens/Load.tsx';
import { CreditsScreen, SettingsScreen } from '../components/screens/Settings.tsx';
import { GameScreen } from '../components/game/GameScreen.tsx';
import { Loading } from '../components/ui.tsx';
const Online = lazy(() => import('../multiplayer/Online.tsx'));
export function App() {
  const { screen, arg, toasts, drop } = useApp(); const scale = useSettings((s) => s.uiScale), mode = useGame((s) => s.mode); useEffect(() => { document.documentElement.style.setProperty('--ui', String(scale)); }, [scale]);
  const online = screen === 'mp' || screen === 'lobby' || (screen === 'game' && (mode === 'mp' || !!arg));
  return <>{online ? <Suspense fallback={<Loading text="Łączenie" />}><Online /></Suspense> : screen === 'game' ? <GameScreen /> : screen === 'new' ? <NewGameScreen arg={arg} /> : screen === 'scenarios' ? <ScenariosScreen /> : screen === 'load' ? <LoadScreen /> : screen === 'settings' ? <SettingsScreen /> : screen === 'credits' ? <CreditsScreen /> : <MenuScreen />}<div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`} onClick={() => drop(t.id)}><span>{t.text}</span>{t.action && <button className="btn small" onClick={t.action.run}>{t.action.label}</button>}</div>)}</div></>;
}
