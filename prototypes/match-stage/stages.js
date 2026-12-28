// ステージ案(提案)。置き場所は、手で書いた物(計算の確かめは、同じフォルダの check.mjs)。動かし方 T は、普通の繋ぎなら平行移動、マッチならカメラから決まる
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
const b = { T: P('T', 5, 0), W: P('W', 4, 0), E: P('E', -5, 0) }; b.G1 = match(b.W, 'G'); b.G = match(b.E, 'G');
const bi = { T: P('T', 2, 4), W: P('W', -5, -3), E: P('E', 1, -3), G: P('G', -1, 2) };
const c = { T: P('Tf', 5, 0), O: P('O', 4, 0) }; c.F = match(c.O, 'F');
const WALL = c.F.T, on = (kind, dx, dy) => ({ kind, T: { m: WALL.m, t: put(WALL, [dx, dy, 0]) } });
c.U = on('U', -3, 0);
const cGoal = { end: 'goal', T: on('U', -3, -6).T }, ci = { T: P('Tf', 0, 4), O: P('O', 3, -2), F: P('F', 0, -3), U: P('U', -4, -1) };
const d = { T: P('Tf', 5, 0), H: P('H', 4, 0) }; d.X = match(d.H, 'X'); d.F = match(d.X, 'F');
const di = { ...ci, H: P('H', 3, -2), L: P('L', -1, 2), T: P('Tf', 1, 5) };
const s0 = colUp(5, 4, 1);
// 案E:案Dと同じ5本。空間が、映像に映らない「まわりの橋」も連れてくる(around。歩かない)。マッチしても、前の空間は消えずに残る
const at = (x, y, z, m = ID.m) => ({ m, t: [x, y, z] }), UPWALL = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
const around = {
  H: [{ ...rowL(0, 1, -3), T: at(-2, -2, 1), theme: 'arch' }],
  L: [{ ...colUp(0, 0, -1), T: at(-3, 1, 5, UPWALL), theme: 'arch' }, { ...colUp(0, 2, -3), T: at(-2, 0, -1.2), theme: 'girder' }],
  F: [{ ...colUp(0, 2, -2), T: at(-1, 0, -1), theme: 'girder' }, { ...rowL(0, 1, -3), T: at(-1, -2, -2), theme: 'arch' }],
};
const w = p => ({ ...p, around: around[p.kind] });
const ei = { T: P('Tf', 0, 5), H: w(P('H', 3, -2)), L: w(P('L', 2, 1)), F: w(P('F', -1, -4)), U: P('U', -4, -1) };
const e = { T: d.T, H: w(d.H), X: { ...d.X, around: [...around.H, ...around.L] }, F: w(d.F) };

export const STAGES = {
  A: { title: '窓の先のゴール', size: '映像3本', worry: '道の先は窓で行き止まり。窓の向こうにゴールが見えているのに、出られない。', aha: '門の映像と窓の映像は、同じ絵。なら、ここが門になる。', learn: '「同じ絵は、同じ場所」を、1手で覚える。',
    steps: [
      { cap: '始め', used: [], wait: [ai.T, ai.E, ai.G], roads: [], stub: [[5, 4], 'y', [0, -1]], next: ai.T },
      { cap: '「曲がる」を繋ぐ', used: [a.T], wait: [ai.E, ai.G], roads: [s0], stub: [[4, 0], 'x', [-1, 0]], last: a.T, next: ai.E },
      { cap: '行き止まりの窓。ゴールは窓の向こう', used: [a.T, a.E], wait: [ai.G], roads: [s0, rowL(0, 4, -4)], last: a.E, next: ai.G, compare: true },
      { cap: '窓が、門になる', used: [a.T, a.G], wait: [], roads: [s0, rowL(0, 4, -4), colUp(-5, -2, -4)], last: a.G, done: true },
    ], ends: [START, GOAL] },
  B: { title: '窓は2つ、門は1つ', size: '映像4本', worry: '門と同じ絵の窓が、2つある。最初の窓で使うと、すぐ箱庭の端に出てしまう。', aha: '最初の窓は、ただ通り過ぎていい。どこで景色を替えるかを、自分で選べる。', learn: '同じ映像が、繋ぎ方で「通り道」にも「出口」にもなる。',
    steps: [
      { cap: '始め', used: [], wait: [bi.T, bi.W, bi.E, bi.G], roads: [], stub: [[5, 4], 'y', [0, -1]], next: bi.T },
      { cap: '窓の前まで来た。門と同じ絵だ', used: [b.T, b.W], wait: [bi.E, bi.G], roads: [s0], stub: [[3, 0], 'x', [-1, 0]], last: b.W, next: bi.G, compare: true },
      { cap: '悩む所:ここで門にすると、箱庭の端に出る', used: [b.T, b.G1], wait: [bi.E], roads: [s0], last: b.G1, bad: true },
      { cap: '巻き戻して、通り過ぎる。2つ目の窓へ', used: [b.T, b.W, b.E], wait: [bi.G], roads: [s0, rowL(0, 3, -4)], last: b.E, next: bi.G, compare: true },
      { cap: '気づく所:門は、この窓で使う', used: [b.T, b.W, b.G], wait: [], roads: [s0, rowL(0, 3, -4), colUp(-5, -2, -4)], last: b.G, done: true },
    ], ends: [START, GOAL] },
  C: { title: '横倒しのゴール', size: '映像4本', worry: 'ゴールが横倒しで、壁に付いている。普通に歩いても、どの道も届かない。', aha: '丸窓の絵と、床の丸の絵は同じ。繋ぐと壁が床になり、横倒しだったゴールへ歩いて入れる。', learn: '同じ「曲がる」の映像が、壁の上では、真上へ登る道になる。',
    steps: [
      { cap: '始め。ゴールだけが横倒し', used: [], wait: [ci.T, ci.O, ci.F, ci.U], roads: [], stub: [[5, 4], 'y', [0, -1]], next: ci.T },
      { cap: '丸窓の前まで来た', used: [c.T, c.O], wait: [ci.F, ci.U], roads: [s0], stub: [[3, 0], 'x', [-1, 0]], last: c.O, next: ci.F, compare: true },
      { cap: '壁が、床になる', used: [c.T, c.F], wait: [ci.U], roads: [s0, { ...rowL(0, -1, -2), T: WALL }], last: c.F, next: ci.U },
      { cap: '壁の上で「曲がる」と、真上へ', used: [c.T, c.F, c.U], wait: [], roads: [s0, { ...rowL(0, -1, -2), T: WALL }, { ...colUp(-3, -1, -5), T: WALL }], last: c.U, done: true },
    ], ends: [START, cGoal], blocks: [[0, 1]] },
  D: { title: '半分ずつの窓', size: '映像5本', worry: '床の丸と同じ絵の窓が、どこにもない。あるのは、上半分だけの窓と、下半分だけの窓。', aha: '2つを繋ぐと、空間が混ざって丸い窓になる。混ざった絵が、次の映像と同じ絵になる。', learn: '混ざってできた場所が、次の手がかりになる。上半分の人と下半分の人も、1人に見える。',
    steps: [
      { cap: '始め', used: [], wait: [di.T, di.H, di.L, di.F, di.U], roads: [], stub: [[5, 4], 'y', [0, -1]], next: di.T },
      { cap: '上半分の窓。床の丸とは、合わない', used: [d.T, d.H], wait: [di.L, di.F, di.U], roads: [s0], stub: [[3, 0], 'x', [-1, 0]], last: d.H, next: di.F, compare: true },
      { cap: '下半分の窓となら、真ん中の線と人物が合う', used: [d.T, d.H], wait: [di.L, di.F, di.U], roads: [s0], stub: [[3, 0], 'x', [-1, 0]], last: d.H, next: di.L, compare: true, open: true },
      { cap: '2つが混ざって、丸い窓に。床の丸と同じ絵だ', used: [d.T, d.X], wait: [di.F, di.U], roads: [s0], stub: [[3, 0], 'x', [-1, 0]], last: d.X, next: di.F, compare: true },
      { cap: '壁が床になり、真上のゴールへ', used: [d.T, d.F, c.U], wait: [], roads: [s0, { ...rowL(0, -1, -2), T: WALL }, { ...colUp(-3, -1, -5), T: WALL }], last: c.U, done: true },
    ], ends: [START, cGoal], blocks: [[0, 1]] },
  E: { title: '絡み合う窓(Dを強めた形)', size: '映像5本', worry: '長くは悩ませない。上半分の窓に合うのは、下半分の窓だけ。', aha: '映像は、丸の中の1人のまま。箱庭では、繋ぐたびに橋が増えて突き抜け合う。', learn: 'ゴールから下がる道のすき間が、次に要る形を教える。',
    steps: [
      { cap: '始め', used: [], wait: [ei.T, ei.H, ei.L, ei.F, ei.U], roads: [], stub: [[5, 4], 'y', [0, -1]], next: ei.T },
      { cap: '上半分の窓。下半分の窓と、線も人物も合う', used: [e.T, e.H], wait: [ei.L, ei.F, ei.U], roads: [s0], last: e.H, next: ei.L, compare: true },
      { cap: '丸い窓に。橋どうしが突き抜け、壁に道がかかる', used: [e.T, e.X], wait: [ei.F, ei.U], roads: [s0], last: e.X, next: ei.F, compare: true },
      { cap: '壁が床になる。残りは、曲がり角だけ', used: [e.T, e.X, e.F], wait: [ei.U], roads: [s0, { ...rowL(0, -1, -2), T: WALL }], last: e.F, next: ei.U },
      { cap: 'すき間が埋まり、真上のゴールへ', used: [e.T, e.X, e.F, c.U], wait: [], roads: [s0, { ...rowL(0, -1, -2), T: WALL }, { ...colUp(-3, -1, -5), T: WALL }], last: c.U, done: true },
    ], ends: [START, cGoal] },
};
export { ID };
