import fs from 'node:fs';
import { World, newGame, type Rules, type Scenario } from '../../src/game/engine/index.ts';
const root = new URL('../../public/', import.meta.url); const read = (p: string) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
export const meta = read('maps/world.json'); export const world = new World(meta); const c = new Map<string, Scenario>();
export const scenario = (id: string): Scenario => { let s = c.get(id); if (!s) c.set(id, (s = read(`scenarios/${id}.json`) as Scenario)); return s; };
export const start = (id: string, humans: string[] = [], rules: Partial<Rules> = {}, seed = 5) => newGame(world, scenario(id), { humans, rules, seed });
export const prov = (n: string) => { const i = meta.provinces.findIndex((p: { n: string }) => p.n === n); if (i < 0) throw new Error('brak prowincji ' + n); return i; };
