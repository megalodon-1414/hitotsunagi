// 画角を探す試作の、面の確かめ(画面なし)。node prototypes/angle-play/check.mjs
import { STAGES } from './stages.js';
import { solve, overlaps, idleExtent } from './rules.js';
let bad = 0;
for (const [n, s] of Object.entries(STAGES)) {
  const { wins, fails } = solve(s),
    o = overlaps(s);
  console.log(`面${n}:解き方 ${wins.length} 通り ${wins.map(w => w.join(' → ')).join(' / ')}`);
  for (const f of fails) console.log('  ', f.seq.join(' → '), f.why);
  console.log('   伸びる長さ', s.spaces.map(x => x.id + JSON.stringify(idleExtent(s, x, []))).join(' '), '重なり', o.join('、') || 'なし');
  if (wins.length !== 1 || o.length || fails.some(f => f.bad)) bad++; // 解き方は1通り。外れは、壁に当たるか、向き合うかだけ
}
process.exit(bad ? 1 : 0);
