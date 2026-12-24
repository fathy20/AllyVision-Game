// Everything Ally says. "Ask Ally" joins two clips: an object and a distance.
import { T, L } from '../src/text.js';
const spoken = ['d3', 'w1', 'wSign', 'wTable', 'wCone', 'wBeam', 'wScoot', 'wWait', 'wGo', 'wIn', 'o1', 'o2', 'oWet', 'oTrol', 'oCol', 'p2', 'clear'];
const objects = Object.keys(L).filter((k) => k !== 'curb' && k !== 'redlight');
export const lines = [...spoken.map((k) => T[k][0]), ...objects.map((k) => `${L[k][0]},`), ...[1, 2, 3, 4, 5, 6].map((d) => `${d} ${d > 1 ? 'metres' : 'metre'} ahead.`)];
if (process.argv[2] === '--print') console.log(JSON.stringify(lines));
