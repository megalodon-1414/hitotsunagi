// ステージ(スケッチの書き出し)を、遊べる形に直す。画面なし。
//   buildLevel(stage):型を読み取り、カメラ空間の部品の設定(act、din、dout…)に直す。スタートとゴールも、カメラ空間として持つ
//   stateOf(level, order, goalLinked):順番 order(カメラ空間の番号の列)で繋いだときの、置き場所・道・人物の道筋。goalLinked は、ゴールの映像まで繋いだか
//     道のマスの fade は、その向きへ向かって、だんだん透明に描くという印(0051)
// 座標:平らな箱庭(a, b)を、そのまま高さ 0 の (x, y) として使う(並行投影なので、同じ見た目になる)。
// 高さ:階段は、上がった先を「見た目で同じ場所の、高さ 0」に置き直す(1つ上がるごとに (-1,-1) ずれる)。だから道はいつも高さ 0 から始まる。
//   空間の中だけは、本当の高さで持つ(shape)。映像は、空間ごとに本当の高さで撮るので、前後の道にいる人物の持ち上げ方を near に入れておく
//   回して置く空間は、回した形を shapes[回した回数] に持つ。rots が、今の順での回した回数
//   グラフィックマッチ(窓 → 門):over[窓] = 門。窓の空間は上書きされて消える。道筋は、窓の前まで歩いて、そこから門の映像の続きを歩く。
//     切り替わる線には cut(前の空間の番号)、窓の前で枠の方へ向き直る線には face が付く。open は、上書きした空間で、入口の代わりに開ける側
//   梯子など真上・真下の動きは、まだ扱えない(problems に入る)
import { deriveTypes, simulate, allOrders, checkInit, initRoads, riseOf, levelOf, lift, turned, splitPath } from '../rules/index.js';

const HKEY = { '0,-1':'R', '-1,0':'L', '1,0':'r', '0,1':'l' }, hk = h => h ? HKEY[h[0] + ',' + h[1]] : undefined;
const MOTIFS = ['circ', 'dia', 'sq'];   // 同じアクションのカメラ空間が同じ物に見えないよう、形を順に変える(0034)
const half = p => [p[0] / 2, p[1] / 2];
const isVert = h => h[0] === h[1];

// 空間の形(home のマスからの場所。マスの単位):床、人物の道筋(高さつき)、出口の高さ
function shapeOf(t, home) {
  const path = lift(t.path).map(([x, y, z]) => [x / 2 - home[0], y / 2 - home[1], z / 2]);
  const fr = t.frame, cut = fr && [fr.cut[0] / 2 - home[0], fr.cut[1] / 2 - home[1]];
  return { floors: t.floors.map(f => ({ ...f, a: f.a - home[0], b: f.b - home[1] })), path, rise: path[path.length - 1][2], inH: t.inH, outH: t.outH, view: t.view, dead: t.dead,
    frame: fr && { type: fr.type, n: fr.n, view: fr.view, cell: [cut[0] - .5, cut[1] - .5], cut } };
}
// 型を、90度を k 回回した形で作る(原点は、回した後の1つ目のマス)
const shapeAt = (t, k) => { const o = turned(t, k); return shapeOf(o, o.base[0] || [0, 0]); };
// 高さつきの道筋を、点 cut で分ける(枠のある空間は平ら)
const splitAt = (path, cut) => (splitPath(path.map(p => [p[0], p[1]]), cut) || [path]).map(part => part.map(p => [p[0], p[1], path[0][2]]));
// 道の1マスの、進む向きの始まりの高さと終わりの高さ(下の端を 0 とする)
const tileEnds = rise => (rise > 0 ? [0, 1] : rise < 0 ? [1, 0] : [0, 0]);
// 平らな点の列 pts(1マスごと)を進む、道のマス。up は階段の上る向き(平らなら null)
function tilesOf(pts, h, upto) {
  const rise = riseOf(h), l = levelOf(h), out = [];
  for (let j = 0; j < upto; j++) {
    const q = half(pts[j]), k = rise < 0 ? 1 : 0;   // 下りは、下の端の高さを 0 に置き直す
    out.push({ x: Math.floor(q[0] + l[0] / 2) + k, y: Math.floor(q[1] + l[1] / 2) + k, up: rise ? [l[0] * rise, l[1] * rise] : null });
  }
  return out;
}

export function buildLevel(stage) {
  const derived = deriveTypes(stage), problems = [];
  const spaces = derived.types.map((t, i) => {
    const din = t.path && hk(t.inH), dout = t.path && hk(t.outH); let opt = null;
    if (t.problems.length) problems.push(`${i + 1}:${t.problems[0]}`);
    else if (isVert(t.inH) || (t.outH && isVert(t.outH))) problems.push(`${i + 1}:梯子の空間の部品が、まだ無い`);
    else if (din && dout && t.base.length === 1 && t.path.length === 3) opt = { act: 'move', din, dout, motif: MOTIFS[i % MOTIFS.length] };   // opt は、前の見た目の版(game.js)だけが使う
    if (!t.init) problems.push(`${i + 1}:初期配置が無い`);
    const home = t.base[0] || [0, 0];
    return { id: i, opt, shape: t.path ? shapeOf(t, home) : null, shapes: t.path ? [0, 1, 2, 3].map(k => shapeAt(t, k)) : null, home, init: t.init ? [home[0] + t.init.da, home[1] + t.init.db] : home };
  });
  for (const x of checkInit(stage, derived)) problems.push(`${x.id + 1}:初期配置が置けない(${x.why})`);
  if (!derived.start.pt) problems.push(derived.start.problems[0]);
  // ゴールへ入る向きは、ゴールに着く順から決める(どの順でも同じ向きであること)
  const all = allOrders(stage, derived), sols = all.solutions;
  const goalIn = new Set(sols.map(s => { const r = simulate(stage, derived, s.order), last = r.steps[r.steps.length - 1]; return hk(last ? last.outH : derived.start.h); }));
  if (!sols.length) problems.push('ゴールに着く順が無い'); else if (goalIn.size !== 1 || goalIn.has(undefined)) problems.push('ゴールへ入る向きが、1つに決まらない');
  return { stage, derived, size: stage.size, name: stage.name, spaces, problems, solutions: sols.map(s => s.order), blocks: (stage.blocks || []).filter(b => b.type !== 'water').map(b => [b.a, b.b]),
    start: { cell: derived.start.cell, opt: { act: 'start', din: hk(derived.start.h) || 'R', motif: 'sq' } },
    goal: { cell: derived.goal, opt: { act: 'goal', din: [...goalIn][0] || 'R', motif: 'sq' } } };
}

export function stateOf(level, order, goalLinked = false) {
  const { stage, derived } = level, r = simulate(stage, derived, order);
  if (!r.ok) { const bad = r.steps[r.steps.length - 1]; return { ok: false, order, reason: (bad && bad.reason) || r.reason || '' }; }
  const places = level.spaces.map(sp => sp.init.slice()), roads = [], legs = [], segs = [], rots = {}, over = {}, open = {};
  // 道を1本足す。pts は平らな点の列、prev・next は両端の空間の番号(無ければ undefined)。fade は、最後のマスを先へ向かって透明にするか。walk に、人物の道筋を足す
  const road = (pts, h, own, { upto = pts.length - 1, prev, next, fade = false, walk = null } = {}) => {
    const rise = riseOf(h), l = levelOf(h), tiles = tilesOf(pts, h, upto), [z0, z1] = tileEnds(rise);
    tiles.forEach((c, j) => {
      const near = {};   // この道にいる人物を、隣の空間の映像に映すときに、持ち上げる高さ
      if (j === 0) { if (prev != null) near[prev] = level.spaces[prev].shape.rise - z0; else near.start = 0; }
      if (j === tiles.length - 1 && next != null) near[next] = next === 'goal' ? 0 : -z1;
      roads.push({ ...c, z: 0, v: h, own, near, fade: fade && j === tiles.length - 1 ? h : undefined });
      const m = [c.x + .5, c.y + .5], a = [m[0] - l[0] / 2, m[1] - l[1] / 2, z0], b = [m[0] + l[0] / 2, m[1] + l[1] / 2, z1];
      if (walk) walk.push({ a, b, near, key: null });
    });
    return tiles.length;
  };
  // 空間の中の道筋(本当の高さ)
  const inside = (id, at, path) => { const p = path.map(q => [q[0] + at[0], q[1] + at[1], q[2]]); return p.slice(1).map((b, i) => ({ a: p[i], b, near: {}, key: id })); };
  let h = derived.start.h, at = half(derived.start.pt), prev;
  const sc = [level.start.cell[0] + .5, level.start.cell[1] + .5];
  segs.push({ a: [...sc, 0], b: [...at, 0], near: {}, key: 'start' });
  for (const step of r.steps) {
    places[step.id] = step.base[0].slice();
    rots[step.id] = step.rot;
    const shape = level.spaces[step.id].shapes[step.rot], matched = step.match != null;
    let path = shape.path;
    if (step.over != null) path = splitAt(path, shape.frame.cut)[0];   // 上書きされる空間:枠の前まで
    if (matched) {   // 上書きした空間:枠の前から。前の空間に人物が入ってきた側を、開けておく
      const was = r.steps.find(s => s.id === step.match);
      path = splitAt(shape.path, shape.frame.cut)[1]; over[was.id] = step.id;
      open[step.id] = [-was.roadH[0], -was.roadH[1]];
    } else road(step.roadIn, step.roadH, 'hero', { prev, next: step.id, walk: segs });
    const part = inside(step.id, places[step.id], path);
    if (matched) part[0].cut = step.match;
    if (shape.dead || step.over != null) part[part.length - 1].face = shape.frame.n;
    segs.push(...part);
    legs.push({ kind: 'road', pts: [at, half(step.roadIn[step.roadIn.length - 1])] }, { kind: 'space', id: step.id, pts: step.path.map(half) });
    at = half(step.path[step.path.length - 1]); h = step.outH; prev = step.id; }
  const pv = r.preview, end = pv.pts.length - (pv.goal ? 2 : 1);   // ゴールに届いたときは、ゴールのマスの手前の辺まで
  if (pv.goal && goalLinked) {   // ゴールの映像まで繋いだ:ゴールまでの道が全部出る
    road(pv.pts, h, 'hero', { upto: end, prev, next: 'goal', walk: segs }); legs.push({ kind: 'road', pts: [at, half(pv.pts[end])] });
    segs.push({ a: [...half(pv.pts[end]), 0], b: [level.goal.cell[0] + .5, level.goal.cell[1] + .5, 0], near: {}, key: 'goal' }); }
  else if (h) {   // 自分が繋いでいる列の先:次の向きへ1マスだけ出し、先へ向かって透明にする。人物は、そのマスの真ん中まで歩く
    const n = road(pv.pts, h, 'hero', { upto: Math.min(1, end), prev, fade: true, walk: segs });
    if (n) { const s = segs[segs.length - 1]; s.b = s.a.map((v, i) => (v + s.b[i]) / 2); }
    legs.push({ kind: 'road', pts: [at, n ? [at[0] + h[0] * .5, at[1] + h[1] * .5] : at] }); }
  // まだ繋いでいないカメラ空間から伸びる道(初期配置。0038・0047)。箱庭の端で止まった道は、端のマスだけ、端へ向かって透明にする
  for (const ir of initRoads(stage, derived)) { if (order.includes(ir.id)) continue; const t = derived.types[ir.id];
    if (!level.spaces[ir.id].shape) continue;
    const back = [-t.inH[0], -t.inH[1]];
    for (const [rd, v] of [[ir.back, back], ...(t.outH ? [[ir.fwd, t.outH]] : [])]) { const n0 = roads.length;
      road(rd.pts, v, ir.id, { prev: ir.id, fade: rd.why === '箱庭の端' });
      if (v === back) for (const c of roads.slice(n0)) { c.back = true; if (ir.id in c.near) c.near[ir.id] = -tileEnds(riseOf(v))[0]; } } }   // 入口の側は、入口の高さ(0)から始まる
  return { ok: true, order, goal: r.goal, places, rots, over, open, roads, legs, segs, stopWhy: pv.why || '' };
}
