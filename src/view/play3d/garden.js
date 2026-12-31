// 箱庭:盤面の道、待つ空間、繋いで置いた空間を並べて描く。全体の画面と、回す画面の2つ
import { camCells, hasTower, idleExtent, isBend, isStair, pierStub, stubs, targets } from '../../rules/find.js';
import { HOME, LEGS, PALE, PIER, REACH, SMALL, V, VEIL, toneCss } from './config.js';
import { droneItems, heroes, walkers, windows } from './people.js';
import { lookOf, SHAPES } from './parts.js';
import { ANG, behind, bendPose, endEdge, fadeEdge, lookAt, roadLinks, tipped, toWorld, viewOf, wallTip } from './space.js';
import { S, Z, cur, box, g, glc, blit, clamp, copy, grain, idle, lerp, poseOf, spaceOf, wholeView, smallView } from './state.js';


// ---- 部品を並べる ----
// 盤面の道の床と窓。float なら、足が無く浮いている。opened なら、窓が門に替わって、先が開いている。bare なら、下の岩も無い(支柱の上)
export const roadItems = (r, z, float, opened, bare) => [
  ...roadLinks(r, opened).flatMap((l, i) => S.P.pose(S.P.cell(l, r.cells[i], float, bare), [0, 0], { at: [...r.cells[i], z], ang: 0, tip: wallTip(r) })),
  ...(r.window && !opened && !r.cells.some(c => c.join() === r.window.cell.join()) ? S.P.pose(S.P.foot(r.window.edge), [0, 0], { at: [...r.window.cell, z], ang: 0 }) : []),
  ...(r.window && !opened ? S.P.pose(S.P.frame('window', r.window.edge), [0, 0], { at: [...r.window.cell, z], ang: 0 }) : []),
];
// 道の両側の、崩れた壁(0066)。繋がると落ちて、広場に置き換わる
export const ruinedWalls = (r, dz = 0) => (r.ruin ? S.P.pose([...S.P.ruin(true), ...S.P.ruin(false)], [0, 0], { at: [...r.ruin, r.z + dz], ang: 0 }) : []);
// 盤面に最初からある物:スタート、途中の道、ゴール
export function boardItems() {
  const { P, stage } = S,
    { start, goal } = stage,
    opened = [...S.placed, ...(S.moving && !S.moving.r.mirror ? [S.moving] : [])].some(m => m.r.by === 'match');
  const joins = [...S.placed, ...(S.moving ? [S.moving] : [])].map(m => m.r.join).filter(j => j?.pier),
    waiting = (stage.piers || []).filter(p => !joins.some(j => j.id === p.id));
  return [
    ...waiting.flatMap(p => P.pose(P.pier(), [0, 0], { at: [...p.at, 0], ang: 0 })),
    ...S.placed.flatMap(m => (m.r.join.pier ? pierItems(m.r) : [])),
    ...targets(stage).flatMap(t => (t.z ? P.pose(P.column(t.z), [0, 0], { at: [...t.cells.at(-1), 0], ang: 0 }) : [])), // 高い受け皿も、足で支える
    ...roadItems(start, start.z, false, opened),
    ...targets(stage).flatMap(t => roadItems(t, t.z, t.z > 0, opened)), // 高い道は浮かせる。下を、低い道が通れる
    ...P.end(false, start.in, start.end, start.z, endEdge(start.end, false)),
    ...P.end(true, goal.out || goal.in, goal.end, goal.z, endEdge(goal.end, true)).map(it => ({ ...it, tip: wallTip(goal) })),
  ];
}
// 橋を支えた支柱と、その上の1マスの道。平らに来た橋(up でない)には、来た側へも曲がった支えが付く。lift は、伸びた割合
const sunk = (j, lift) => -(j.z - 0.16 + PIER.low) * (1 - lift);
function pierItems({ join: j, up }, lift = 1) {
  const { P } = S,
    at = [...j.cells[0], sunk(j, lift)],
    q = { at, ang: ANG[j.in] };
  return [...P.pose(P.prop(j.z, Math.round(lift * 4)), [0, 0], q), ...(up ? [] : P.pose(P.arm(1), [0, 0, j.z], q)), ...roadItems(j, j.z + at[2], true, false, true)];
}
// 伸びている途中の支柱。橋が届くまでは、崩れた上のまま。S.lift は、伸びた割合
function risingPier() {
  const r = S.moving?.r,
    j = r?.join;
  if (!j?.pier) return [];
  if (!S.lift) return S.P.pose(S.P.pier(), [0, 0], { at: [...j.cells[0], 0], ang: 0 });
  const { dir, at } = pierStub(j);
  return [...pierItems(r, S.lift), ...S.P.pose(S.P.broken(false), [0, 0], { at: [at[0], at[1], at[2] + sunk(j, S.lift)], ang: ANG[dir] })];
}
// 主人公の道の先と、受け皿の手前の、崩れた端。繋がると落ちて、本物の道に置き換わる
function brokenEnds() {
  const done = new Set(S.placed.flatMap((m, i) => [...(m.r.by === 'gaze' ? [] : [(i ? S.placed[i - 1].r.join.id : 'start') + 'out']), m.r.join.id + 'in'])); // 視線では、元の道の先はそのまま残る
  return [...stubs(S.stage), ...S.placed.map(m => m.r.join).filter(j => j.pier).map(pierStub)].flatMap(({ of, side, dir, at, ...on }) => {
    const down = S.shed[of + side];
    return done.has(of + side) || down === null ? [] : S.P.pose(S.P.broken(side === 'in'), [0, 0], { at: [at[0], at[1], at[2] + (down || 0)], ang: ANG[dir], tip: wallTip(on) });
  });
}
// 盤面を作り直す(空間を置いた後、崩れた後、巻き戻した後)
export function refresh() {
  S.board = boardItems();
}
// 撮る所(道と階段1マスずつ、塔)
export const coreItems = (s, q) => SHAPES[s.set](S.P, s).flatMap(([items, l]) => S.P.pose(items, l, q));
// そこから先へ延びる道と階段。back・up は長さ(マス)。すぐ隣の1マスで pale の薄さまで変わり、薄いまま続いて、最後の1マスで消える
export function extItems(s, q, { back, up, pale = 0 }) {
  const list = [],
    put = (items, l, side, i, n) => {
      const from = side + side * (i - 1), // このマスの、空間に近い側の辺
        edge = !pale && i < n - 0.5 ? undefined : i <= 1 ? fadeEdge([side, 0.5], side, 1 / Math.max(0.01, pale), 0, q) : i > n - 1 ? fadeEdge([from, 0.5], side, 1, pale, q) : fadeEdge([side, 0.5], side, 300, pale, q);
      list.push(...S.P.pose(items, l, q, { edge }));
    };
  for (let i = 1; i < back + 0.99; i++) put(s.set === 'plaza' && i === 1 ? S.P.beside(i, -1) : S.P.road(i), [i, 0], 1, i, back);
  if (isBend(s)) {
    const b = bendPose(s, q), // 角のマスが原点。その先 i マス目は -i
      n = up - 1;
    for (let i = 1; i < up; i++) {
      const edge = !pale && i < n - 0.5 ? undefined : i <= 1 ? fadeEdge([0, 0.5], -1, 1 / Math.max(0.01, pale), 0, b) : i > n - 1 ? fadeEdge([1 - i, 0.5], -1, 1, pale, b) : fadeEdge([0, 0.5], -1, 300, pale, b);
      list.push(...S.P.pose(S.P.road(i), [-i, 0], b, { edge }));
    }
    return list;
  }
  for (let i = 1; i < up; i++) put(isStair(s) ? S.P.stair() : S.P.road(i + 1), [-1 - i, 0, isStair(s) ? i : 0], -1, i, up - 1);
  return list;
}
const extOf = s => ({ ...S.ext[s.id], pale: PALE });
// 待っている空間の、道と階段の長さを測り直す
export function measure() {
  const keys = new Set(S.placed.flatMap(p => p.r.keys));
  const R = S.stage.reach || REACH; // 場所が多い面では、延びる道を短くできる
  for (const s of idle()) {
    const e = idleExtent(S.stage, s, S.st.used, keys, REACH.up + 1);
    S.ext[s.id] = { back: Math.min(e.back, R.back), up: Math.min(e.up, isStair(s) ? R.stair : R.up + 1) };
  }
}
// 動かしている・繋いで置いた空間。parts は [{ items 部品, l 空間の中のマス, dz 上下のずれ(null なら描かない)、q 曲がった先に置くときの、置き方の計算}]
const placedItems = m =>
  m.parts.flatMap(o => (o.dz == null ? [] : S.P.pose(o.items, [o.l[0], o.l[1], (o.l[2] || 0) + o.dz], o.q ? o.q(m) : m).map(it => (o.tag === 'cover' ? { ...it, cover: true } : it))));
// 主人公が、置いた障害物の裏にいるか。いる間は、そのまわりだけ障害物を透かす(hole)
export function stepHole(dt) {
  const [h] = heroes(),
    hid = h && S.placed.some(m => hasTower(m.space) && behind(h.p, camCells(m.space, m.r.entry, m.r.dir).tower));
  S.hole += ((hid ? 1 : 0) - S.hole) * (1 - Math.exp(-dt * 7));
}

// 足の長さを付ける
const legs = (list, leg) => list.map(it => ({ ...it, leg }));
// 崩れていくカメラ空間:撮る所はマスごとに落ち、かけらが散る。延びていた道は、薄れて消える
function ruinItems({ s, k, parts }) {
  const q = poseOf(s);
  return [
    ...parts.flatMap(o => (o.dz == null ? [] : S.P.pose(o.items, [o.l[0], o.l[1], (o.l[2] || 0) + o.dz], q))),
    ...(k < 0.4 ? extItems(s, q, { ...extOf(s), pale: PALE + (0.99 - PALE) * (k / 0.4) }) : []),
  ];
}
// 崩れて散るかけら
const chunkItems = ({ s, chunks }) => {
  const q = poseOf(s);
  return chunks.flatMap(c => (c.dz == null ? [] : S.P.pose(S.P.chunk(c.kind), [0, 0], { at: toWorld([c.p[0], c.p[1], c.p[2] + c.dz], q).map((v, i) => v - (i < 2 ? 0.5 : 0)), ang: c.ang })));
};

function wholeItems(except) {
  const walls = S.shed.walls === null || S.placed.some(m => m.r.wall != null) ? [] : ruinedWalls(S.stage.start, S.shed.walls),
    solid = legs([...S.board, ...brokenEnds(), ...walls], LEGS.hero),
    people = [];
  for (const p of S.placed) solid.push(...legs(placedItems(p), LEGS.hero));
  for (const s of idle()) {
    if (s.id === except || s.id === S.hidden) continue;
    const q = poseOf(s);
    if (S.rise && S.rise.id === s.id) q.at[2] = S.rise.z;
    solid.push(...legs([...coreItems(s, q), ...extItems(s, q, extOf(s))], LEGS.cam));
    people.push(...walkers(s, q, extOf(s)));
  }
  if (S.ruin) solid.push(...legs(ruinItems(S.ruin), LEGS.cam), ...legs(chunkItems(S.ruin), LEGS.hero));
  if (S.moving) solid.push(...legs([...placedItems(S.moving), ...risingPier()], LEGS.hero));
  const near = windows();
  [...heroes(), S.extra, ...S.stay.filter(x => x.leg <= S.leg).map(x => x.h)].forEach((h, i) => {
    if (h && !h.gone) people.push({ ...S.P.person(h.who || 'hero', { ...h, look: lookAt(h.p, h.dir, near) }, h.walking ? h.dist : null, h.edge, 'p' + i), hero: !i });
  });
  if (!S.gone) people.push(...droneItems(S.now, 'black'));
  if (!S.end && !except) people.push(...droneItems(S.dr, 'red'));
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
export function shoot(list, people, view, { hex = 6, key, time = 0, more } = {}) {
  const v = viewOf(view, Z.W, Z.H);
  shadow(list, key);
  S.R.draw([...list, ...people], { vp: v.vp, viewport: [0, 0, box.width, box.height], look: { ...lookOf(false, hex, time), ...more }, clear: [0, 0, 0, 0] });
  return v;
}

// 動かない物は1枚の絵にしておき、人物とドローンのまわりだけを毎コマ描き直す。茂みは、毎秒4回だけ揺れる(重い端末では、2秒に1回)
//   base 動かない物が変わったかを見分ける文字、bg 地の絵、opt 描き方(hex, more)
let still = null,
  stillKey = '',
  stillCost = 0;
function drawStill(base, solid, people, bg, opt) {
  const beat = stillCost > 50 ? 2 : 0.25,
    time = Math.floor(S.time / beat) * beat,
    key = [base, Z.W, Z.H, Z.dpr, time].join();
  if (key !== stillKey || !still || still.width !== box.width || still.height !== box.height) {
    const t0 = performance.now();
    cur.view = shoot(solid, [], S.view, { ...opt, key: base, time });
    if (!still || still.width !== box.width || still.height !== box.height) still = copy();
    const c = still.getContext('2d');
    c.drawImage(bg, 0, 0);
    blit(c);
    grain(c, 0, 0, box.width, box.height);
    stillKey = key;
    stillCost = performance.now() - t0;
  } else cur.view = viewOf(S.view, Z.W, Z.H);
  shadow(solid, base);
  g.drawImage(still, 0, 0);
  const look = { ...lookOf(false, opt.hex || 6, time), ...opt.more };
  // 3D で全員分を描き終えてから、まとめて 2D の画面へ写す(1人ごとに写すと、そのたびに 3D の描き終わりを待って重い)
  const copies = people.filter(m => !m.part).map(m => patch(m, solid, people, look, bg));
  for (const c of copies) c?.(g); // 羽根は、本体と一緒に描かれる
  hole(solid, people, look, bg);
}
// 全体の画面
export function drawWhole() {
  const w = wholeItems(),
    more = { veil: VEIL };
  if (!S.moving && !S.rise && !S.ruin) return drawStill([S.name, S.st.used, S.placed.length, S.hidden, Object.keys(S.shed)].join(), w.solid, w.people, ground(VEIL), { more });
  cur.view = shoot(w.solid, w.people, S.view, { time: S.time, more });
  g.drawImage(ground(VEIL), 0, 0);
  blit(g);
  grain(g, 0, 0, box.width, box.height);
  hole(w.solid, w.people, { ...lookOf(false, 6, S.time), ...more }, ground(VEIL));
}
// 回して置いた部品の、原点のマスの真ん中が来る場所
const centerOf = it => [it.off[0] + 0.5 * it.rot[0] - 0.5 * it.rot[1], it.off[1] + 0.5 * it.rot[1] + 0.5 * it.rot[0], it.off[2]];
// 人物 m のまわりの四角だけを、3D で描き直す。返すのは、それを画布の中身 c へ写し、写した四角を返す関数
function patch(m, solid, people, look, bg) {
  const sc = S.view.sc,
    { dpr } = Z,
    [cx, cy] = cur.view.pr(tipped(m.tip, [m.off[0], m.off[1], m.off[2] + 0.35])),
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
  const near = solid.filter(it => !it.rot || !it.off || it.edge || it.tip || Math.abs(cur.view.pr(centerOf(it))[0] - cx) < sc * 2.2);
  S.R.draw([...near, ...people], { vp, viewport: [x0, box.height - y0 - rh, rw, rh], look, clear: [0, 0, 0, 0] });
  return c => {
    c.drawImage(bg, x0, y0, rw, rh, x0, y0, rw, rh);
    c.drawImage(glc, x0, glc.height - box.height + y0, rw, rh, x0, y0, rw, rh);
    grain(c, x0, y0, rw, rh);
    return [x0, y0, rw, rh];
  };
}
// 障害物の裏にいる主人公のまわりを、丸くぼかして、障害物の無い絵に替える
let holeCv = null;
function hole(solid, people, look, bg) {
  const m = people.find(it => it.hero);
  if (S.hole < 0.03 || !m) return;
  if (!holeCv || holeCv.width !== box.width || holeCv.height !== box.height) holeCv = copy();
  const c = holeCv.getContext('2d'),
    at = patch(m, solid.filter(it => !it.cover), people, look, bg)?.(c);
  if (!at) return;
  const [x, y, w, h] = at,
    gr = c.createRadialGradient(x + w / 2, y + h / 2, w * 0.25, x + w / 2, y + h / 2, w * 0.5);
  gr.addColorStop(0, 'rgba(0,0,0,.8)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = gr;
  c.fillRect(x, y, w, h);
  c.globalCompositeOperation = 'source-over';
  g.globalAlpha = S.hole;
  g.drawImage(holeCv, x, y, w, h, x, y, w, h);
  g.globalAlpha = 1;
}

let lastAz = NaN;
// 回す画面。lit は、撮る範囲の行列を返す関数(marks.js の framing)
export function drawTurn(lit) {
  const s = spaceOf(S.open),
    q = { at: [0, 0, 0], ang: ANG[s.dir] },
    dr = { ...S.dr, p: [S.dr.p[0] - s.at[0], S.dr.p[1] - s.at[1], S.dr.p[2]] };
  const leg = LEGS.cam.map((v, i) => lerp(v, LEGS.near[i], S.zoom)),
    cam = lit(s, q, dr), // 撮る範囲の中だけ、色を残す
    solid = legs([...coreItems(s, q), ...extItems(s, q, S.near)], leg),
    people = [...walkers(s, q, S.near), ...droneItems(dr, 'red')],
    bg = ground(VEIL * (1 - S.zoom)),
    opt = { hex: SMALL.hex, more: { veil: VEIL * (1 - S.zoom), hexO: s.at, cam, camK: clamp((S.zoom - 0.6) / 0.4) } },
    turned = S.view.az,
    rest = S.mode === 'turn' && Math.abs(turned - lastAz) < 1e-3;
  lastAz = rest ? lastAz : turned;
  if (rest) S.view.az = lastAz; // 画角へ吸い付ききるまでの、目に見えない動きでは、絵を作り直さない
  if (rest) return drawStill(`turn${S.name}${s.id}${lastAz}${S.stop}`, solid, people, bg, opt);
  g.drawImage(bg, 0, 0);
  // 移り変わりの間は、全体の絵の上に、ほかの物の白い絵、開いている空間だけの絵を、順に重ねる。始めと終わりは、全体の絵とぴったり同じになる
  if (S.ghost) {
    const w = wholeItems();
    shoot(w.solid, w.people, S.whole, { time: S.time, more: { veil: VEIL } });
    g.globalAlpha = S.ghost.a;
    blit(g);
    g.globalAlpha = S.ghost.a * S.ghost.w;
    g.drawImage(S.ghost.white, 0, 0);
    g.globalAlpha = 1;
  }
  cur.view = shoot(solid, people, S.view, { ...opt, time: S.time, key: S.mode === 'turn' && `turn${S.name}${s.id}` });
  if (S.ghost) g.globalAlpha = S.ghost.w;
  blit(g);
  g.globalAlpha = 1;
  grain(g, 0, 0, box.width, box.height);
}
// 空間 id のほかの物を、真っ白にした絵
export function makeGhost(id) {
  S.whole = wholeView();
  shoot(wholeItems(id).solid, [], S.whole, { more: { veil: VEIL } });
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
  S.view = { az: lerp(0, ((d - HOME) * Math.PI) / 180, k), c: c.map((v, i) => lerp(v, b.c[i], k)), sc: lerp(a.sc, b.sc, k), cy: lerp(a.cy, b.cy, k) };
  S.zoom = k;
  S.near = { back: lerp(e.back, SMALL.back, k), up: lerp(e.up, SMALL.up, k), pale: PALE };
}
