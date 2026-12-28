// 案 A・G・H が、今の決まりで成り立つかを、全部の順で確かめる。使い方:node prototypes/match-stage/check.mjs
import { all, tris, kt, PLANS } from './plane.mjs';
// 決まり:スタートから順に(0039)。向きは映像で比べる(0048・0052)ので、左右が合う組は全部繋がり、箱庭での向きが違えば回して置く。窓の次の門は、マッチが先(0052)。まだ繋いでいない空間は道を止める
const TYPE = { T: { turn: 1, wall: true }, W: { turn: 0, win: true }, E: { dead: true, wall: true, win: true }, G: { turn: 0, gate: true } }, HOME = { T: 0, W: 1, E: 1, G: 0 };
const DIR = [[0, -1], [-1, 0], [0, 1], [1, 0]], N = 6, id = (a, b) => a + ',' + b, inBox = (a, b) => Math.abs(a) < N && Math.abs(b) < N && Math.abs(a - b) < N;
const cellsOf = ([n, a, b]) => (TYPE[n].gate ? [[a, b], [a, b - 1]] : [[a, b]]);
export function connect(clips, order) {
  const taken = new Set([id(5, 5)]);
  clips.forEach((c, i) => order.includes(i) || cellsOf(c).forEach(p => taken.add(id(...p))));
  const isGoal = (a, b) => a === -5 && b === -5, free = (a, b) => inBox(a, b) && !taken.has(id(a, b)) && !isGoal(a, b);
  let [p, h, last, turned] = [[5, 5], 0, null, 0];
  for (const i of order) {
    const n = clips[i][0], t = TYPE[n];
    if (t.gate && last && last.t.win) { h = (last.h + 3) % 4; p = [last.p[0] + DIR[h][0], last.p[1] + DIR[h][1]]; if (!free(...p)) return { ok: false }; taken.add(id(...p)); if (h !== HOME[n]) turned++; last = { t, p, h }; continue; }
    if (h === null) return { ok: false };
    const d = DIR[h], fits = (a, b) => free(a, b) && (!t.gate || free(a + d[0], b + d[1]));
    let a = p[0] + d[0], b = p[1] + d[1];
    if (!fits(a, b)) return { ok: false };
    if (t.wall) while (fits(a + d[0], b + d[1])) { taken.add(id(a, b)); a += d[0]; b += d[1]; }
    taken.add(id(a, b)); if (h !== HOME[n]) turned++;
    last = { t, p: [a, b], h }; p = t.gate ? [a + d[0], b + d[1]] : [a, b]; taken.add(id(...p)); h = t.dead ? null : (h + t.turn) % 4;
  }
  let [a, b] = h === null ? p : [p[0] + DIR[h][0], p[1] + DIR[h][1]];
  if (h !== null) while (free(a, b)) { a += DIR[h][0]; b += DIR[h][1]; }
  return { ok: true, goal: h === 0 && isGoal(a, b), turned, end: p };
}
const STAGES = { A: [['T', 0, 3], ['E', 2, -2], ['G', -1, 1]] };
for (const [name, clips] of Object.entries(STAGES)) {
  const win = [], dead = [], say = o => o.map(i => ({ T: '曲がる', W: '窓1', E: '窓2(行き止まり)', G: '門' })[clips[i][0]]).join(' → ');
  const walk = o => { const r = connect(clips, o); if (r.goal) return win.push(say(o) + (r.turned ? `(空間が${r.turned}回まわる)` : '(回転なし)') + ` ${o.length}/${clips.length}本`); let any = false; clips.forEach((_, i) => { if (!o.includes(i) && connect(clips, [...o, i]).ok) { any = true; walk([...o, i]); } }); if (!any) dead.push(say(o)); };
  walk([]);
  console.log(`\n案${name} ゴールに着く順 ${win.length}\n  ${win.join('\n  ')}\n 行き止まり ${dead.length}\n  ${dead.join('\n  ')}`);
}
// 案G・H:壁の上も含めて、三角のマスで数える(plane.mjs)
for (const [name, P] of Object.entries(PLANS)) {
  const wait = P.init.map(([x, y]) => tris([x + 0.5, y + 0.5, 0], [0, -1, 0], [0, 0, 1]).map(kt)), r = all(P.cl, { ...P, wait });
  console.log(`\n案${name} 設計の順 ${P.cl.map((_, i) => i + 1).join('')}\n ゴールに着く順 ${r.sol.length}:${r.sol.map(o => o.map(i => i + 1).join('')).join(' ')}\n 行き止まり ${r.dead.length}:${r.dead.map(o => o.map(i => i + 1).join('')).join(' ')}`);
}
