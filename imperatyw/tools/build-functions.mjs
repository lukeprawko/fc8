// Pakuje silnik wraz z danymi mapy i scenariuszy do jednego pliku dla Edge Function.
import { build } from 'esbuild'; import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname; const ids = JSON.parse(fs.readFileSync(root + 'public/scenarios/index.json')).map((s) => s.id);
const src = `export * from ${JSON.stringify(root + 'src/authority/index.ts')};\nexport { default as WORLD } from ${JSON.stringify(root + 'public/maps/world.json')};\n${ids.map((id, i) => `import s${i} from ${JSON.stringify(`${root}public/scenarios/${id}.json`)};`).join('\n')}\nexport const SCENARIOS = {${ids.map((id, i) => `${JSON.stringify(id)}: s${i}`).join(',')}};`;
await build({ stdin: { contents: src, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', minify: true, charset: 'utf8', outfile: root + 'supabase/functions/game/engine.js' });
console.log('engine.js', (fs.statSync(root + 'supabase/functions/game/engine.js').size / 1024).toFixed(0) + ' KB');
