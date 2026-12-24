// 橋の形の決まり(src/bridge/rule.js)を、画面なしで確かめる。
//   1. どこで切っても同じ:長い橋の1マスと、同じ場所に1マスだけ置いた橋で、部品が同じ
//   2. 目盛りの上:箱の座標は、すべて 1/32 マスの倍数
//   3. 重ならない:箱どうしが体積で重ならない(描く順が箱の位置だけで決まるための条件)
//   4. 回しても同じ:x 向きの橋を90度回した形と、y 向きに作った橋で、部品が同じ
import { THEMES, build } from '../../src/bridge/rule.js';
const bad = [], key = it => JSON.stringify(it.kind === 'box' ? [it.part, Object.values(it.b).map(v => Math.round(v*1e6)/1e6)] : ['arch', it.axis, it.x, it.y, it.prof.map(p => p.map(v => Math.round(v*1e6)/1e6)), it.pier]);
const set = (items, cell) => items.filter(it => cell === undefined || it.cell === cell).map(key).sort().join('|');
for (const theme of Object.keys(THEMES)) for (const period of [1, 2, 3]) for (const H of [1, 1.5, 2.5]) { const tag = `${theme} 周期${period} 高さ${H}`;
  for (const ax of ['x', 'y']) { const cells = [0,1,2,3,4,5].map(i => ax === 'x' ? { x:i-2, y:1 } : { x:1, y:i-2 }), long = build({ theme, H, cells }, { period });
    cells.forEach((c, i) => { const one = build({ theme, H, cells:[c], axis:ax }, { period }); if (set(long, i) !== set(one)) bad.push(`${tag}:${ax} 向きの ${i} マス目が、1マスだけのときと違う`); });
    const boxes = long.filter(it => it.kind === 'box');
    for (const it of boxes) for (const v of Object.values(it.b)) if (Math.abs(v*32-Math.round(v*32)) > 1e-6 && it.part !== 'deck' && it.part !== 'girder' && it.part !== 'pier') bad.push(`${tag}:${it.part} が目盛りの上にない(${v})`);
    const all = long.map(it => it.b); for (let i = 0; i < all.length; i++) for (let j = i+1; j < all.length; j++) { const a = all[i], b = all[j], e = 1e-9;
      if (a.x0 < b.x1-e && b.x0 < a.x1-e && a.y0 < b.y1-e && b.y0 < a.y1-e && a.z0 < b.z1-e && b.z0 < a.z1-e) bad.push(`${tag}:${ax} 向きで、${long[i].part || 'arch'} と ${long[j].part || 'arch'} が重なる`); } }
  // L字:角も含めて重ならない
  const L = build({ theme, H, cells:[{x:0,y:2},{x:1,y:2},{x:2,y:2},{x:2,y:1},{x:2,y:0}] }, { period }).map(it => it.b);
  for (let i = 0; i < L.length; i++) for (let j = i+1; j < L.length; j++) { const a = L[i], b = L[j], e = 1e-9; if (a.x0 < b.x1-e && b.x0 < a.x1-e && a.y0 < b.y1-e && b.y0 < a.y1-e && a.z0 < b.z1-e && b.z0 < a.z1-e) bad.push(`${tag}:L字で部品が重なる`); }
  // 回しても同じ:(x,y) → (y,x) に入れ替えた形(入れ替えは、足や柱の並びを変えない)
  const bx = build({ theme, H, cells:[{x:0,y:0},{x:1,y:0},{x:2,y:0}] }, { period }), by = build({ theme, H, cells:[{x:0,y:0},{x:0,y:1},{x:0,y:2}] }, { period });
  const swap = it => it.kind === 'box' ? { ...it, b:{ x0:it.b.y0, x1:it.b.y1, y0:it.b.x0, y1:it.b.x1, z0:it.b.z0, z1:it.b.z1 } } : { ...it, axis:it.axis === 'x' ? 'y' : 'x', x:it.y, y:it.x };
  if (set(bx.map(swap)) !== set(by)) bad.push(`${tag}:x 向きと y 向きで形が違う`); }
if (bad.length) { console.error('橋の形の決まり:NG\n' + [...new Set(bad)].slice(0, 30).join('\n')); process.exit(1); }
console.log('橋の形の決まり:OK(どこで切っても同じ、目盛りの上、重ならない、向きを変えても同じ)');
