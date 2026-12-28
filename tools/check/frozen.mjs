// 前の形の控え(frozen/)が、写したときから変わっていないかを確かめる。外のファイルを読んでいないかも見る。
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const problems = [];
const filesIn = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? filesIn(p) : [p]; });

for (const name of readdirSync('frozen').filter(f => statSync(join('frozen', f)).isDirectory())) {
  const root = join('frozen', name), list = join(root, 'SHA256SUMS');
  if (!existsSync(list)) { problems.push(`${list} がありません`); continue; }
  const want = new Map(readFileSync(list, 'utf8').trim().split('\n').map(l => { const [sum, f] = l.split(/\s+/); return [join(root, f), sum]; }));
  const have = filesIn(root).filter(f => f !== list);
  for (const f of have) {
    if (!want.has(f)) problems.push(`${f} が増えています`);
    else if (createHash('sha256').update(readFileSync(f)).digest('hex') !== want.get(f)) problems.push(`${f} が変わっています`);
    if (!/\.(js|html)$/.test(f)) continue;
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:from|import|src=|new URL\()\s*\(?\s*['"`](\.[^'"`$]+)/g)) if (relative(root, join(dirname(f), m[1])).startsWith('..')) problems.push(`${f} が、控えの外を読んでいます:${m[1]}`);
  }
  for (const f of want.keys()) if (!have.includes(f)) problems.push(`${f} が無くなっています`);
}

if (problems.length) {
  console.log('前の形の控え(frozen/)は変えない決まりです。');
  problems.forEach(p => console.log('  ' + p));
  process.exit(1);
}
console.log('OK  前の形の控え(変わっていない)');
