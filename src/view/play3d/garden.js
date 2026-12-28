// 箱庭:盤面の道、待つ空間、繋いで置いた空間を並べて描く。全体の画面と、回す画面の2つ
import { idleExtent, isStair, stubs, targets } from '../../rules/find.js';
import { HOME, SMALL, STUB, T, V, VEIL, toneCss } from './config.js';
import { droneItems, heroes, walkers, windows } from './people.js';
import { lookOf, SHAPES } from './parts.js';
import { ANG, cellDirs, endEdge, fadeEdge, lookAt, roadLinks, viewOf } from './space.js';
import { S, Z, cur, box, g, glc, blit, copy, grain, idle, lerp, poseOf, spaceOf, wholeView, smallView } from './state.js';


// ---- 部品を並べる ----
// 盤面の道の床と窓。float なら、足が無く浮いている。opened なら、窓が門に替わって、先が開いている
export const roadItems = (r, z, float, opened) => [
  ...roadLinks(r, opened).flatMap((l, i) => S.P.pose(S.P.cell(l, r.cells[i], float), [0, 0], { at: [...r.cells[i], z], ang: 0 })),
  ...(r.window && !opened ? S.P.pose(S.P.frame('window', r.window.edge), [0, 0], { at: [...r.window.cell, z], ang: 0 }) : []),
];
// 盤面に最初からある物:スタート、途中の道、ゴール。道の端は、1マスだけ延びて消える。繋がった端では、本物の道に置き換わる
export function boardItems() {
  const { P, stage } = S,
    { start, goal } = stage,
    joined = [...S.placed, ...(S.moving && !S.moving.r.mirror ? [S.moving] : [])],
    from = [...S.placed.map((m, i) => ({ r: m.r, place: i ? S.placed[i - 1].r.join.id : 'start' })), ...(S.moving ? [{ r: S.moving.r, place: S.st.place }] : [])],
    done = new Set([...from.filter(m => m.r.by !== 'gaze').map(m => m.place + 'out'), ...joined.map(m => m.r.join?.id + 'in')]), // 視線では、元の道の先はそのまま残る
    items = [...roadItems(start, start.z, false, joined.some(m => m.r.by === 'match')), ...targets(stage).flatMap(t => roadItems(t, t.z, t.z > 0))]; // 高い道は浮かせる。下を、低い道が通れる
  for (const { of, side, dir, at } of stubs(stage)) {
    if (done.has(of + side)) continue;
    const q = { at, ang: ANG[dir] },
      edge = side === 'out' ? fadeEdge([1, 0.5], -1, STUB, 0, q) : fadeEdge([0, 0.5], 1, STUB, 0, q),
      road = at[2] > 0 ? P.cell(['px', 'nx'], at, true) : P.road(1);
    items.push(...P.pose(road, [0, 0], q, { edge }));
  }
  items.push(...P.end(false, start.in, start.end, start.z, endEdge(start.end, false)), ...P.end(true, goal.out || goal.in, goal.end, goal.z, endEdge(goal.end, true)));
  return items;
}
// 盤面を作り直す(空間を置いた後、崩れた後、巻き戻した後)
export function refresh() {
  S.board = boardItems();
}
// 撮る所(道と階段1マスずつ、塔)
export const coreItems = (s, q) => SHAPES[s.set](S.P, s).flatMap(([items, l]) => S.P.pose(items, l, q));
// そこから先へ延びる道と階段。back・up は長さ(小数でよい)。pale の薄さから始まり、端へ向かって消える
export function extItems(s, q, { back, up, grey = 0, pale = 0 }) {
  const { P } = S,
    list = [],
    eb = fadeEdge([1, 0.5], 1, back, pale, q),
    eu = fadeEdge([-1, 0.5], -1, up - 1, pale, q);
  for (let i = 1; i < back + 0.99; i++) list.push(...P.pose(P.road(i), [i, 0], q, { edge: eb, grey }));
  if (up > 1.02) for (let i = 1; i < up; i++) list.push(...P.pose(isStair(s) ? P.stair() : P.road(i + 1), [-1 - i, 0, isStair(s) ? i : 0], q, { edge: eu, grey }));
  return list;
}
const extOf = s => ({ ...S.ext[s.id], grey: 0.5, pale: T.pale });
// 待っている空間の、道と階段の長さを測り直す
export function measure() {
  const keys = new Set(S.placed.flatMap(p => p.r.keys));
  for (const s of idle()) {
    const e = idleExtent(S.stage, s, S.st.used, keys);
    S.ext[s.id] = { back: Math.min(e.back, T.reach), up: Math.min(e.up, T.reach) }; // まだ先へ続くが、薄れて見えなくなる
  }
}
// 動かしている・繋いで置いた空間。parts は [{ items 部品, l 空間の中のマス, dz 上下のずれ(null なら描かない)}]
const placedItems = m => m.parts.flatMap(o => (o.dz == null ? [] : S.P.pose(o.items, [o.l[0], o.l[1], (o.l[2] || 0) + o.dz], m)));

function wholeItems(except) {
  const solid = [...S.board],
    people = [];
  for (const p of S.placed) solid.push(...placedItems(p));
  for (const s of idle()) {
    if (s.id === except || s.id === S.hidden) continue;
    const q = poseOf(s);
    if (S.rise && S.rise.id === s.id) q.at[2] = S.rise.z;
    solid.push(...coreItems(s, q), ...extItems(s, q, extOf(s)));
    people.push(...walkers(s, q, extOf(s)));
  }
  if (S.moving) solid.push(...placedItems(S.moving));
  const near = windows();
  [...heroes(), S.extra, ...S.stay.filter(x => x.leg <= S.leg).map(x => x.h)].forEach((h, i) => {
    if (h && !h.gone) people.push(S.P.person(h.who || 'hero', { ...h, look: lookAt(h.p, h.dir, near) }, h.walking ? h.dist : null, h.edge, 'p' + i));
  });
  if (!S.gone) people.push(...droneItems(S.now));
  if (!S.end && !except) people.push(...droneItems(S.dr));
  return { solid, people };
}

// ---- 描く ----
// 地の色と、箱庭(六角形)の外の白。a は白の強さ
let groundKey = '',
  groundCv = null;
function ground(a) {
  const key = [box.width, box.height, a > 0.02 ? a.toFixed(2) : 0, JSON.stringify(a > 0.02 ? wholeView() : 0)].join();
  if (key === groundKey) return groundCv;
  groundKey = key;
  groundCv = groundCv && groundCv.width === box.width && groundCv.height === box.height ? groundCv : copy();
  const c = groundCv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = toneCss(V.bg);
  c.fillRect(0, 0, box.width, box.height);
  if (a <= 0.02) return groundCv;
  const N = 5,
    { pr } = viewOf(wholeView(), Z.W, Z.H);
  c.setTransform(Z.dpr, 0, 0, Z.dpr, 0, 0);
  c.beginPath();
  c.rect(0, 0, Z.W, Z.H);
  [[-N, -N], [0, -N], [N, 0], [N, N], [0, N], [-N, 0]].forEach(([x, y], i) => (i ? c.lineTo(...pr([x, y, 0])) : c.moveTo(...pr([x, y, 0]))));
  c.closePath();
  c.fillStyle = `rgba(255,255,255,${a})`;
  c.fill('evenodd');
  return groundCv;
}

// 影の地図は、部品が変わったときだけ作り直す(key が前と同じなら、そのまま使う)
let shadowKey = null;
function shadow(list, key) {
  if (key && key === shadowKey) return;
  shadowKey = key || null;
  S.R.shadow(list);
}
export function shoot(list, people, view, { hex = 6, key, time = 0 } = {}) {
  const v = viewOf(view, Z.W, Z.H);
  shadow(list, key);
  S.R.draw([...list, ...people], { vp: v.vp, viewport: [0, 0, box.width, box.height], look: lookOf(false, hex, time), clear: [0, 0, 0, 0] });
  return v;
}

// 全体の画面。動かない物は1枚の絵にしておき、人物とドローンのまわりだけを毎コマ描き直す。茂みは、毎秒4回だけ揺れる(重い端末では、2秒に1回)
let still = null,
  stillKey = '',
  stillCost = 0;
export function drawWhole() {
  const w = wholeItems();
  if (S.moving || S.rise) {
    cur.view = shoot(w.solid, w.people, S.view, { time: S.time });
    g.drawImage(ground(VEIL), 0, 0);
    blit(g);
    return grain(g, 0, 0, box.width, box.height);
  }
  const base = [S.name, Z.W, Z.H, Z.dpr, S.st.used, S.placed.length, S.hidden].join(),
    beat = stillCost > 50 ? 2 : 0.25,
    time = Math.floor(S.time / beat) * beat,
    key = base + time;
  if (key !== stillKey || !still || still.width !== box.width || still.height !== box.height) {
    const t0 = performance.now();
    cur.view = shoot(w.solid, [], S.view, { key: base, time });
    if (!still || still.width !== box.width || still.height !== box.height) still = copy();
    const c = still.getContext('2d');
    c.drawImage(ground(VEIL), 0, 0);
    blit(c);
    grain(c, 0, 0, box.width, box.height);
    stillKey = key;
    stillCost = performance.now() - t0;
  } else cur.view = viewOf(S.view, Z.W, Z.H);
  shadow(w.solid, base);
  g.drawImage(still, 0, 0);
  const look = lookOf(false, 6, time);
  for (const m of w.people) if (!m.part) patch(m, w, look); // 羽根は、本体と一緒に描かれる
}
// 回して置いた部品の、原点のマスの真ん中が来る場所
const centerOf = it => [it.off[0] + 0.5 * it.rot[0] - 0.5 * it.rot[1], it.off[1] + 0.5 * it.rot[1] + 0.5 * it.rot[0], it.off[2]];
// 人物 m のまわりの四角だけを、描き直す
function patch(m, w, look) {
  const sc = S.view.sc,
    { dpr } = Z,
    [cx, cy] = cur.view.pr([m.off[0], m.off[1], m.off[2] + 0.35]),
    px = v => Math.round(v * dpr) & ~1,
    x0 = Math.max(0, px(cx - sc * 0.6)),
    y0 = Math.max(0, px(cy - sc * 0.75)),
    rw = Math.min(box.width, px(cx + sc * 0.6)) - x0,
    rh = Math.min(box.height, px(cy + sc * 0.75)) - y0;
  if (rw < 4 || rh < 4) return;
  const vp = new Float32Array(cur.view.vp),
    sx = box.width / rw,
    sy = box.height / rh,
    tx = (box.width - 2 * x0 - rw) / rw,
    ty = -(box.height - 2 * y0 - rh) / rh;
  for (let i = 0; i < 16; i += 4) {
    vp[i] = vp[i] * sx + vp[i + 3] * tx;
    vp[i + 1] = vp[i + 1] * sy + vp[i + 3] * ty;
  }
  const near = w.solid.filter(it => !it.rot || !it.off || it.edge || Math.abs(cur.view.pr(centerOf(it))[0] - cx) < sc * 2.2);
  S.R.draw([...near, ...w.people], { vp, viewport: [x0, box.height - y0 - rh, rw, rh], look, clear: [0, 0, 0, 0] });
  g.drawImage(ground(VEIL), x0, y0, rw, rh, x0, y0, rw, rh);
  g.drawImage(glc, x0, glc.height - box.height + y0, rw, rh, x0, y0, rw, rh);
  grain(g, x0, y0, rw, rh);
}

// 回す画面。extra は、撮る範囲の枠など、一緒に描く物を返す関数
export function drawTurn(extra) {
  const s = spaceOf(S.open),
    q = { at: [0, 0, 0], ang: ANG[s.dir] },
    dr = { ...S.dr, p: [S.dr.p[0] - s.at[0], S.dr.p[1] - s.at[1], S.dr.p[2]] };
  g.drawImage(ground(VEIL * (1 - S.zoom)), 0, 0);
  // 移り変わりの間は、全体の絵の上に、ほかの物の白い絵、開いている空間だけの絵を、順に重ねる。始めと終わりは、全体の絵とぴったり同じになる
  if (S.ghost) {
    const w = wholeItems();
    shoot(w.solid, w.people, S.whole, { time: S.time });
    g.globalAlpha = S.ghost.a;
    blit(g);
    g.globalAlpha = S.ghost.a * S.ghost.w;
    g.drawImage(S.ghost.white, 0, 0);
    g.globalAlpha = 1;
  }
  cur.view = shoot([...coreItems(s, q), ...extItems(s, q, S.near)], [...walkers(s, q, S.near), ...droneItems(dr), ...extra(s, q, dr)], S.view, { hex: SMALL.hex, time: S.time, key: S.mode === 'turn' && `turn${S.name}${s.id}` });
  if (S.ghost) g.globalAlpha = S.ghost.w;
  blit(g);
  g.globalAlpha = 1;
  grain(g, 0, 0, box.width, box.height);
}
// 空間 id のほかの物を、真っ白にした絵
export function makeGhost(id) {
  S.whole = wholeView();
  shoot(wholeItems(id).solid, [], S.whole);
  const white = copy(),
    c = white.getContext('2d');
  blit(c);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#fff';
  c.fillRect(0, 0, white.width, white.height);
  return white;
}
// 近づき具合 k(0 全体の画面 〜 1 回す画面)と、向き d での、箱庭のカメラ
export function zoomTo(s, k, d) {
  const a = wholeView(),
    b = smallView(0),
    c = [a.c[0] - s.at[0], a.c[1] - s.at[1], a.c[2]],
    e = S.ext[s.id];
  S.view = { az: lerp(0, ((d - HOME) * Math.PI) / 180, k), c: c.map((v, i) => lerp(v, b.c[i], k)), sc: lerp(a.sc, b.sc, k), cy: a.cy };
  S.zoom = k;
  S.near = { back: lerp(e.back, SMALL.back, k), up: lerp(e.up, SMALL.up, k), grey: 0.5 * (1 - k), pale: T.pale * (1 - k * 0.5) };
}
