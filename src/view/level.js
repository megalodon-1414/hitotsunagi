// ステージ(スケッチの書き出し)を、遊べる形に直す。画面なし。
//   buildLevel(stage):型を読み取り、カメラ空間の部品の設定(act、din、dout…)に直す。スタートとゴールも、カメラ空間として持つ
//   stateOf(level, order, goalLinked):順番 order(カメラ空間の番号の列)で繋いだときの、置き場所・道・人物の道筋。goalLinked は、ゴールの映像まで繋いだか
//     道のマスの fade は、その向きへ向かって、だんだん透明に描くという印(0051)
// 座標:平らな箱庭(a, b)を、そのまま高さ 0 の (x, y) として使う(並行投影なので、同じ見た目になる)。
//   高さのある型(階段・梯子)は、まだ扱えない(problems に入る)
import { deriveTypes, simulate, allOrders, checkInit, initRoads, roadCells } from '../rules/index.js';

const HKEY = { '0,-1':'R', '-1,0':'L', '1,0':'r', '0,1':'l' }, hk = h => h ? HKEY[h[0] + ',' + h[1]] : undefined;
const MOTIFS = ['circ', 'dia', 'sq'];   // 同じアクションのカメラ空間が同じ物に見えないよう、形を順に変える(0034)
const half = p => [p[0] / 2, p[1] / 2];

export function buildLevel(stage) {
  const derived = deriveTypes(stage), problems = [];
  const spaces = derived.types.map((t, i) => {
    const din = hk(t.inH), dout = hk(t.outH); let opt = null;
    if (t.problems.length) problems.push(`${i + 1}:${t.problems[0]}`);
    else if (din && dout && t.base.length === 1 && t.path.length === 3) opt = { act: 'move', din, dout, motif: MOTIFS[i % MOTIFS.length] };
    else problems.push(`${i + 1}:この型のカメラ空間の部品が、まだ無い`);
    if (!t.init) problems.push(`${i + 1}:初期配置が無い`);
    const home = t.base[0] || [0, 0];
    return { id: i, opt, home, init: t.init ? [home[0] + t.init.da, home[1] + t.init.db] : home };
  });
  for (const x of checkInit(stage, derived)) problems.push(`${x.id + 1}:初期配置が置けない(${x.why})`);
  if (!derived.start.pt) problems.push(derived.start.problems[0]);
  // ゴールへ入る向きは、ゴールに着く順から決める(どの順でも同じ向きであること)
  const sols = allOrders(stage, derived).solutions, goalIn = new Set(sols.map(s => { const r = simulate(stage, derived, s.order), last = r.steps[r.steps.length - 1]; return hk(last ? derived.types[last.id].outH : derived.start.h); }));
  if (!sols.length) problems.push('ゴールに着く順が無い'); else if (goalIn.size !== 1 || goalIn.has(undefined)) problems.push('ゴールへ入る向きが、1つに決まらない');
  return { stage, derived, size: stage.size, name: stage.name, spaces, problems, solutions: sols.map(s => s.order),
    start: { cell: derived.start.cell, opt: { act: 'start', din: hk(derived.start.h) || 'R', motif: 'sq' } },
    goal: { cell: derived.goal, opt: { act: 'goal', din: [...goalIn][0] || 'R', motif: 'sq' } } };
}

export function stateOf(level, order, goalLinked = false) {
  const { stage, derived } = level, r = simulate(stage, derived, order);
  if (!r.ok) { const bad = r.steps[r.steps.length - 1]; return { ok: false, order, reason: (bad && bad.reason) || r.reason || '' }; }
  const cells = (pts, h, own, upto = pts.length - 1) => { const out = []; for (let j = 0; j < upto; j++) for (const c of roadCells(pts[j], h)) out.push({ x: c[0], y: c[1], z: 0, v: h, own }); return out; };
  const places = level.spaces.map(sp => sp.init.slice()), roads = [], legs = [];
  let h = derived.start.h, at = half(derived.start.pt);
  for (const step of r.steps) { const t = derived.types[step.id];
    places[step.id] = step.base[0].slice();
    roads.push(...cells(step.roadIn, t.inH, 'hero'));
    legs.push({ kind: 'road', pts: [at, half(step.roadIn[step.roadIn.length - 1])] }, { kind: 'space', id: step.id, pts: step.path.map(half) });
    at = half(step.path[step.path.length - 1]); h = t.outH; }
  const pv = r.preview, end = pv.pts.length - (pv.goal ? 2 : 1);   // ゴールに届いたときは、ゴールのマスの手前の辺まで
  if (pv.goal && goalLinked) {   // ゴールの映像まで繋いだ:ゴールまでの道が全部出る
    roads.push(...cells(pv.pts, h, 'hero', end)); legs.push({ kind: 'road', pts: [at, half(pv.pts[end])] }); }
  else {   // 自分が繋いでいる列の先:次の向きへ1マスだけ出し、先へ向かって透明にする。人物は、そのマスの真ん中まで歩く
    const stub = cells(pv.pts, h, 'hero', Math.min(1, end)); stub.forEach(c => { c.fade = h; }); roads.push(...stub);
    legs.push({ kind: 'road', pts: [at, stub.length ? [at[0] + h[0] * .5, at[1] + h[1] * .5] : at] }); }
  // まだ繋いでいないカメラ空間から伸びる道(初期配置。0038・0047)。箱庭の端で止まった道は、端のマスだけ、端へ向かって透明にする
  for (const ir of initRoads(stage, derived)) { if (order.includes(ir.id)) continue; const t = derived.types[ir.id];
    for (const [rd, v] of [[ir.back, [-t.inH[0], -t.inH[1]]], [ir.fwd, t.outH]]) { const cs = cells(rd.pts, v, ir.id);
      if (rd.why === '箱庭の端' && cs.length) cs[cs.length - 1].fade = v; roads.push(...cs); } }
  return { ok: true, order, goal: r.goal, places, roads, legs, stopWhy: pv.why || '' };
}
