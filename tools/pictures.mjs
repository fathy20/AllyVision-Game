// Lists the packed pictures so the game can load them by name. Run after pack-textures.py.
import { readdirSync, writeFileSync } from 'node:fs';
const list = (d) => readdirSync(`assets/${d}`).filter((f) => f.endsWith('.webp')).sort();
const all = ['people', 'surfaces'].flatMap((d) => list(d).map((f) => [d, f.slice(0, -5)]));
writeFileSync('src/pictures.js', `// Written by tools/pictures.mjs.\n${all.map(([d, n], i) => `import p${i} from '../assets/${d}/${n}.webp';`).join('\n')}\nexport const PICTURES = {\n${all.map(([, n], i) => `  ${n}: p${i},`).join('\n')}\n};\n`);
console.log(all.length, 'pictures');
