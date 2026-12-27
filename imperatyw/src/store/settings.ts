import { create } from 'zustand';
import { DEFAULT_MAP_OPTIONS, type MapOptions } from '../game/map/renderer.ts';
export interface Settings extends MapOptions { uiScale: number; autosave: number; pauseOnEvents: boolean; confirmTurn: boolean }
const DEF: Settings = { ...DEFAULT_MAP_OPTIONS, uiScale: 1, autosave: 3, pauseOnEvents: true, confirmTurn: false };
const read = (): Settings => { try { return { ...DEF, ...JSON.parse(localStorage.getItem('imperatyw.settings') ?? '{}') }; } catch { return DEF; } };
export const useSettings = create<Settings & { set: (p: Partial<Settings>) => void }>((set, get) => ({ ...read(), set: (p) => { set(p); const { set: _s, ...rest } = get(); void _s; try { localStorage.setItem('imperatyw.settings', JSON.stringify(rest)); } catch { /* prywatny tryb */ } } }));
