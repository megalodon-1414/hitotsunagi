// 「撮る場所を探す → 繋ぐ」の面の確かめ(画面なし)。src/data/find/ の全部の面で、全部の順と画角を試す
//   解き方は1通りだけ。外れは、支えが無くて落ちるか、向き合ってぶつかるかだけ。伸びる道と待つ空間が、見た目のマスで重ならない
import { readdirSync, readFileSync } from 'node:fs';
import { solve, overlaps } from '../../src/rules/find.js';

const DIR = 'src/data/find/', read = f => JSON.parse(readFileSync(DIR + f, 'utf8')), problems = [];
const names = readdirSync(DIR).filter(f => f.endsWith('.json') && f !== 'index.json').map(f => f.slice(0, -5));
for (const n of names) {
  const stage = read(n + '.json'), { wins, fails } = solve(stage), over = overlaps(stage), ng = m => problems.push(`${n}:${m}`);
  if (wins.length !== 1) ng(`解き方が1通りではない(${wins.length}通り)${wins.map(w => w.join(' → ')).join(' / ')}`);
  else if (wins[0].map(w => w.split(':')[0]).join() !== stage.hint.join()) ng(`hint が、解き方の順と違う ${wins[0].join(' → ')}`);
  for (const f of fails.filter(f => f.bad)) ng(`${f.seq.join(' → ')} ${f.why}`);
  for (const o of over) ng(`重なり ${o}`);
  console.log(`   面 ${n}:${wins.map(w => w.join(' → ')).join(' / ')}(外れ ${fails.length} 通り)`);
}
const { order, later = [] } = read('index.json');
for (const n of [...order, ...later]) if (!names.includes(n)) problems.push(`index.json の順番にある ${n} の面が無い`);

if (problems.length) {
  console.log('撮る場所を探す面に、合わない所があります。');
  problems.forEach(p => console.log('  ' + p));
  process.exit(1);
}
console.log('OK  撮る場所を探す面(解き方は1通り)');
