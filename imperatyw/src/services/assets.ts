import { World, type Scenario, type WorldMeta } from '../game/engine/index.ts';
import { decodeGeometry, type Geometry } from '../game/map/geometry.ts';
const BASE = import.meta.env.BASE_URL;
export const asset = (p: string) => BASE + p;
export interface MapAssets { world: World; geo: Geometry; relief: ImageBitmap | null; rivers: number[][] }
export interface ScenarioInfo { id: string; name: string; subtitle: string; desc: string; era: string; countries: number; majors: string[] }
async function get(p: string) { const r = await fetch(asset(p)); if (!r.ok) throw new Error(`Nie udało się pobrać ${p} (${r.status})`); return r; }
let map: Promise<MapAssets> | null = null;
export function loadMap(): Promise<MapAssets> {
  return (map ??= (async () => {
    const [meta, bin, rivers, relief] = await Promise.all([get('maps/world.json').then((r) => r.json() as Promise<WorldMeta>), get('maps/world.bin').then((r) => r.arrayBuffer()), get('maps/rivers.json').then((r) => r.json() as Promise<number[][]>), get('maps/relief.webp').then((r) => r.blob()).then((b) => createImageBitmap(b)).catch(() => null), document.fonts.load('700 20px "Alegreya SC"', 'ŻółwA'), document.fonts.load('600 12px "IBM Plex Sans Condensed"', 'ŻółwA')]);
    const world = new World(meta); return { world, geo: decodeGeometry(bin, world.n), relief, rivers };
  })().catch((e) => { map = null; throw e; }));
}
const cache = new Map<string, Promise<Scenario>>();
export function loadScenario(id: string): Promise<Scenario> { let p = cache.get(id); if (!p) { p = get(`scenarios/${encodeURIComponent(id)}.json`).then((r) => r.json()); p.catch(() => cache.delete(id)); cache.set(id, p); } return p; }
let idx: Promise<ScenarioInfo[]> | null = null; export const loadIndex = () => (idx ??= get('scenarios/index.json').then((r) => r.json()));
