// Everything spoken in the game and who says it. "Ask Ally" joins two clips: an object and a distance.
import { T, L } from '../src/text.js';
const ally = ['d3', 'w1', 'wSign', 'wTable', 'wCone', 'wBeam', 'wScoot', 'wWait', 'wGo', 'wIn', 'o1', 'o2', 'oWet', 'oTrol', 'oCol', 'p2', 'clear'];
const adam = ['b1', 'b2', 'bHead', 'bBump', 'bBump2', 'bEnd', 'bAsk', 'd1', 'd2', 'd4', 's1', 's2', 's3', 'wBeam2', 'wBench', 'o3', 'oEnd2', 'p1', 'p3', 'p4', 'e1', 'e2'];
const objects = Object.keys(L).filter((k) => k !== 'curb' && k !== 'redlight');
const by = (who, keys) => keys.map((k) => ({ who, key: T[k][0], say: T[k][0].replace(/^(Salma|Colleague): /, '') }));
export const lines = [
  ...by('ally', ally), ...objects.map((k) => ({ who: 'ally', key: `${L[k][0]},`, say: `${L[k][0]},` })), ...[1, 2, 3, 4, 5, 6].map((d) => `${d} ${d > 1 ? 'metres' : 'metre'} ahead.`).map((t) => ({ who: 'ally', key: t, say: t })),
  ...by('adam', adam), ...by('salma', ['bSalma', 'bSalma2']), ...by('colleague', ['oEnd']),
];
if (process.argv[2] === '--print') console.log(JSON.stringify(lines));
