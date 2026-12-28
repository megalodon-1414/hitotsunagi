// グラフィックマッチが核のステージ案(提案)の、立体とカメラ。本体の部品(src/bridge)をそのまま使う。画面の文字と操作は index.html
// 座標は遊べる版と同じ:x が右下、y が左下、z が上。歩く面が高さ 0
import { build, THEMES } from '../../src/bridge/rule.js';
import { meshOf, bushMesh, droneMesh, gridPlane, isTop, STRIDE } from '../../src/bridge/mesh.js';
import { SUN } from '../../src/bridge/paint.js';
import { V, LG, rgb, mixHex, TONE, S2, HH, OTHER } from '../../src/view/play3d/config.js';
import { heroWalkFrames, walkFrame } from '../../src/character/hero.js';

export const DV = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // 向き:0 右上、1 左上、2 左下、3 右下
const NAME = ['ny', 'nx', 'py', 'px'];

// ---- 置き方(どのマッチも同じ1つの式) ----
// 前の映像のカメラと、後の映像のカメラが、同じ1台になるように、後の空間を丸ごと動かす:動かし方 = 前のカメラ × 後のカメラの逆
const sub = (a, b) => a.map((v, i) => v - b[i]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm = a => a.map(v => v / Math.hypot(...a));
const basis = c => {
  const f = norm(sub(c.target, c.eye)),
    r = norm(cross(f, c.up || [0, 0, 1]));
  return [r, cross(r, f), f];
};
export function placeByCamera(before, after) {
  const A = basis(before),
    B = basis(after),
    m = [0, 1, 2].map(i => [0, 1, 2].map(j => A[0][i] * B[0][j] + A[1][i] * B[1][j] + A[2][i] * B[2][j]));
  return { m, t: sub(before.eye, m.map(row => dot(row, after.eye))) };
}
export const ID = { m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] };
export const move = (dx, dy) => ({ m: ID.m, t: [dx, dy, 0] });
export const turn = (T, v) => T.m.map(row => dot(row, v)),
  put = (T, p) => turn(T, p).map((v, i) => v + T.t[i]);
export const comp = (A, B) => ({ m: A.m.map(r => [0, 1, 2].map(j => r[0] * B.m[0][j] + r[1] * B.m[1][j] + r[2] * B.m[2][j])), t: put(A, B.t) });
const putCam = (T, c) => ({ eye: put(T, c.eye), target: put(T, c.target), up: turn(T, c.up || [0, 0, 1]), fov: c.fov });
function bake(data, T, dz = 0) {
  const o = new Float32Array(data);
  for (let i = 0; i < o.length; i += STRIDE) {
    o.set(put(T, [o[i], o[i + 1], o[i + 2] + dz]), i);
    o.set(turn(T, [o[i + 3], o[i + 4], o[i + 5]]), i + 3);
  }
  return o;
}

// ---- 枠 ----
// 窓と門は、大きさも高さも同じ枠。違うのは腰壁だけ(窓は腰壁があって通れない。門は無いので、くぐれる)
export const COLORS = {
  same: { win: '#3f78c4', gate: '#3f78c4' }, // 前の見本と同じ:箱庭でも同じ青
  diff: { win: '#3f78c4', gate: '#d65846' }, // 箱庭では別の色。白黒にすると同じ明るさ(0060 の人物と同じ考え方)
};
const tones = h => [h, mixHex(h, '#101418', 0.17), mixHex(h, '#101418', 0.32)];
export function frameItems(x, y, color, parapet) {
  const col = tones(color),
    B = (x0, x1, n, z0, z1) => ({ kind: 'box', part: 'door', col, b: { x0: x + x0, x1: x + x1, y0: y - n, y1: y + n, z0: LG + z0, z1: LG + z1 } });
  const it = [B(0.08, 0.17, 0.05, 0, 1), B(0.83, 0.92, 0.05, 0, 1), B(0.08, 0.92, 0.05, 1, 1.09), B(0.06, 0.19, 0.06, 1.09, 1.17), B(0.81, 0.94, 0.06, 1.09, 1.17), B(0.36, 0.64, 0.04, 1.09, 1.18)];
  if (parapet) it.push(B(0.17, 0.83, 0.04, 0, 0.27), B(0.13, 0.87, 0.07, 0.27, 0.32));
  return it;
}
// 丸:n の向きを向いた面(床なら上、壁なら y)に付く輪と、輪のまわりの面(壁のときだけ)
// open:開いている半分(1 上、-1 下、0 全部)。colorB は下半分の輪の色(混ざった窓)
function ringMesh(at, color, wall, open = 0, colorB = color) {
  const out = [],
    N = 48,
    w = rgb('#f3e3dc'),
    T = wall ? { m: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], t: at } : { m: ID.m, t: at };
  const tri = (ps, n, col) => ps.forEach(p => out.push(...put(T, p), ...turn(T, n), ...col, 0, 0, 0));
  const quad = (a, b, d, e, n, col) => (tri([a, b, d], n, col), tri([a, d, e], n, col));
  const P = (i, r, z) => [Math.cos((i / N) * Math.PI * 2) * r, Math.sin((i / N) * Math.PI * 2) * r, z],
    Q = (i, z) => { const p = P(i, 1, z), k = 0.5 / Math.max(Math.abs(p[0]), Math.abs(p[1])); return [p[0] * k, p[1] * k, z]; };
  const top = wall ? 0.05 : 0.012;
  for (let i = 0; i < N; i++) {
    const half = i < N / 2 ? -1 : 1, c = rgb(half > 0 ? color : colorB); // 壁では、奥行きの向きが上になる(i の前半が下)
    if (open && half !== open) { // 閉じている半分:壁のまま
      quad([0, 0, 0.02], P(i, 0.33, 0.02), P(i + 1, 0.33, 0.02), [0, 0, 0.02], [0, 0, 1], w); quad([0, 0, -0.06], P(i, 0.33, -0.06), P(i + 1, 0.33, -0.06), [0, 0, -0.06], [0, 0, -1], w);
      quad(P(i, 0.33, 0.02), Q(i, 0.02), Q(i + 1, 0.02), P(i + 1, 0.33, 0.02), [0, 0, 1], w); quad(P(i, 0.33, -0.06), Q(i, -0.06), Q(i + 1, -0.06), P(i + 1, 0.33, -0.06), [0, 0, -1], w); continue; }
    quad(P(i, 0.33, top), P(i, 0.41, top), P(i + 1, 0.41, top), P(i + 1, 0.33, top), [0, 0, 1], c);
    if (!wall) continue;
    const nr = P(i + 0.5, -1, 0);
    quad(P(i, 0.33, top), P(i + 1, 0.33, top), P(i + 1, 0.33, -0.06), P(i, 0.33, -0.06), nr, rgb(tones(half > 0 ? color : colorB)[2]));
    quad(P(i, 0.41, 0.02), Q(i, 0.02), Q(i + 1, 0.02), P(i + 1, 0.41, 0.02), [0, 0, 1], w);
    quad(P(i, 0.33, -0.06), Q(i, -0.06), Q(i + 1, -0.06), P(i + 1, 0.33, -0.06), [0, 0, -1], w);
  }
  if (open) { const y0 = open > 0 ? 0.08 : 0, y1 = open > 0 ? 0 : -0.08; quad([-0.41, y0, top], [0.41, y0, top], [0.41, y1, top], [-0.41, y1, top], [0, 0, 1], rgb(color)); } // 半分の窓の、まっすぐな縁(直径)
  if (wall) for (const [a, b, n] of [[[-0.5, 0.5], [0.5, 0.5], [0, 1, 0]], [[-0.5, -0.5], [-0.5, 0.5], [-1, 0, 0]], [[0.5, -0.5], [0.5, 0.5], [1, 0, 0]]]) quad([...a, 0.02], [...b, 0.02], [...b, -0.06], [...a, -0.06], n, rgb('#d9b3a4'));
  return out;
}

// ---- 空間の型 ----(原点のマス (0,0) に、いつもの向きで作る)
const road = (cells, links, seed = 0, period = 1, theme = 'arch') => build({ theme, H: LG, cells: cells.map(([x, y]) => ({ x, y })), links }, { period }).map(it => ({ ...it, theme, seed }));
const BACK = { eye: [1.12, -1.35, 0.78], target: [0.5, 0.05, 0.745], fov: 33 }, // 窓の外(橋の奥の側)の斜めから。E2 をもとに、腰壁が切れる高さへ
  FRONT_ROUND = { eye: [0.5, 3.4, 0.5], target: [0.5, 1, 0.5], fov: 24 };
export const KINDS = {
  T: { name: '曲がる', links: ['py', 'nx'], cells: [[0, 0]], cam: { eye: [1.7, -0.7, 1.0], target: [0.5, 0.5, 0.3], fov: 52 }, path: [[0.5, 1], [0.5, 0.5], [0, 0.5]] },
  Tf: { name: '曲がる', links: ['py', 'nx'], cells: [[0, 0]], cam: { eye: [1.7, 1.7, 1.7], target: [0.5, 0.5, 0.3], fov: 52 }, path: [[0.5, 1], [0.5, 0.5], [0, 0.5]] },
  U: { name: '曲がる', links: ['px', 'ny'], cells: [[0, 0]], cam: { eye: [1.7, 1.7, 1.7], target: [0.5, 0.5, 0.3], fov: 52 }, path: [[1, 0.5], [0.5, 0.5], [0.5, 0]] },
  W: { name: '窓の前を通る', links: ['px', 'nx'], cells: [[0, 0]], win: true, cam: BACK, path: [[1, 0.5], [0, 0.5]] },
  E: { name: '行き止まりの窓', links: ['px'], cells: [[0, 0]], win: true, cam: BACK, path: [[1, 0.5], [0.5, 0.5]] },
  G: { name: '門をくぐる', cells: [[0, 0], [0, -1]], gate: true, cam: BACK, path: [[0.5, 1], [0.5, -1]] },
  O: { name: '丸窓の前を通る', links: ['px', 'nx'], cells: [[0, 0]], round: 'wall', cam: FRONT_ROUND, path: [[1, 0.5], [0, 0.5]] },
  H: { name: '上半分の丸窓', links: ['px', 'nx'], cells: [[0, 0]], round: 'wall', open: 1, cam: FRONT_ROUND, path: [[1, 0.5], [0, 0.5]] },
  L: { name: '下半分の丸窓', links: ['px', 'nx'], cells: [[0, 0]], round: 'wall', open: -1, theme: 'girder', cam: FRONT_ROUND, path: [[1, 0.5], [0, 0.5]] },
  X: { name: '混ざった丸窓', links: ['px', 'nx'], cells: [[0, 0]], round: 'wall', mix: true, cam: FRONT_ROUND, path: [[1, 0.5], [0, 0.5]] },
  F: { name: '床の丸を横切る', links: ['px', 'nx'], cells: [[0, 0]], round: 'floor', cam: { eye: [0.5, 0.5, 2.4], target: [0.5, 0.5, 0], up: [0, -1, 0], fov: 24 }, path: [[1, 0.5], [0, 0.5]] },
};

export function createScene(R) {
  Object.assign(THEMES.arch.col, { walk: V.walk, cap: V.side, side: V.side, sideD: mixHex(V.side, V.shade, V.shadeAmount), rail: V.side, railD: mixHex(V.side, V.shade, V.shadeAmount) });
  Object.assign(THEMES.girder.col, { walk: V.walk, cap: '#7fb0b8', side: '#8fb9bd', sideD: '#567f88', rail: '#3f8f9c', railD: '#2d6b77' });
  THEMES.arch.ins = V.legIn; THEMES.arch.rh = V.rail.h; THEMES.arch.rt = V.rail.t;
  const an = ((-45 + V.shadow.angle) * Math.PI) / 180;
  SUN[0] = V.shadow.len * Math.cos(an); SUN[1] = V.shadow.len * Math.sin(an);
  R.setSun(); R.setLight([0, 0, -2], 12);
  const cache = new Map();
  // 部品 items を、動かし方 T で置いた立体。同じ物は使い回す
  const solid = (key, items, T, extra) => {
    if (!cache.has(key)) {
      const o = { chips: V.chip }, all = [meshOf(items.filter(isTop), o), meshOf(items.filter(i => !isTop(i)), o), bushMesh(items, V.bushAmount, V.bush.size, V.bush.color)];
      const d = all.map(a => R.mesh(bake(a, T, -LG)));
      if (extra) d.push(R.mesh(bake(new Float32Array(extra), T)));
      cache.set(key, d);
    }
    return cache.get(key);
  };
  const tkey = T => T.t.map(v => v.toFixed(2)).join() + T.m.flat().map(v => Math.round(v)).join('');
  // 壁に付いた空間は、足が横へ伸びる。地の色へ溶かす向きを、下ではなく壁の奥にする
  const sideways = T => Math.abs(T.m[2][2]) < 0.5, fadeOf = T => (sideways(T) ? [0, T.t[1] - 0.5, 0, -0.45] : undefined);
  const M = {
    grid: R.mesh(gridPlane(0.004, [-6, 6, -6, 6])), hero: heroWalkFrames({}, HH, 16), other: heroWalkFrames(OTHER, HH, 16), heroM: null,
    space(kind, T, color) { const k = KINDS[kind], items = road(k.cells, k.links, 1.7, 1, k.theme);
      if (k.mix) { const other = road(k.cells, k.links, 1.7, 1, 'girder'); items.splice(0, items.length, ...items.filter(i => i.part !== 'rail' && i.part !== 'post'), ...other.filter(i => i.part !== 'deck')); } // 混ざった場所:前の空間の橋に、後の空間の手すりと足が重なる
      if (k.win) items.push(...frameItems(0, 0, color, true)); if (k.gate) items.push(...frameItems(0, 0, color, false));
      const extra = k.round ? ringMesh(k.round === 'wall' ? [0.5, 1, 0.5] : [0.5, 0.5, 0], color, k.round === 'wall', k.open, k.mix ? COLORS.diff.gate : color) : null;
      return solid('s' + kind + color + tkey(T), items, T, extra).map(mesh => ({ mesh, edge: fadeOf(T) })); },
    road(cells, axis, T = ID, edge, theme = 'arch') { if (!cells.length) return []; const items = build({ theme, H: LG, cells: cells.map(([x, y]) => ({ x, y })), axis }, { period: 2 }).map(it => ({ ...it, theme, seed: 0 }));
      return solid('r' + theme + cells.join(';') + axis + tkey(T), items, T).map((mesh, i) => ({ mesh, edge: edge || (i ? fadeOf(T) : undefined) })); },
    end(up, T) { const link = up ? 'py' : 'ny', items = road([[0, 0]], [link, ...(up ? ['nx', 'ny'] : ['px', 'py'])], 0).filter(it => !up || isTop(it)), st = [];
      const B = (part, x0, x1, y0, y1, z0, z1) => st.push({ kind: 'box', part, theme: 'arch', seed: 4, b: { x0, x1, y0, y1, z0: LG + z0, z1: LG + z1 } });
      if (up) for (const [u0, u1, v0, v1, d0, d1] of [[0.02, 0.98, 0.02, 0.98, 0, 0.2], [0.08, 0.56, 0.1, 0.62, 0.2, 0.72], [0.5, 0.94, 0.36, 0.92, 0.2, 0.48], [0.3, 0.72, 0.56, 0.95, 0.2, 0.6]]) items.push({ kind: 'box', part: 'pier', theme: 'arch', seed: 3, b: { x0: u0, x1: u1, y0: v0, y1: v1, z0: LG - 0.16 - d1, z1: LG - 0.16 - d0 } });
      B('deck', 0.2, 0.75, -0.5, 0.5, -0.3, 0.002);
      for (let i = 0; i < 20; i++) { const x0 = 0.75 + i / 8, top = ((up ? 1 : -1) * (i + 1)) / 8; B('deck', x0, x0 + 1 / 8, -0.5, 0.5, top - 0.3, top); for (const y0 of [-0.5, 0.4375]) B('rail', x0, x0 + 1 / 8, y0, y0 + 0.0625, top, top + 0.1875); }
      const q = up ? -S2 : S2, Rz = { m: [[q, -q, 0], [q, q, 0], [0, 0, 1]], t: [0.5, 0.5, 0] }, key = 'e' + up + tkey(T);
      const body = solid(key, items, T).map(mesh => ({ mesh, edge: fadeOf(T) }));
      if (!cache.has(key + 's')) cache.set(key + 's', R.mesh(bake(bake(meshOf(st, { chips: 1 }), Rz, -LG), T)));
      const a = put(T, [0.5 + q * 1.7, 0.5 + q * 1.7, 0]), d = turn(T, [q / 1.8, q / 1.8, 0]);
      return [...body, { mesh: cache.get(key + 's'), edge: Math.hypot(d[0], d[1]) > 0.1 ? [a[0], a[1], d[0], d[1]] : undefined }]; },
    block(x, y) { const items = [{ kind: 'box', part: 'pier', theme: 'arch', seed: 9, col: ['#c9cfe6', '#aeb6d3', '#8d95b5'], b: { x0: x + 0.04, x1: x + 0.96, y0: y + 0.04, y1: y + 0.96, z0: 0, z1: LG + 0.96 } }]; return solid('b' + x + y, items, ID).map(mesh => ({ mesh })); },
    drone(cam, key) { const k = 'd' + key + cam.eye.map(v => v.toFixed(2)); if (!cache.has(k)) { const d = droneMesh({ color: V.cam.color, size: 1.25, base: cam.eye.slice(0, 2), z: cam.eye[2], target: cam.target, prop: 'down' }), p = bake(d.prop, { m: ID.m, t: d.hub }); cache.set(k, [R.mesh(d.data), R.mesh(p)]); } return cache.get(k).map(mesh => ({ mesh })); },
    person(p, dir, T, dist, who = 'hero', slot = 'heroM') { const f = M[who][walkFrame(dist, HH, 16)], [c, s] = dir, Rz = { m: [[c, -s, 0], [s, c, 0], [0, 0, 1]], t: [...p, 0] };
      M[slot] = R.mesh(bake(bake(f, Rz), T), M[slot]); return { mesh: M[slot] }; },
    cam: (kind, T) => putCam(T, KINDS[kind].cam), cells: (kind, T) => KINDS[kind].cells.map(([x, y]) => [put(T, [x, y, 0]), put(T, [x + 1, y + 1, 1])]),
  };
  return M;
}

// 映像のカメラ。上の向きを自由にできる(壁の上の空間を撮るため)。左右は箱庭の見え方に合わせる
export function perspective(c, near = 0.05, far = 60) {
  const [r0, u, f] = basis(c), r = r0.map(v => -v), t = 1 / Math.tan((c.fov * Math.PI) / 360), A = (far + near) / (near - far), B = (2 * far * near) / (near - far), e = c.eye, o = new Float32Array(16);
  for (let i = 0; i < 3; i++) { o[i * 4] = t * r[i]; o[i * 4 + 1] = t * u[i]; o[i * 4 + 2] = -A * f[i]; o[i * 4 + 3] = f[i]; }
  o[12] = -t * dot(r, e); o[13] = -t * dot(u, e); o[14] = A * dot(f, e) + B; o[15] = -dot(f, e);
  return o;
}
export const look = (video = false) => ({ tone: video ? [0, TONE[1], TONE[2]] : TONE, strength: [V.strength, V.strength], texScale: [V.texScale, V.texScale], bump: V.bump, shadow: V.shadow.alpha, shadowCol: rgb(V.shadow.color), shadowWalk: V.shadow.walk, soft: V.shadow.soft, grain: V.grain, grainSize: 2, grainDark: V.grainDark,
  veg: { color: rgb(V.veg.color), amount: V.veg.amount, size: V.veg.size, alpha: V.veg.alpha }, bush: { alpha: V.bush.alpha, time: 0, amp: 0 }, cell: { mode: 6, strength: V.cell.strength, color: rgb(V.cell.color), len: V.cell.len },
  grid: { stage: [-6, 6, -6, 6], hex: 6, fade: [1.3, 0.3], mode: 1, len: V.grid.len, color: rgb(V.grid.color), w: V.grid.w }, bg: video ? [1, 1, 1] : rgb(V.bg), leg: [V.leg[0], V.leg[1], 1], lamp: 1,
  stain: { color: rgb(V.stain.color), low: V.stain.low, lowH: V.stain.lowH, top: V.stain.top, topH: V.stain.topH, step: V.stain.step, topZ: -0.16 } });
export { NAME };
