// 場所と道筋の計算(画面なし):空間の中と箱庭の行き来、映像のカメラ、箱庭のカメラ、人物の道筋
//   空間は、原点のマス (0,0) を -x へ歩く向きで作り、置き方 { at マス, ang 回す角度(度)} で箱庭へ移す
import { perspVP } from '../../bridge/gl.js';
import { SETS } from '../../data/find/sets.js';
import { HEAD } from '../../rules/find.js';

export const D = Math.PI / 180,
  EL = Math.asin(1 / Math.sqrt(3)), // 箱庭のカメラの見下ろす角度
  ANG = { x: 0, y: 90, X: 180, Y: 270 }; // 歩く向きごとの、空間を回す角度

// 曲がる空間:曲がった後の道を、-x へ伸びる道として置くための置き方(角のマスが原点)
export const bendPose = (s, q) => {
  const c = toWorld([-0.5, 0.5, 0], q);
  return { at: [c[0] - 0.5, c[1] - 0.5, c[2]], ang: q.ang + (s.side === 'L' ? 90 : -90) };
};
export const turnOf = ang => [Math.cos(ang * D), Math.sin(ang * D)];
// 重力の向きが変わった面(0066):床の面を、x の軸で deg 度起こす。90 度で、y に立つ壁。壁の中では床と同じ座標で組み立て、描く直前に起こす
export function tipOf(y, deg = 90) {
  const c = deg === 90 ? 0 : Math.cos(deg * D),
    s = Math.sin(deg * D);
  return { m: [1, 0, 0, 0, c, -s, 0, s, c], t: [0, y, 0] };
}
export const wallTip = ({ wall }) => (wall == null ? undefined : tipOf(wall)); // 道か、繋いだ結果 r の壁
export const tipped = (tip, p) => (tip ? tip.t.map((t, i) => tip.m[i] * p[0] + tip.m[3 + i] * p[1] + tip.m[6 + i] * (p[2] || 0) + t) : p);
// 空間の中の点 → 箱庭の点。入口のマスの真ん中を軸に回す
export function toWorld([x, y, z = 0], { at, ang }) {
  const [c, s] = turnOf(ang),
    u = x - 0.5,
    v = y - 0.5;
  return [at[0] + 0.5 + u * c - v * s, at[1] + 0.5 + u * s + v * c, (at[2] || 0) + z];
}
// 箱庭の点 → 空間の中の点
export function toLocal([x, y, z = 0], { at, ang }) {
  const [c, s] = turnOf(ang),
    u = x - at[0] - 0.5,
    v = y - at[1] - 0.5;
  return [0.5 + u * c + v * s, 0.5 - u * s + v * c, z - (at[2] || 0)];
}
// 道の先へ向かって、地の色へ溶かす向き。空間の中の p の所の溶け具合が v、そこから x の向き dir へ len マス先で溶けきる
export function fadeEdge([x, y], dir, len, v, q) {
  const g = (1 - v) / Math.max(0.2, len),
    b = v / Math.max(0.001, g),
    [c, s] = turnOf(q.ang),
    p = toWorld([x - dir * b, y, 0], q);
  return [p[0], p[1], dir * g * c, dir * g * s];
}

// ---- 映像のカメラ ----
const mirror = p => [p[0], 1 - p[1], p[2]]; // side 'R' は、進む向きの左右を入れ替えた形
export function camOf(space, stop) {
  const c = SETS[space.set].stops[stop].cam;
  return space.side === 'L' ? c : { eye: mirror(c.eye), target: mirror(c.target), fov: c.fov };
}
// 道を撮るカメラ。使った支柱の上の道は、面のデータに無いので、歩く向きから決める
export function roadCam(r) {
  if (r.cam) return r.cam;
  const [x, y] = r.cells[0];
  return r.in === 'x' || r.in === 'X'
    ? { eye: [x + 2.4, y + 4.4, 1.9], target: [x + 1, y + 0.3, 0.4], fov: 25, drone: [x + 2.5, y + 1.1, 1.1] }
    : { eye: [x + 4.2, y + 2.1, 1.9], target: [x + 0.18, y + 0.56, 0.35], fov: 30, drone: [x + 3, y - 1.4, 1.2] };
}
// 画角の向き(度):見る点から見たカメラの方角。空間を箱庭に置いた向きでの値
export function angleOf(space, stop) {
  const c = camOf(space, stop);
  return Math.atan2(c.eye[1] - c.target[1], c.eye[0] - c.target[0]) / D + ANG[space.dir];
}
// 止まる画角の間も、カメラはなめらかに動く。d は箱庭での向き(度)、stops は [{ k, d }]。返すのは、空間の中でのカメラ
export function camAt(space, stops, d) {
  const turn = v => ((v % 360) + 360) % 360,
    list = stops.map(s => ({ ...s, ahead: turn(s.d - d) })).sort((a, b) => a.ahead - b.ahead),
    b = list[0],
    a = list.at(-1),
    span = 360 - a.ahead + b.ahead,
    t = span ? (360 - a.ahead) / span : 0,
    k = b.ahead === 0 ? 1 : t * t * (3 - 2 * t),
    A = camOf(space, a.k),
    C = camOf(space, b.k),
    mixed = (u, v) => u + (v - u) * k,
    far = c => Math.hypot(c.eye[0] - c.target[0], c.eye[1] - c.target[1]),
    target = A.target.map((v, i) => mixed(v, C.target[i])),
    r = mixed(far(A), far(C)),
    w = (d - ANG[space.dir]) * D;
  return { eye: [target[0] + Math.cos(w) * r, target[1] + Math.sin(w) * r, mixed(A.eye[2], C.eye[2])], target, fov: mixed(A.fov, C.fov) };
}
export const videoVP = cam => perspVP(cam.eye, cam.target, cam.fov, 1, 0.05, 60, true);

// ---- 箱庭のカメラ ----
// az は、いつもの向きから回した角度(ラジアン)。c は画面の (W/2, cy) に来る点、sc は1マスの大きさ(画素)
export function viewOf({ az = 0, c, sc, cy }, W, H) {
  const a = Math.PI / 4 + az,
    d = [Math.cos(a) * Math.cos(EL), Math.sin(a) * Math.cos(EL), Math.sin(EL)],
    far = 80,
    h = (H / sc) * Math.sqrt(2 / 3),
    vp = perspVP(c.map((v, i) => v + d[i] * far), c, (2 * Math.atan(h / 2 / far)) / D, W / H, 20, 160, true),
    up = 1 - (2 * cy) / H;
  for (let i = 0; i < 16; i += 4) vp[i + 1] += up * vp[i + 3];
  const pr = p => {
    const q = [0, 1, 3].map(r => vp[r] * p[0] + vp[4 + r] * p[1] + vp[8 + r] * (p[2] || 0) + vp[12 + r]);
    return [(q[0] / q[2] / 2 + 0.5) * W, (0.5 - q[1] / q[2] / 2) * H];
  };
  return { vp, pr };
}

// ---- 人物の道筋 ----(点 [x, y, z] を結んだ線。高さの変わる所は、階段)
export const lengthOf = pts => pts.slice(1).reduce((n, b, i) => n + Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]), 0);
// 進んだ距離 s の、場所と向き。階段の上では stair { u 階段の始まりから, len 階段の長さ }
export function along(pts, s) {
  let d = 0,
    from = 0;
  const flat = i => i < 1 || i >= pts.length || pts[i][2] - pts[i - 1][2] < 1e-6;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!flat(i) && flat(i - 1)) from = d;
    if (s <= d + l || i === pts.length - 1) {
      const k = l ? Math.max(0, Math.min(1, (s - d) / l)) : 0,
        at = { p: a.map((v, j) => v + (b[j] - v) * k), dir: l ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : [-1, 0] };
      if (flat(i)) return at;
      let len = d + l - from;
      for (let j = i + 1; !flat(j); j++) len += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
      return { ...at, stair: { u: s - from, len } };
    }
    d += l;
  }
  return { p: pts[0], dir: [-1, 0] };
}

const mid = ([x, y], z) => [x + 0.5, y + 0.5, z];
export const backOf = (c, dir, z) => [c[0] + 0.5 - HEAD[dir][0] / 2, c[1] + 0.5 - HEAD[dir][1] / 2, z]; // そのマスに入る辺の真ん中
// 盤面の道の、各マスに入る向きと、出る向き
export function cellDirs(road) {
  const to = (a, b) => (b[0] !== a[0] ? 'x' : 'y');
  return road.cells.map((c, i) => [i ? to(road.cells[i - 1], c) : road.in, i < road.cells.length - 1 ? to(c, road.cells[i + 1]) : road.out || road.in]);
}
export const looksOut = road => !!(road.exit?.match || road.exit?.gaze); // 次の映像へ、窓や形で切り替わる道
// 盤面の道の道筋(入る辺 → マスの真ん中 → 出る辺)。stop なら、主人公が次の映像へ移る所まで(窓の前では、最後のマスの真ん中)
export function pathPoints(road, stop) {
  const dirs = cellDirs(road),
    pts = [backOf(road.cells[0], road.in, road.z)];
  road.cells.forEach((c, i) => {
    const o = HEAD[dirs[i][1]];
    pts.push(mid(c, road.z), [c[0] + 0.5 + o[0] / 2, c[1] + 0.5 + o[1] / 2, road.z]);
  });
  if (stop && looksOut(road)) pts.pop();
  return pts;
}
// 繋がる辺の名前(src/bridge/rule.js の links)
export const linksOf = ([i, o]) => [i === 'x' ? 'px' : 'py', o === 'x' ? 'nx' : 'ny'];
// 盤面の道の、マスごとの繋がる辺。窓が門に替わったら(opened)、門の向きへ曲がる
export const roadLinks = (road, opened) =>
  cellDirs(road).map((d, i) => {
    const turn = opened && i === road.cells.length - 1 && road.exit?.match;
    return linksOf(turn ? [d[0], turn.dir] : d);
  });

// 箱庭の画面で、場所 p にいる人が、マス c に立つ障害物の裏に隠れるか
export function behind([x, y, z], c) {
  const side = (x - y - c[0] + c[1]) * 0.866, // 画面の横のずれ
    high = (c[0] + c[1] + 1 - x - y) / 2 - c[2] + z + 0.4; // 障害物の足もとの床から、人の真ん中までの高さ
  return x + y < c[0] + c[1] + 1 && Math.abs(side) < 0.6 && high > -0.5 && high < 1.9;
}

// ---- 窓の外を見る ----(窓は { c 前に立つマスの真ん中, n 外の向き })
const EDGE = { nx: [-1, 0], ny: [0, -1], px: [1, 0], py: [0, 1] };
export const roadWindow = road => road.window && { c: [road.cells.at(-1)[0] + 0.5, road.cells.at(-1)[1] + 0.5], n: EDGE[road.window.edge] };
export const lookEdge = space => (space.side === 'L' ? 'ny' : 'py'); // 型 look の、窓の付く辺
export function lookWindow(space, q) {
  if (space.set !== 'look') return null;
  const [c, s] = turnOf(q.ang),
    n = EDGE[lookEdge(space)];
  return { c: toWorld([0.5, 0.5], q).slice(0, 2), n: [n[0] * c - n[1] * s, n[0] * s + n[1] * c] };
}
// 場所 p、体の向き dir の人が、窓の前で顔を向ける角度(ラジアン)。近づくほど向く
export function lookAt(p, dir, windows) {
  for (const w of windows) {
    const d = w ? Math.hypot(p[0] - w.c[0], p[1] - w.c[1]) : 9;
    if (d > 1.1) continue;
    const a = Math.atan2(w.n[1], w.n[0]) - Math.atan2(dir[1], dir[0]),
      yaw = Math.atan2(Math.sin(a), Math.cos(a)),
      k = Math.min(1, (1.1 - d) / 0.6);
    return Math.max(-1.45, Math.min(1.45, yaw)) * k * k * (3 - 2 * k);
  }
  return 0;
}
// 繋いで伸びた道の道筋
export function routePoints(r) {
  const [hx, hy] = HEAD[r.dir],
    z = r.entry[2],
    pts = [backOf(r.entry, r.dir, z), [r.entry[0] + 0.5 + hx / 2, r.entry[1] + 0.5 + hy / 2, z]];
  for (const c of r.route) {
    const o = HEAD[c.out || c.dir];
    if (c.out) pts.push(mid(c.at, c.at[2]));
    pts.push([c.at[0] + 0.5 + o[0] / 2, c.at[1] + 0.5 + o[1] / 2, c.at[2] + (c.up ? 1 : 0)]);
  }
  return pts;
}
// スタートとゴールの階段の道筋(マスの真ん中から、画面の真下・真上へ)。n はマスの真ん中からの長さ
export const STAIR = 3.375; // 階段の先の、見えなくなる所
export function endPoint([x, y], z, up, n) {
  const k = (up ? -1 : 1) * Math.SQRT1_2 * n;
  return [x + 0.5 + k, y + 0.5 + k, z + (up ? 1 : -1) * Math.max(0, n - 0.75)];
}
// 階段の先が、地の色へ溶ける向き
export function endEdge([x, y], up) {
  const k = up ? -Math.SQRT1_2 : Math.SQRT1_2;
  const [from, len] = up ? [1, 1.3] : [1.7, 1.8]; // ゴールの階段は、短く見せる
  return [x + 0.5 + k * from, y + 0.5 + k * from, k / len, k / len];
}
