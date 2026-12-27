import { create } from 'zustand';
export type Screen = 'menu' | 'new' | 'scenarios' | 'load' | 'settings' | 'credits' | 'mp' | 'lobby' | 'game';
const SCREENS: Screen[] = ['menu', 'new', 'scenarios', 'load', 'settings', 'credits', 'mp', 'lobby', 'game'];
interface Toast { id: number; text: string; kind: 'info' | 'error' | 'ok'; action?: { label: string; run: () => void } }
interface App { screen: Screen; arg: string; toasts: Toast[]; go: (s: Screen, arg?: string) => void; toast: (text: string, kind?: Toast['kind'], action?: Toast['action']) => void; drop: (id: number) => void }
const parse = (): { screen: Screen; arg: string } => { const [s, a = ''] = location.hash.replace(/^#\/?/, '').split('/'); return { screen: SCREENS.includes(s as Screen) ? (s as Screen) : 'menu', arg: decodeURIComponent(a) }; };
let n = 0;
export const useApp = create<App>((set, get) => ({
  ...parse(), toasts: [], go: (screen, arg = '') => { const h = `#/${screen}${arg ? '/' + encodeURIComponent(arg) : ''}`; if (location.hash !== h) location.hash = h; else set({ screen, arg }); },
  toast: (text, kind = 'info', action) => { const id = ++n; set({ toasts: [...get().toasts.filter((t) => t.text !== text).slice(-3), { id, text, kind, action }] }); setTimeout(() => get().drop(id), action ? 9000 : 4500); }, drop: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));
window.addEventListener('hashchange', () => useApp.setState(parse()));
