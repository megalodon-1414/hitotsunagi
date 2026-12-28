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
const s0 = colUp(5, 4, 1);
// 案F・G:空間が、映像に映らない「まわりの橋」も連れてくる(around)。マッチしても、前の空間は消えずに残る(どちらも提案)
const at = (x, y, z, m = ID.m) => ({ m, t: [x, y, z] }), UPWALL = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
const withAround = (p, around) => ({ ...p, around });
const fA = { T: [{ ...colUp(0, 2, -3), T: at(-3, 0, -1.3), theme: 'girder' }], E: [{ ...colUp(0, -2, -4), T: at(0, 0, 0) }, { ...colUp(0, 2, -1), T: at(3, 0, 1.5) }], G: [{ ...rowL(0, 5, 0), T: at(0, -3, -1), theme: 'girder' }] };
const fi = { T: withAround(P('T', 1, 5), fA.T), E: withAround(P('E', -1, -2), fA.E), G: withAround(P('G', -1, 4), fA.G) };
const f = { T: withAround(a.T, fA.T), E: withAround(a.E, fA.E), G: withAround(a.G, fA.G) };
const gA = { O: [{ ...rowL(0, 1, -3), T: at(-2, -2, 1) }, { ...colUp(0, 0, -1), T: at(-3, 1, 5, UPWALL) }, { ...colUp(0, 2, -3), T: at(-2, 0, -1.2), theme: 'girder' }], F: [{ ...colUp(0, 2, -2), T: at(-1, 0, -1), theme: 'girder' }, { ...rowL(0, 1, -3), T: at(-1, -2, -2) }] };
const gi = { T: P('Tf', 0, 5), O: withAround(P('O', 2, 1), gA.O), F: withAround(P('F', -1, -4), gA.F), U: P('U', -4, -1) };
const g = { O: withAround(c.O, gA.O), F: withAround(c.F, gA.F) };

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
  F: { title: '窓が門になる', size: '映像3本', worry: '道の先は窓で、通れない。すぐ向こうに、ゴールへの道が見えている。', aha: '門の映像は、窓の映像と同じ枠。繋ぐと、窓だった所を歩いて抜けられる。', learn: '同じ枠の中の同じ位置に人が続けて映るので、1つの場所に見える。',
    steps: [
      { cap: '始め', used: [], wait: [fi.T, fi.E, fi.G], roads: [], stub: [[5, 4], 'y', [0, -1]], next: fi.T },
      { cap: '「曲がる」を繋ぐ', used: [f.T], wait: [fi.E, fi.G], roads: [s0], stub: [[4, 0], 'x', [-1, 0]], last: f.T, next: fi.E },
      { cap: '窓で行き止まり。ゴールの道は、窓のすぐ向こう', used: [f.T, f.E], wait: [fi.G], roads: [s0, rowL(0, 4, -4)], last: f.E, next: fi.G, compare: true },
      { cap: '窓が門になり、ゴールの道に届く', used: [f.T, { ...f.G, around: [...fA.E, ...fA.G] }], wait: [], roads: [s0, rowL(0, 4, -4)], last: f.G, done: true },
    ], ends: [START, GOAL] },
  G: { title: '壁が床になる', size: '映像4本', worry: 'ゴールの道が、壁を下りてきている。普通には歩けない。', aha: '床の丸の映像は、丸窓の映像と同じ丸。繋ぐと、壁が床になる。', learn: '画面の真ん中に同じ丸が続くので、見ている向きが変わっても、1つの場所に見える。',
    steps: [
      { cap: '始め', used: [], wait: [gi.T, gi.O, gi.F, gi.U], roads: [], stub: [[5, 4], 'y', [0, -1]], next: gi.T },
      { cap: '丸窓の前へ。ゴールから、壁に道が下がる', used: [c.T, g.O], wait: [gi.F, gi.U], roads: [s0], last: g.O, next: gi.F, compare: true },
      { cap: '壁が床になる。残りは、曲がり角だけ', used: [c.T, g.O, g.F], wait: [gi.U], roads: [s0, { ...rowL(0, -1, -2), T: WALL }], last: g.F, next: gi.U },
      { cap: 'すき間が埋まり、真上のゴールへ', used: [c.T, g.O, g.F, c.U], wait: [], roads: [s0, { ...rowL(0, -1, -2), T: WALL }, { ...colUp(-3, -1, -5), T: WALL }], last: c.U, done: true },
    ], ends: [START, cGoal] },
};
export { ID };
