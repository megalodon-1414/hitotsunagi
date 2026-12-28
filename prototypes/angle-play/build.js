// 画角を探す試作の、立体とカメラ。橋・階段・人物・ドローンは、本体の部品(src/bridge、src/character)と、match-stage の立体(scene.js)を使う
//   空間は、原点のマス (0,0) を -x へ歩く向きで作り、向きと場所は描くときに付ける(pose)。塔は side が 'L' なら +y、'R' なら -y の側
import { createScene, perspective, look as look0, ID } from '../match-stage/scene.js';
import { build } from '../../src/bridge/rule.js';
import { meshOf, bushMesh, droneMesh, gridPlane, isTop, STRIDE } from '../../src/bridge/mesh.js';
import { V, LG, HH, OTHER, rgb } from '../../src/view/play3d/config.js';
import { heroParts, heroPose, heroBake, heroWalkFrames, walkFrame } from '../../src/character/hero.js';
import { HEAD } from './rules.js';

const D = Math.PI / 180,
  TOWER = 1.6, // 塔の高さ(床から)。低いと階段がはみ出す
  LEG = [1.2, 2.6, 0.95], // 足が地の色へ溶け始める深さ、長さ、強さ
  WCOL = ['#c9cfe6', '#aeb6d3', '#8d95b5'];
export const EL = Math.asin(1 / Math.sqrt(3)); // 箱庭のカメラの見下ろす角度
const NONE = [0, 0, 0];
const turnOf = ang => [Math.cos(ang * D), Math.sin(ang * D)];
// 空間の中の点 → 箱庭の点。入口のマスの真ん中を軸に回す
export function toWorld([x, y, z = 0], { at, ang }) {
  const [c, s] = turnOf(ang),
    u = x - 0.5,
    v = y - 0.5;
  return [at[0] + 0.5 + u * c - v * s, at[1] + 0.5 + u * s + v * c, (at[2] || 0) + z];
}
// 空間の中の、溶ける向き [x, y, dx, dy] → 箱庭の向き
export function edgeWorld([x, y, dx, dy], q) {
  const [c, s] = turnOf(q.ang),
    p = toWorld([x, y, 0], q);
  return [p[0], p[1], dx * c - dy * s, dx * s + dy * c];
}

// 道の先へ向かって、地の色へ溶かす。p の所の溶け具合が v、そこから向き dir へ len マス先で溶けきる(空間の中の場所と向き)
export function fadeEdge([x, y], dir, len, v, q) {
  const g = (1 - v) / Math.max(0.2, len),
    b = v / Math.max(0.001, g);
  return edgeWorld([x - dir * b, y, dir * g, 0], q);
}

// 映像のカメラ(原点の空間、side 'L')。hide 塔ごし/show 斜め後ろ/rev 反対側
const CAMS = {
  hide: { eye: [-0.5, 6.5, 0.9], target: [-0.5 + 6 * Math.tan(11 * D), 0.5, 0.45], fov: 30 },
  show: { eye: [4.9, 3.6, 2.1], target: [-0.45, 0.75, 0.45], fov: 27 },
  rev: { eye: [1.2, -5.4, 1.9], target: [0.1, 0.6, 0.55], fov: 32 },
};
const mirror = p => [p[0], 1 - p[1], p[2]]; // side 'R' は、進む向きの左右を入れ替えた形
export function camOf(side, stop) {
  const c = CAMS[stop];
  return side === 'L' ? c : { eye: mirror(c.eye), target: mirror(c.target), fov: c.fov };
}
// 画角の向き(度):見る点から見たカメラの方角。空間を ang 度回して置いているときの、箱庭での向き
export const angleOf = (side, stop, ang) => {
  const c = camOf(side, stop);
  return Math.atan2(c.eye[1] - c.target[1], c.eye[0] - c.target[0]) / D + ang;
};
// 止まる画角の間も、カメラはなめらかに動く。d は箱庭での向き(度)、stops は [{ k, d }]。返すのは、空間の中でのカメラ
export function camAt(side, stops, d, ang) {
  const turn = v => ((v % 360) + 360) % 360,
    list = stops.map(s => ({ ...s, ahead: turn(s.d - d) })).sort((a, b) => a.ahead - b.ahead),
    b = list[0],
    a = list.at(-1),
    span = 360 - a.ahead + b.ahead,
    t = span ? (360 - a.ahead) / span : 0,
    k = b.ahead === 0 ? 1 : t * t * (3 - 2 * t),
    A = camOf(side, a.k),
    C = camOf(side, b.k),
    mixed = (u, v) => u + (v - u) * k,
    far = c => Math.hypot(c.eye[0] - c.target[0], c.eye[1] - c.target[1]),
    target = A.target.map((v, i) => mixed(v, C.target[i])),
    r = mixed(far(A), far(C)),
    w = (d - ang) * D;
  return { eye: [target[0] + Math.cos(w) * r, target[1] + Math.sin(w) * r, mixed(A.eye[2], C.eye[2])], target, fov: mixed(A.fov, C.fov) };
}
export const ANG = { x: 0, y: 90 }; // 歩く向きごとの、空間を回す角度

// 箱庭のカメラ。az は、いつもの向きから回した角度(ラジアン)。c は画面の真ん中に来る点、sc は1マスの大きさ(画素)
export function viewOf({ az = 0, c, sc }, W, H) {
  const a = Math.PI / 4 + az,
    d = [Math.cos(a) * Math.cos(EL), Math.sin(a) * Math.cos(EL), Math.sin(EL)],
    far = 80,
    h = (H / sc) * Math.sqrt(2 / 3),
    fov = (2 * Math.atan(h / 2 / far)) / D,
    vp = perspective({ eye: c.map((v, i) => v + d[i] * far), target: c, fov }, 20, 160);
  for (let i = 0; i < 4; i++) vp[i * 4] *= H / W;
  const pr = p => {
    const q = [0, 1, 3].map(r => vp[r] * p[0] + vp[4 + r] * p[1] + vp[8 + r] * p[2] + vp[12 + r]);
    return [(q[0] / q[2] / 2 + 0.5) * W, (0.5 - q[1] / q[2] / 2) * H];
  };
  return { vp, pr };
}
export { perspective };
export const look = (video, hex = 6) => {
  const l = look0(video);
  return { ...l, leg: LEG, grid: { ...l.grid, hex } };
};

export function createBuild(R) {
  const M = createScene(R), // 色・光・影の設定もここで済む
    cache = new Map();
  // 部品から立体を作る。at は、作ったマス(アーチの継ぎ目の番号に使う)。立体は原点へ戻す
  const solid = (key, make, at = [0, 0]) => {
    if (!cache.has(key)) {
      const items = make(),
        o = { chips: V.chip },
        down = a => {
          for (let i = 0; i < a.length; i += STRIDE) {
            a[i] -= at[0];
            a[i + 1] -= at[1];
            a[i + 2] -= LG;
          }
          return a;
        };
      cache.set(
        key,
        [meshOf(items.filter(isTop), o), meshOf(items.filter(i => !isTop(i)), o), bushMesh(items, V.bushAmount, V.bush.size, V.bush.color)].map(a => R.mesh(down(new Float32Array(a)))),
      );
    }
    return cache.get(key).map(mesh => ({ mesh }));
  };
  const box = (part, x0, x1, y0, y1, z0, z1, more) => ({ kind: 'box', part, theme: 'arch', seed: 4, b: { x0, x1, y0, y1, z0: LG + z0, z1: LG + z1 }, ...more });
  const roadItems = (cells, more) => build({ theme: 'arch', H: LG, cells: cells.map(([x, y]) => ({ x, y })), ...more }, { period: 2 }).map(it => ({ ...it, theme: 'arch', seed: 0 }));
  // 上り階段1マス(8段、高さ1)。-x へ上る。原点のマス、下の端が高さ 0
  const stairItems = () =>
    Array.from({ length: 8 }, (_, i) => {
      const x1 = 1 - i / 8,
        x0 = x1 - 1 / 8,
        t = (i + 1) / 8;
      return [box('deck', x0, x1, 0, 1, t - 0.35, t), box('rail', x0, x1, 0, 0.0625, t, t + 0.1875), box('rail', x0, x1, 0.9375, 1, t, t + 0.1875)];
    }).flat();

  // 光も影も付かない、平らな色の棒。[始まり, 終わり, 太さ, 色]
  const beams = (list, old) => {
    const o = [],
      face = (a, b, c, d, col) => [a, b, c, a, c, d].forEach(p => o.push(...p, 0, 0, 1, ...col, 0, 0, 5));
    for (const [a, b, w, hex] of list) {
      const col = rgb(hex),
        f = b.map((v, i) => v - a[i]),
        l = Math.hypot(...f) || 1,
        n = f.map(v => v / l),
        r0 = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [-n[1], n[0], 0],
        rl = Math.hypot(...r0),
        r = r0.map(v => (v / rl) * w),
        u = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]],
        c = (p, i, j, e) => p.map((v, k) => v + r[k] * i + u[k] * j + n[k] * e * w),
        ring = (p, e) => [c(p, 1, 1, e), c(p, -1, 1, e), c(p, -1, -1, e), c(p, 1, -1, e)],
        A = ring(a, -1),
        B = ring(b, 1);
      for (let i = 0; i < 4; i++) face(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i], col);
      face(...A, col);
      face(...B, col);
    }
    return R.mesh(new Float32Array(o), old);
  };
  const tableMesh = ([cx, cy]) => {
    const o = [],
      N = 64,
      TOP = -0.42,
      LOW = -0.62,
      rgbs = Object.fromEntries(Object.entries({ top: '#fff8e2', rim: '#ffd35c', side: '#f0b323', dark: '#b97f00' }).map(([k, v]) => [k, rgb(v)])),
      at = (i, r, z) => [cx + Math.cos((i / N) * Math.PI * 2) * r, cy + Math.sin((i / N) * Math.PI * 2) * r, z],
      quad = (a, b, c, d, col) => [a, b, c, a, c, d].forEach(p => o.push(...p, 0, 0, 1, ...col, 0, 0, 5));
    for (let i = 0; i < N; i++) {
      quad(at(i, 0, TOP), at(i, 1.5, TOP), at(i + 1, 1.5, TOP), at(i + 1, 0, TOP), rgbs.top);
      quad(at(i, 1.5, TOP), at(i, 1.72, TOP), at(i + 1, 1.72, TOP), at(i + 1, 1.5, TOP), rgbs.rim);
      quad(at(i, 1.72, TOP), at(i + 1, 1.72, TOP), at(i + 1, 1.72, LOW), at(i, 1.72, LOW), i % 8 ? rgbs.side : rgbs.dark); // 縁の目盛り
    }
    return o;
  };
  const DOCK = ['#e0412f', '#b52f20', '#8f2418'];

  const P = {
    // 受け皿:道の入口(-x へ歩く向きで、原点のマスの +x の辺)に立つ。道の下へ張り出した皿と、両脇の柱
    dock: () =>
      solid('dock', () => {
        const d = (x0, x1, y0, y1, z0, z1) => ({ kind: 'box', part: 'door', col: DOCK, b: { x0, x1, y0, y1, z0: LG + z0, z1: LG + z1 } });
        return [d(0.94, 1.32, -0.14, 1.14, -0.5, -0.38), d(0.94, 1.32, -0.14, -0.04, -0.5, 0.06), d(0.94, 1.32, 1.04, 1.14, -0.5, 0.06), d(0.94, 1.06, -0.14, -0.02, 0.06, 0.46), d(0.94, 1.06, 1.02, 1.14, 0.06, 0.46)];
      }),
    // 撮れる場所の形だけ(縁取りに使う。足は入れない)
    plate: side => [
      { items: P.road(0).slice(0, 1), l: [0, 0] },
      { items: P.stair().slice(0, 1), l: [-1, 0] },
      { items: solid('head' + side, () => [box('pier', 0.04, 0.96, side === 'L' ? 1.04 : -0.96, side === 'L' ? 1.96 : -0.04, -0.3, TOWER)]).slice(1, 2), l: [-1, 0] },
    ],
    beams,
    // 回り舞台:撮れる場所の下の、丸い台。押すと回せることを、物の形で示す
    turntable: side => {
      const key = 'table' + side;
      if (!cache.has(key)) cache.set(key, R.mesh(new Float32Array(tableMesh([0, side === 'L' ? 1 : 0]))));
      return [{ mesh: cache.get(key) }];
    },
    grid: R.mesh(gridPlane(0.004, [-6, 6, -6, 6])),
    // 道1マス(-x へ歩く向き)。n は、アーチの継ぎ目を続けるための番号
    road: n => solid('road' + (n & 1), () => roadItems([[n & 1, 0]], { axis: 'x' }), [n & 1, 0]),
    stair: () => solid('stair', stairItems),
    tower: side => solid('tower' + side, () => [box('pier', 0.04, 0.96, side === 'L' ? 1.04 : -0.96, side === 'L' ? 1.96 : -0.04, -LG, TOWER, { seed: 9, col: WCOL })]),
    // 盤面の道の1マス。links は繋がる辺。float は、足が無く、浮いている(下を道が通れる)
    cell(links, [x, y], float) {
      const i = x & 1,
        j = y & 1,
        road = () => roadItems([[i, j]], { links });
      if (!float) return solid('cell' + links + i + j, road, [i, j]);
      const lump = ([x0, x1, y0, y1, a, b]) => box('pier', i + x0, i + x1, j + y0, j + y1, -0.16 - b, -0.16 - a, { seed: 3 });
      return solid('float' + links + i + j, () => [...road().filter(isTop), ...[[0.04, 0.96, 0.04, 0.96, 0, 0.2], [0.1, 0.6, 0.12, 0.66, 0.2, 0.62], [0.46, 0.92, 0.4, 0.9, 0.2, 0.44]].map(lump)], [i, j]);
    },
    end: (up, x, y, z) => M.end(up, { m: ID.m, t: [x, y, z] }),
    // ドローン(原点に浮き、-x を見る)。羽根は別の立体
    drone() {
      if (!cache.has('drone')) {
        const d = droneMesh({ color: V.cam.color, size: 1.25, base: [0, 0], z: 0, target: [-1, 0, -0.35], prop: 'down' });
        cache.set('drone', { body: R.mesh(d.data), prop: R.mesh(d.prop), hub: d.hub });
      }
      return cache.get('drone');
    },
  };

  // 空間の置き方 q:{ at マス, ang 回す角度 }。空間の中のマス l=[x, y, z] に置いた部品を、箱庭の場所へ移す
  const pose = (items, l, q, more) => {
    const [c, s] = turnOf(q.ang),
      p = toWorld([l[0], l[1], l[2] || 0], q);
    return items.map(it => ({ ...it, rot: [c, s], off: p, texO: NONE, ...more }));
  };

  const walk = { hero: heroWalkFrames({}, HH, 16), other: heroWalkFrames(OTHER, HH, 16) },
    frames = Object.fromEntries(Object.entries(walk).map(([k, f]) => [k, f.map(a => R.mesh(a))])),
    stand = Object.fromEntries([['hero', {}], ['other', OTHER]].map(([k, o]) => [k, R.mesh(heroBake(heroParts(o), heroPose({ amp: 0, t: 1 }), HH))]));
  // 人物。p:場所、dir:向き、dist:歩いた距離(null は立ち止まり)
  const person = (who, p, dir, dist, edge) => ({ mesh: dist == null ? stand[who] : frames[who][walkFrame(dist, HH, 16)], off: p, rot: dir, texO: NONE, edge });

  return { P, pose, person };
}

// 折れ線の道を、進んだ距離で辿る。points は [x, y, z]。返すもの:場所と向き
export function along(points, s) {
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= d + l || i === points.length - 1) {
      const k = l ? Math.max(0, Math.min(1, (s - d) / l)) : 0;
      return { p: a.map((v, j) => v + (b[j] - v) * k), dir: l ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : [-1, 0] };
    }
    d += l;
  }
  return { p: points[0], dir: [-1, 0] };
}
export const lengthOf = pts => pts.slice(1).reduce((n, b, i) => n + Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]), 0);

const mid = ([x, y], z) => [x + 0.5, y + 0.5, z];
const back = (c, dir, z) => [c[0] + 0.5 - HEAD[dir][0] / 2, c[1] + 0.5 - HEAD[dir][1] / 2, z]; // そのマスに入る辺の真ん中
// 盤面の道の、人物の道筋(入る辺 → マスの真ん中 → 出る辺)
export function pathPoints(road) {
  const dirs = cellDirs(road),
    pts = [back(road.cells[0], road.in, road.z)];
  road.cells.forEach((c, i) => {
    pts.push(mid(c, road.z));
    const o = dirs[i][1];
    if (o) pts.push([c[0] + 0.5 + HEAD[o][0] / 2, c[1] + 0.5 + HEAD[o][1] / 2, road.z]);
  });
  return pts;
}
// 各マスに入る向きと、出る向き
export function cellDirs(road) {
  const to = (a, b) => (b[0] !== a[0] ? 'x' : 'y');
  return road.cells.map((c, i) => [i ? to(road.cells[i - 1], c) : road.in, i < road.cells.length - 1 ? to(c, road.cells[i + 1]) : road.out || road.in]);
}
// 繋がる辺の名前(src/bridge/rule.js の links)
export const linksOf = ([i, o]) => [i === 'x' ? 'px' : 'py', o === 'x' ? 'nx' : 'ny'];
// 繋いで伸びた道の、人物の道筋
export function routePoints(r) {
  const [hx, hy] = HEAD[r.dir],
    z = r.entry[2],
    pts = [back(r.entry, r.dir, z), [r.entry[0] + 0.5 + hx / 2, r.entry[1] + 0.5 + hy / 2, z]];
  for (const c of r.route) pts.push([c.at[0] + 0.5 + hx / 2, c.at[1] + 0.5 + hy / 2, c.at[2] + (c.up ? 1 : 0)]);
  return pts;
}
