// 箱庭:空間・道・階段の立体を作り、風景として描く
import { meshOf, bushMesh, isTop, droneMesh } from '../../bridge/mesh.js';
import { build } from '../../bridge/rule.js';
import { FX, V, LG, S2, RT, RH, X0, CUT, nameOf, HVEC, rgb, TONE, stairEdge, toneCss, PAT, G, CAMT, FRAME, mixHex } from './config.js';
import { levelOf, riseOf } from '../../rules/index.js';
import { S, ent, bx, g, glc, grain, P2, toBox, gone } from './state.js';

// ---- 立体 ----
export const tag = (items, seed = 0) => items.map(it => ({ ...it, theme: 'arch', seed }));

function part(items, extra = [], old = {}) {
  const o = { chips: V.chip };
  return {
    top: S.R.mesh(meshOf([...items.filter(isTop), ...extra], o), old.top),
    legs: S.R.mesh(
      meshOf(
        items.filter(it => !isTop(it)),
        o,
      ),
      old.legs,
    ),
    bush: S.R.mesh(bushMesh(items, V.bushAmount, V.bush.size, V.bush.color), old.bush),
  };
}

// 床の一覧(floors)から、橋の部品を作る。c は床の場所の原点のマス。平らな床は橋の1マス、階段は橋の1マスの上に段を重ねる
//   links(f, i) は、その床が繋がる向き。階段の下のアーチは、いつも1マスに1つ
const NAMES = v => [nameOf(v), nameOf([-v[0], -v[1]])];
export function floorItems(floors, c, links = null, period = 1) {
  return floors.flatMap((f, i) => {
    const x = c[0] + f.a,
      y = c[1] + f.b,
      H = LG + f.z;
    if (!f.dir) return build({ theme: 'arch', H, cells: [{ x, y }], links: links(f, i) }, { period });
    const base = build({ theme: 'arch', H, cells: [{ x, y }], links: NAMES(f.dir) }, { period: 1 }).filter(it => it.part !== 'rail' && it.part !== 'post');
    return [...base, ...stepItems(x, y, H, f.dir)];
  });
}

// 階段1マス分の段(1マスで高さ1、8段)。手すりは段ごと。段の立ち上がりには、石の色の面を付ける(段が見えるように)
function stepItems(x, y, H, up) {
  const out = [],
    n = 8,
    // u は上る向きに進んだ長さ(0〜1)、w は横
    B = (part, u0, u1, w0, w1, z0, z1) => {
      const m = up[0] + up[1] > 0 ? [u0, u1] : [1 - u1, 1 - u0],
        b = up[0] ? { x0: x + m[0], x1: x + m[1], y0: y + w0, y1: y + w1 } : { x0: x + w0, x1: x + w1, y0: y + m[0], y1: y + m[1] };
      out.push({ kind: 'box', part, b: { ...b, z0, z1 } });
    };
  for (let i = 0; i < n; i++) {
    const u0 = i / n,
      u1 = (i + 1) / n,
      z = H + u1;
    B('deck', u0, u1, 0, 1, H, z);
    B('rail', u0 - 0.004, u0 + 0.02, RT, 1 - RT, z - 1 / n, z - 0.004);
    for (const w of [0, 1 - RT]) B('rail', u0, u1, w, w + RT, z, z + RH);
  }
  return out;
}

// カメラ(浮かぶ球)の置き場所と画角。空間の床の真ん中から、カメラの側(view。無ければ手前)へ離した、マス目の交点。低く浮き、プロペラは下(仮)
//   1マスの空間:手前の角から、もう1つ手前の交点。階段の空間:床が2マス分あるので、さらに離して、少し高く、画角を狭める
function camOf(cell, floors, view) {
  const n = floors.length,
    mid = k => floors.reduce((v, f) => v + f[k], 0) / n + 0.5,
    tall = floors.some(f => f.dir),
    m = [cell[0] + mid('a'), cell[1] + mid('b')],
    h = tall ? floors.reduce((v, f) => v + f.z + (f.dir ? 0.5 : 0), 0) / n : 0, // 床の高さの真ん中
    far = tall ? CAMT.far : 1.5,
    snap = v => (view[0] * view[1] > 0 ? Math.floor(v + 0.5) : v);
  return {
    base: [snap(m[0] + view[0] * far), snap(m[1] + view[1] * far)],
    z: tall ? h + CAMT.z : 0.2,
    target: [m[0], m[1], LG + (tall ? h / 2 + CAMT.look : 0.2)],
    fov: tall ? CAMT.fov : V.video.fov,
  };
}

// 映像にだけ映す、空間の前後の道1マスずつ(先は白へ溶ける)。箱庭の道は使わない:どこに置いても、映像は変わらない(0038)
function viaItems(cell, floors, shape, inH, outH) {
  const path = shape ? shape.path : [[0.5, 0.5, 0]],
    out = [];
  const add = (h, p, k) => {
    // p から向き h へ(k=1)、または h で p へ来る(k=-1)1マス
    const l = levelOf(h),
      up = riseOf(h) * k,
      q = shape ? p : [0.5 + (l[0] * k) / 2, 0.5 + (l[1] * k) / 2, 0];
    out.push({ a: Math.floor(q[0] + (l[0] * k) / 2), b: Math.floor(q[1] + (l[1] * k) / 2), z: q[2] + Math.min(0, up), dir: up ? [l[0] * k * up, l[1] * k * up] : null, l });
  };
  if (inH) add(inH, path[0], -1);
  if (outH) add(outH, path[path.length - 1], 1);
  return floorItems(out, cell, f => NAMES(f.l));
}

// 窓と門の枠。f は shape.frame。枠の真ん中を原点に、u 枠に沿う向き、n 外へ出る向きで置く
const tones = h => [h, mixHex(h, '#101418', 0.17), mixHex(h, '#101418', 0.32)];
function frameItems(cell, f) {
  const c = [cell[0] + f.cut[0] + f.n[0] / 2, cell[1] + f.cut[1] + f.n[1] / 2],
    col = tones(FRAME.color[f.type]),
    B = (u0, u1, d, z0, z1) => {
      const b = f.n[1]
        ? { x0: c[0] + u0 - 0.5, x1: c[0] + u1 - 0.5, y0: c[1] - d, y1: c[1] + d }
        : { x0: c[0] - d, x1: c[0] + d, y0: c[1] + u0 - 0.5, y1: c[1] + u1 - 0.5 };
      return { kind: 'box', part: 'frame', col, b: { ...b, z0: LG + z0, z1: LG + z1 } };
    };
  const it = [B(0.08, 0.17, 0.05, 0, 1), B(0.83, 0.92, 0.05, 0, 1), B(0.08, 0.92, 0.05, 1, 1.09)]; // 柱2本と、上の梁
  it.push(B(0.06, 0.19, 0.06, 1.09, 1.17), B(0.81, 0.94, 0.06, 1.09, 1.17), B(0.36, 0.64, 0.04, 1.09, 1.18)); // 上の飾り
  if (f.type === 'window') it.push(B(0.17, 0.83, 0.04, 0, 0.27), B(0.13, 0.87, 0.07, 0.27, 0.32)); // 腰壁(窓だけ。ここは通れない)
  return it;
}
// 窓と門のカメラ:枠の外の、斜めから。カメラの場所は、枠との位置だけで決まる(前後の映像で同じになる)
function frameCam(cell, f) {
  const u = [f.view[0] - f.n[0], f.view[1] - f.n[1]], // 枠に沿って、カメラが寄っている側
    c = [cell[0] + f.cut[0], cell[1] + f.cut[1]],
    at = ([x, y, z]) => [c[0] + u[0] * (x - 0.5) + f.n[0] * (0.5 - y), c[1] + u[1] * (x - 0.5) + f.n[1] * (0.5 - y), LG + z],
    eye = at(FRAME.cam.eye);
  return { base: [eye[0], eye[1]], z: FRAME.cam.eye[2], target: at(FRAME.cam.target), eye, fov: FRAME.cam.fov };
}

// 空間の、置き方ごとの形。rot は回して置いた回数、open は上書きした空間で入口の代わりに開ける側(無ければ、映像と同じ形)
//   作った物は取っておき、同じ置き方では使い回す
export function setForm(e, rot = 0, open = null) {
  const id = rot + '|' + (open || '');
  if (e.form === id) return;
  e.form = id;
  const base = e.bodies.get(rot + '|') || e.bodies.set(rot + '|', spaceBody(e, rot, null)).get(rot + '|');
  Object.assign(e, base, { vm: base.m });
  if (open) {
    if (!e.bodies.has(id)) e.bodies.set(id, spaceBody(e, rot, open));
    e.m = e.bodies.get(id).m; // 箱庭だけ。映像は、置き方で変わらない(0038)
  }
}
function spaceBody(e, rot, open) {
  const t = e.shapes[rot],
    fl = t.floors,
    // 床が繋がる向き:前後の床と、入口・出口の側。行き止まりでは、入口だけ
    to = (f, q, h) => (q ? nameOf([q.a - f.a, q.b - f.b]) : h && nameOf(levelOf(h))),
    links = (f, i) => [to(f, fl[i - 1], open || [-t.inH[0], -t.inH[1]]), to(f, fl[i + 1], t.outH)].filter(Boolean),
    items = tag(floorItems(fl, e.ref, links), 1.7 + e.key * 2.1);
  if (open) return { m: part(items) };
  return entBody(e.ref, t.inH, t.outH, items, [], t);
}

function entBody(cell, inH, outH, items, extra, shape) {
  const floors = shape ? shape.floors : [{ a: 0, b: 0, z: 0, dir: null }];
  const f = shape && shape.frame,
    e = { inH, outH, floors, shape, m: part(items, extra), via: part(tag(viaItems(cell, floors, shape, inH, outH)), []) },
    c = f ? frameCam(cell, f) : camOf(cell, floors, shape ? shape.view : [1, 1]); // 箱庭の枠の外(余白)へ出てもよい
  e.frame = f ? S.R.mesh(meshOf(frameItems(cell, f), {})) : null;
  const info = droneMesh({ color: V.cam.color, size: V.cam.size, base: c.base, z: LG + c.z, target: c.target, prop: 'down' });
  e.cam = { info, fov: c.fov, eye: c.eye, target: c.target, body: S.R.mesh(info.data), prop: S.R.mesh(info.prop) };
  return e;
}

function makeEnt(key, kind, cell, inH, outH, items, extra) {
  const e = { key, kind, ref: cell.slice(), pos: cell.slice(), slide: null, ...entBody(cell, inH, outH, items, extra) };
  e.vm = e.m; // 映像に映す形
  return e;
}

// 道を止める建物(ステージの blocks):道の面から1マス立ち上がる、飾りのない石の塔(仮)。足は橋と同じように下へ溶ける
export function makeBlocks() {
  const items = S.L.blocks.flatMap(([x, y]) => {
    const box = (part, d, z0, z1) => ({ kind: 'box', part, b: { x0: x + d, x1: x + 1 - d, y0: y + d, y1: y + 1 - d, z0: LG + z0, z1: LG + z1 } });
    return [box('pier', 0.06, -LG, 0.86), box('deck', 0.02, 0.86, 1)];
  });
  return items.length ? part(tag(items, 6.1)) : null;
}

function stairMesh(up, seed) {
  const it = [],
    n = 24,
    B = (part, x0, x1, y0, y1, z0, z1) => it.push({ kind: 'box', part, b: { x0, x1, y0, y1, z0: LG + z0, z1: LG + z1 } });
  B('deck', 0.2, X0, -0.5, 0.5, -0.3, 0.002);
  for (const y0 of [-0.5, 0.5 - RT]) B('rail', 0.5 - S2, X0, y0, y0 + RT, 0, RH); // 踊り場(マスの角を包む)と、その手すり
  for (let i = 0; i < n; i++) {
    const x0 = X0 + i / 8,
      x1 = x0 + 1 / 8,
      top = ((up ? 1 : -1) * (i + 1)) / 8;
    B('deck', x0, x1, -0.5, 0.5, top - 0.3, top);
    if (up) B('rail', x0 - 0.004, x0 + 0.02, -0.5 + RT, 0.5 - RT, top - 1 / 8, top - 0.004);
    else B('rail', x1 - 0.02, x1 + 0.004, -0.5 + RT, 0.5 - RT, top - 1 / 8, top - 0.004);
    for (const y0 of [-0.5, 0.5 - RT]) B('rail', x0, x1, y0, y0 + RT, top - (up ? 1 / 8 : 0), top + RH);
  }
  if (up) return S.R.mesh(meshOf(tag(it, seed), { chips: V.chip })); // ゴールは門なし
  const a = X0 - 0.14;
  B('post', a, a + 0.14, -0.5, -0.5 + 0.1, 0, 1.05);
  B('post', a, a + 0.14, 0.5 - 0.1, 0.5, 0, 1.05);
  B('post', a - 0.01, a + 0.15, -0.52, 0.52, 1.05, 1.17);
  B('post', a, a + 0.14, -0.2, 0.2, 1.17, 1.24); // 門:階段の始まりに立つ
  return S.R.mesh(meshOf(tag(it, seed), { chips: V.chip }));
}

export const noCorner = (items, c, up) =>
  items.filter(
    it =>
      !(
        it.part === 'post' &&
        it.b &&
        (up
          ? it.b.x1 <= c[0] + RT + 1e-6 && it.b.y1 <= c[1] + RT + 1e-6
          : it.b.x0 >= c[0] + 1 - RT - 1e-6 && it.b.y0 >= c[1] + 1 - RT - 1e-6)
      ),
  ); // 階段の側の角に立つ柱は、踊り場の真ん中に残るので外す

function stairOf(c, up) {
  const q = up ? -1 : 1,
    d = [q * S2, q * S2];
  return { mesh: stairMesh(up, up ? 5 : 4), rot: d, at: [c[0] + 0.5, c[1] + 0.5], dir: d };
}

function sideRails(c, up, links) {
  const out = [],
    B = (x0, x1, y0, y1) =>
      out.push({
        kind: 'box',
        part: 'rail',
        theme: 'arch',
        seed: 0,
        b: { x0: c[0] + x0, x1: c[0] + x1, y0: c[1] + y0, y1: c[1] + y1, z0: LG, z1: LG + RH },
      });
  if (up) {
    if (!links.includes('nx')) B(0, RT, S2, 1);
    if (!links.includes('ny')) B(S2, 1, 0, RT);
  } else {
    if (!links.includes('px')) B(1 - RT, 1, 0, CUT);
    if (!links.includes('py')) B(0, CUT, 1 - RT, 1);
  }
  return out;
}

export function makeEnts() {
  const T = S.L.derived,
    cellsOf = c => [{ x: c[0], y: c[1] }],
    out = [];
  const sh = T.start.h || [0, -1],
    sl = nameOf(sh),
    sc = S.L.start.cell;
  out.push(
    makeEnt(
      'start',
      'start',
      sc,
      null,
      sh,
      tag(noCorner(build({ theme: 'arch', H: LG, cells: cellsOf(sc), links: [...new Set([sl, 'px', 'py'])] }, { period: 1 }), sc, false)),
      sideRails(sc, false, [sl]),
    ),
  );
  out[0].stair = stairOf(sc, false);
  for (const sp of S.L.spaces) {
    if (!sp.shape) continue;
    const e = { key: sp.id, kind: 'space', ref: sp.init.slice(), pos: sp.init.slice(), slide: null, shapes: sp.shapes, bodies: new Map() };
    setForm(e);
    out.push(e);
  }
  const gh = HVEC[S.L.goal.opt.din] || [0, -1],
    gl = nameOf([-gh[0], -gh[1]]),
    gc = S.L.goal.cell,
    gz = LG - 0.16; // ゴールは浮かぶ:足の代わりに、下へ不ぞろいに欠けた岩(仮)
  const rock = [
    [0.02, 0.98, 0.02, 0.98, 0, 0.2],
    [0.08, 0.56, 0.1, 0.62, 0.2, 0.72],
    [0.5, 0.94, 0.36, 0.92, 0.2, 0.48],
    [0.3, 0.72, 0.56, 0.95, 0.2, 0.6],
    [0.36, 0.6, 0.28, 0.56, 0.72, 1.12],
    [0.62, 0.86, 0.08, 0.4, 0.2, 0.4],
    [0.14, 0.34, 0.66, 0.9, 0.2, 0.36],
  ].map(([u0, u1, v0, v1, d0, d1]) => ({
    kind: 'box',
    part: 'pier',
    b: { x0: gc[0] + u0, x1: gc[0] + u1, y0: gc[1] + v0, y1: gc[1] + v1, z0: gz - d1, z1: gz - d0 },
  }));
  out.push(
    makeEnt(
      'goal',
      'goal',
      gc,
      gh,
      null,
      [
        ...tag(
          noCorner(build({ theme: 'arch', H: LG, cells: cellsOf(gc), links: [...new Set([gl, 'nx', 'ny'])] }, { period: 1 }), gc, true),
        ).filter(isTop),
        ...tag(rock, 3.3),
      ],
      sideRails(gc, true, [gl]),
    ),
  );
  out[out.length - 1].stair = stairOf(gc, true);
  return out;
}

export function buildRoads() {
  const runs = [];
  let cur = null;
  S.ext = {};
  for (const c of S.st.roads) {
    const p = cur && cur.cells[cur.cells.length - 1];
    if (!cur || cur.own !== c.own || cur.v[0] !== c.v[0] || cur.v[1] !== c.v[1] || p.x + c.v[0] !== c.x || p.y + c.v[1] !== c.y) {
      cur = { own: c.own, v: c.v, cells: [], fade: false };
      runs.push(cur);
    }
    cur.cells.push(c);
    if (c.fade) cur.fade = true;
  }
  S.roads = runs.map((r, i) => {
    const cells = r.cells.map(c => ({ x: c.x, y: c.y })),
      last = cells[cells.length - 1],
      up = r.cells[0].up, // 階段の道の、上る向き。平らなら null
      l = levelOf(r.v),
      tip = c => [l[0] > 0 ? c.x : l[0] < 0 ? c.x + 1 : 0, l[1] > 0 ? c.y : l[1] < 0 ? c.y + 1 : 0, l[0], l[1]], // そのマスの、進む向きの始まりの辺から溶ける
      mine = r.own === 'hero';
    if (r.fade && !mine) for (let k = 1; k <= 3; k++) cells.push({ x: last.x + r.v[0] * k, y: last.y + r.v[1] * k }); // 余白へ3マス続き、先が溶ける
    const edge = r.fade ? tip(cells[cells.length - 1]) : null;
    if (!mine && ent(r.own)) (S.ext[r.own] = S.ext[r.own] || {})[r.cells[0].back ? 'back' : 'fwd'] = { cells, edge, near: r.cells.map(c => c.near) };
    // 平らな道は、続いた橋。階段の道は、1マスごとに高さ 0 から始まる段(見た目では、ひと続きの階段になる)
    const items = up
      ? cells.flatMap(c => floorItems([{ a: 0, b: 0, z: 0, dir: up }], [c.x, c.y]))
      : build({ theme: 'arch', H: LG, cells, axis: r.v[0] ? 'x' : 'y' }, { period: V.period });
    S.pool[i] = part(tag(items), [], S.pool[i]);
    return { m: S.pool[i], edge, own: r.own, id: r.own + (up ? ':up' : ':') + cells.map(c => c.x + ',' + c.y).join(';'), z: 0 };
  });
  if (S.phase !== 'clear' && S.phase !== 'done') {
    const g = ent('goal'),
      c = { x: g.pos[0] - g.inH[0], y: g.pos[1] - g.inH[1] },
      v = [-g.inH[0], -g.inH[1]]; // ゴールにも、スタートと同じく、1マスだけ薄くなる道(入口の側)。ほかの道がそこに来たら、出さない
    if (!S.st.roads.some(q => q.x === c.x && q.y === c.y)) {
      g.stubM =
        g.stubM || part(tag(build({ theme: 'arch', H: LG, cells: [c], axis: v[0] ? 'x' : 'y' }, { period: V.period })).filter(isTop), []);
      S.roads.push({
        m: g.stubM,
        edge: [v[0] > 0 ? c.x : v[0] < 0 ? c.x + 1 : 0, v[1] > 0 ? c.y : v[1] < 0 ? c.y + 1 : 0, v[0], v[1]],
        own: 'goal',
        id: 'goal:stub',
        z: 0,
      });
    }
  }
}

// 描き方の値(色の調子、影、汚れなど)
export function lookOf(now, dpr) {
  return {
    tone: TONE,
    strength: [V.strength, V.strength],
    texScale: [V.texScale, V.texScale],
    bump: V.bump,
    shadow: V.shadow.alpha,
    shadowCol: rgb(V.shadow.color),
    shadowWalk: V.shadow.walk,
    soft: V.shadow.soft,
    dither: false,
    grain: V.grain,
    grainSize: dpr,
    grainDark: V.grainDark,
    veg: { color: rgb(V.veg.color), amount: V.veg.amount, size: V.veg.size, alpha: V.veg.alpha },
    bush: { alpha: V.bush.alpha, time: (now / 1000) * V.bush.speed, amp: V.bush.amp },
    cell: { mode: V.cell.mode, strength: V.cell.strength, color: rgb(V.cell.color), len: V.cell.len },
    grid: {
      stage: [-S.N, S.N, -S.N, S.N],
      hex: S.N,
      fade: [1.3, 0.3],
      mode: V.grid.mode,
      len: V.grid.len,
      color: rgb(V.grid.color),
      w: V.grid.w,
    },
    bg: rgb(V.bg),
    leg: V.leg,
    lamp: now % 1700 < 1350 ? 1 : 0.3,
    stain: {
      color: rgb(V.stain.color),
      low: V.stain.low,
      lowH: V.stain.lowH,
      top: V.stain.top,
      topH: V.stain.topH,
      step: V.stain.step,
      topZ: LG - 0.16,
    },
  };
}

// いま描く立体の一覧:上の面、足、茂み、カメラ(ドローン)。own は、1つの空間の映像に映る物
export function sceneOf(now) {
  const Z = [0, 0, -LG],
    offs = S.ents.map(e => [e.pos[0] - e.ref[0], e.pos[1] - e.ref[1], -LG]);
  const roadParts = k =>
    S.roads.map(r => (r.z <= -3.99 ? { mesh: null } : { mesh: r.m[k], off: r.z ? [0, 0, -LG + r.z] : Z, texO: Z, edge: r.edge }));
  const entParts = k =>
    S.ents.map((e, i) => {
      if (gone(e)) return { mesh: null }; // グラフィックマッチで、上書きされて消えた空間
      const f = S.fx && e === S.fx.e; // 繋げる演出の途中の空間は、消えていたり、足だけ沈んでいたりする
      if (f && (S.fx.hide || (k !== 'top' && S.fx.legZ <= -3.99))) return { mesh: null };
      return { mesh: e.m[k], off: f && k !== 'top' ? [offs[i][0], offs[i][1], offs[i][2] + S.fx.legZ] : offs[i], texO: offs[i] };
    });
  const stairs = S.ents
    .filter(e => e.stair)
    .map(({ stair: t }) => ({ mesh: t.mesh, off: [t.at[0], t.at[1], -LG], rot: t.rot, edge: stairEdge(t) }));
  const frames = S.ents.flatMap((e, i) => (e.frame && !gone(e) && !(S.fx && e === S.fx.e && S.fx.hide) ? [{ mesh: e.frame, off: offs[i] }] : []));
  const own = e => {
    const off = offs[S.ents.indexOf(e)];
    return ['top', 'legs', 'bush'].flatMap(k => [e.vm, e.via].map(m => ({ mesh: m[k], off, texO: off }))).concat(
      e.stair ? [{ mesh: e.stair.mesh, off: [e.stair.at[0], e.stair.at[1], -LG], rot: e.stair.rot, edge: stairEdge(e.stair) }] : [],
      e.frame ? [{ mesh: e.frame, off }] : [],
    );
  }; // 空間 e の映像に映る物
  const cams = S.ents.flatMap((e, i) => {
    if (gone(e)) return []; // 上書きされた空間のカメラは、上書きした空間のカメラと同じ場所の、同じ1台になる
    if (S.fx && FX.kind === 'a' && e === S.fx.e && S.fx.stage === G.fly) return []; // 案 a では、飛んでいる間は消える
    const up = e.flyT && now > e.flyT ? ((now - e.flyT) / 1000) ** 2 * 10 : 0; // クリアでは、上へ飛んでいく
    if (up > 16) return [];
    const bob = Math.sin(now / 650 + i * 2.1) * 0.035 + up,
      sp = (now / 1000) * (up ? 30 : 14) + i,
      o = offs[i],
      hub = e.cam.info.hub;
    return [
      { mesh: e.cam.body, off: [o[0], o[1], o[2] + bob] },
      { mesh: e.cam.prop, off: [hub[0] + o[0], hub[1] + o[1], hub[2] + o[2] + bob], rot: [Math.cos(sp), Math.sin(sp)] },
    ];
  });
  const blocks = k => (S.M.blocks ? [{ mesh: S.M.blocks[k], off: Z, texO: Z }] : []);
  return {
    top: [...entParts('top'), ...roadParts('top'), ...blocks('top'), ...stairs, ...frames],
    frames,
    legs: [...entParts('legs'), ...roadParts('legs'), ...blocks('legs')],
    bush: [...entParts('bush'), ...roadParts('bush'), ...blocks('bush')],
    cams,
    own,
  };
}

// 風景:変わったときだけ、下の層に描き直す
export function drawGarden(now, scr, look, scene) {
  const { dpr, W, H, vp, vpt } = scr,
    PT = PAT[S.pat];
  const baseKey = [W, H, dpr, S.pat, S.stN, S.phase === 'clear' || S.phase === 'done', ...S.ents.map(e => e.pos.join() + (gone(e) ? '-' : '') + e.form)].join('|');
  const moving = S.fx && S.fx.stage >= G.absorb && S.fx.stage < G.back ? now + '|' + S.fx.hide : '';
  const key = baseKey + '|' + moving + '|' + (S.light ? Math.floor(now / (S.rbCost > 50 ? 2000 : 250)) : now); // 茂みの刻み。風景の描き直しが重い端末では、2秒に1回へ落とす
  if (key === S.sceneKey) return;
  S.sceneKey = key;
  const r0 = performance.now();
  if (baseKey !== S.shKey) {
    S.R.shadow([...scene.top, ...scene.legs, ...scene.cams]);
    S.shKey = baseKey;
  }
  S.R.draw([...scene.top, ...scene.legs, ...scene.bush, { mesh: S.M.grid, off: [0, 0, 0], blend: true, alpha: V.grid.alpha }], {
    vp,
    viewport: vpt,
    look,
  });
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = toneCss(V.bg);
  g.fillRect(0, 0, W, H);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(glc, 0, 0);
  const hx = [
    [-S.N, -S.N],
    [0, -S.N],
    [S.N, 0],
    [S.N, S.N],
    [0, S.N],
    [-S.N, 0],
  ].map(([a, b]) => P2(a, b, 0));
  const hexPath = () => {
    hx.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.closePath();
  };
  toBox(g, dpr);
  g.beginPath();
  g.rect(-S.geo.tx, -S.geo.ty, W, H);
  hexPath();
  g.fillStyle = `rgba(255,255,255,${PT.veil})`;
  g.fill('evenodd'); // 箱庭(六角形)の外は、白っぽくする
  if (PT.line) {
    g.beginPath();
    hexPath();
    g.strokeStyle = '#2b2a27';
    g.lineWidth = 1.2;
    g.stroke();
  }
  grain(bx, g);
  if (baseKey === S.lastBase) S.rbCost = performance.now() - r0;
  S.lastBase = baseKey;
}
