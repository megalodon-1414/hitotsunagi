// ステージ案(提案)。置き場所は、手で書いた物(計算の確かめは、同じフォルダの check.mjs)。動かし方 T は、普通の繋ぎなら平行移動、マッチならカメラから決まる
import { sim, PLANS } from './plane.mjs';
import { KINDS, move, ID, placeByCamera, put } from './scene.js';
const P = (kind, x, y) => ({ kind, T: move(x, y) });
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const camAt = p => { const c = KINDS[p.kind].cam; return { eye: put(p.T, c.eye), target: put(p.T, c.target), up: c.up, fov: c.fov }; };
export const match = (before, kind) => ({ kind, T: placeByCamera(camAt(before), KINDS[kind].cam), match: true });
const colUp = (x, y0, y1) => ({ cells: range(y0 - y1 + 1, i => [x, y0 - i]), axis: 'y' }), rowL = (y, x0, x1) => ({ cells: range(x0 - x1 + 1, i => [x0 - i, y]), axis: 'x' });
const START = { end: 'start', T: move(5, 5) }, GOAL = { end: 'goal', T: move(-5, -5) };

// 1場面:used 繋いだ空間、wait まだの空間、roads 道、last 左の映像、next 右の映像、stub 先が溶ける1マス
const a = { T: P('T', 5, 0), E: P('E', -5, 0) }; a.G = match(a.E, 'G');
const ai = { T: P('T', 0, 3), E: P('E', 2, -2), G: P('G', -1, 1) };
const s0 = colUp(5, 4, 1);
// 案G・H:道と置き場所は、plane.mjs の計算から作る(手で置かない)。cl は映像の列、kinds は同じ順の空間の型
const WALLM = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
// 計算の1マス(真ん中 c、面の向き n)を、空間の動かし方に
const T3 = (c, n) => (n[1] ? { m: WALLM, t: [c[0] - 0.5, c[1], c[2] + 0.5] } : { m: ID.m, t: [c[0] - 0.5, c[1] - 0.5, c[2]] });
const lineOf = (cs, h, n) => (cs.length ? [n[1] ? { cells: cs.map(c => [c[0] - 0.5, -(c[2] + 0.5)]), axis: h[2] ? 'y' : 'x', T: { m: WALLM, t: [0, cs[0][1], 0] } } : { cells: cs.map(c => [c[0] - 0.5, c[1] - 0.5]), axis: h[1] ? 'y' : 'x' }] : []);
function plan(id, caps) {
  const P0 = PLANS[id], n = P0.cl.length, order = range(n, i => i), wait = k => P0.kinds.slice(k).map((kind, i) => P(kind, ...P0.init[k + i])), steps = [], full = sim(P0.cl, order, P0);
  for (let k = 0; k <= n; k++) {
    const r = sim(P0.cl, order.slice(0, k), P0), used = r.steps.filter(s => !s.gone).map(s => ({ kind: P0.kinds[s.id], T: T3(s.c, s.n) })), roads = r.steps.flatMap(s => lineOf(s.road, s.rh, s.n));
    if (k === n) roads.push(...lineOf(r.tail, r.th, r.n)); else if (r.tail.length && !r.n[1]) roads.push({ ...lineOf([r.tail[0]], r.th, r.n)[0], ghost: [r.tail[0], r.th] });
    steps.push({ cap: caps[k], used, wait: wait(k), roads, last: used[used.length - 1], next: wait(k)[0], compare: P0.kinds[k] === 'F' });
    if (!k) steps[0].last = undefined;
  }
  return { steps, ends: [START, { end: 'goal', T: T3(full.end, full.n) }], blocks: P0.blocks };
}

export const STAGES = {
  A: { title: '窓の先のゴール', size: '映像3本', worry: '道の先は窓で行き止まり。窓の向こうにゴールが見えているのに、出られない。', aha: '門の映像と窓の映像は、同じ絵。なら、ここが門になる。', learn: '「同じ絵は、同じ場所」を、1手で覚える。',
    steps: [
      { cap: '始め', used: [], wait: [ai.T, ai.E, ai.G], roads: [], stub: [[5, 4], 'y', [0, -1]], next: ai.T },
      { cap: '「曲がる」を繋ぐ', used: [a.T], wait: [ai.E, ai.G], roads: [s0], stub: [[4, 0], 'x', [-1, 0]], last: a.T, next: ai.E },
      { cap: '行き止まりの窓。ゴールは窓の向こう', used: [a.T, a.E], wait: [ai.G], roads: [s0, rowL(0, 4, -4)], last: a.E, next: ai.G, compare: true },
      { cap: '窓が、門になる', used: [a.T, a.G], wait: [], roads: [s0, rowL(0, 4, -4), colUp(-5, -2, -4)], last: a.G, done: true },
    ], ends: [START, GOAL] },
  G: { title: '壁が床になる', size: '映像4本', worry: 'ゴールが、壁に横倒しで付いている。床の道からは、入れない。', aha: '床の丸の映像は、丸窓の映像と同じ丸。繋ぐと、窓のあった壁が床になる。', learn: '画面の真ん中に同じ丸が続くので、見ている向きが変わっても、1つの場所に見える。',
    ...plan('G', ['始め', '「曲がる」を繋ぐ', '丸窓の前に来る。床の丸と、同じ丸', '窓のあった壁が、床になる', '壁の上で曲がると、真上のゴールへ']) },
  H: { title: '壁をつづら折りに登る', size: '映像6本', worry: 'ゴールが、壁に横倒しで付いている。床の道からは、入れない。', aha: 'G と同じ。壁が床になった後は、同じ「曲がる」の映像が、壁を登る道になる。', learn: '画面の真ん中に同じ丸が続くので、見ている向きが変わっても、1つの場所に見える。',
    ...plan('H', ['始め', '「曲がる」を繋ぐ', '丸窓の前に来る。床の丸と、同じ丸', '窓のあった壁が、床になる', '壁の上で曲がる', 'もう一度曲がる', '真上のゴールへ']) },
};
export { ID };
