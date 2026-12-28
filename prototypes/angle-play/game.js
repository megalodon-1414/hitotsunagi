// 画角を探す試作の流れ:全体の画面 → 空間を押す → ほかが白く消えて近づく → 回して画角を探す → 繋ぐ → 届く/崩れて戻る
import { createRenderer } from '../../src/bridge/gl.js';
import { rawTex } from '../../src/bridge/texture.js';
import { snow } from '../../src/view/snow.js';
import { V, S2, toneCss } from '../../src/view/play3d/config.js';
import { STAGES } from './stages.js';
import { begin, connect, idleExtent, formOf, targets } from './rules.js';
import { createBuild, viewOf, perspective, look, camOf, angleOf, ANG, toWorld, edgeWorld, along, lengthOf, pathPoints, cellDirs, linksOf, routePoints } from './build.js';
import { T, TUNE, save, reset } from './tune.js';

const $ = id => document.getElementById(id),
  box = $('box'),
  g = box.getContext('2d'),
  cvL = $('camL'),
  cvR = $('camR'),
  glc = document.createElement('canvas'),
  R = createRenderer(glc);
const D = Math.PI / 180,
  GAP = 4.5, // 歩く人の間隔(マス)。どの画角でも、2人が同時に映らない
  PACE = 1.1, // 歩く速さ(マス/秒)
  HOME = 15, // 全体の画面の向きでの、ドローンの方角(度)。カメラより少し右
  SMALL = { back: 3, up: 3, hex: 4.2 }, // 回す画面の、小さな箱庭の大きさ
  NEXT = '#e0412f',
  INK = '#2b2a27';
const lerp = (a, b, k) => a + (b - a) * k,
  mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)),
  clamp = v => Math.max(0, Math.min(1, v)),
  ease = k => k * k * (3 - 2 * k),
  out = k => 1 - (1 - k) ** 3,
  wrap = d => ((((d + 180) % 360) + 360) % 360) - 180;

if (!R) $('msg').hidden = false;
const img = s =>
  new Promise((ok, ng) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = ng;
    i.src = '../../assets/tex/' + s;
  });
const [ao, nrm, metal] = await Promise.all(['paving-ao.jpg', 'paving-normal.jpg', 'metal-mix.jpg'].map(img));
R.texture('stone', rawTex(ao).light);
R.texture('stoneN', nrm);
R.texture('metal', rawTex(metal).light);
const B = createBuild(R),
  P = B.P;
document.documentElement.style.setProperty('--paper', toneCss(V.bg));

// ---- 書き換わる値 ----
const S = { rate: 1, time: 0, mode: 'fx', gen: 0 };
let stage, no, board, tweens = [];
const ended = () => new Promise(() => {}); // やり直したとき、前の流れを止める(戻らない約束)
function tween(sec, f, e = ease) {
  return new Promise(done => tweens.push({ t: 0, sec: Math.max(0.001, sec), f, e, done }));
}
const wait = sec => tween(sec, () => {});
const idle = () => stage.spaces.filter(s => !S.st.used.includes(s.id)),
  spaceOf = id => stage.spaces.find(s => s.id === id),
  roadOf = id => (id === 'start' ? stage.start : targets(stage).find(t => t.id === id));

function load(n) {
  no = STAGES[n] ? n : 2;
  stage = STAGES[no];
  tweens = [];
  board = boardItems();
  Object.assign(S, { st: begin(stage), placed: [], moving: null, open: null, stop: null, ghost: null, mode: 'whole', done: false, left: 'start', last: null, clash: false, ext: {}, history: [] });
  S.view = wholeView();
  measure();
  const pts = [[stage.start.end[0] + 0.5, stage.start.end[1] + 0.5, 0], ...pathPoints(stage.start)];
  S.hero = { p: pts[0], dir: [0, -1], dist: 0 };
  $('stage').textContent = 'TEST ' + stage.name;
  panel();
  walkHero(pts, 1.6);
}
// 待っている空間の、道と階段の長さ
function measure() {
  const keys = new Set(S.placed.flatMap(p => p.r.keys));
  for (const s of idle()) {
    const e = idleExtent(stage, s, S.st.used, keys);
    S.ext[s.id] = { back: Math.min(e.back, T.reach), up: Math.min(e.up, T.reach) }; // 箱庭の端まで続くが、手前で薄れて見えなくなる
  }
}

// ---- 箱庭の部品 ----
function boardItems() {
  const items = [],
    road = r => cellDirs(r).forEach((d, i) => { const l = linksOf(d), c = r.cells[i]; items.push(...B.pose(P.cell(l, c), [0, 0, 0], { at: [c[0], c[1], r.z], ang: 0 })); });
  road(stage.start);
  targets(stage).forEach(road);
  items.push(...P.end(false, ...stage.start.end, stage.start.z), ...P.end(true, ...stage.goal.end, stage.goal.z));
  return items;
}
// 1つの空間。q 置き方、back・up 道と階段の長さ(端へ向かって薄れる。小数でよい)、grey 延長の彩度を落とす
function spaceItems(s, q, { back, up, grey = 0, form = 'up' }) {
  const list = [...B.pose(P.road(0), [0, 0], q), ...B.pose(form === 'up' ? P.stair() : P.road(1), [-1, 0], q), ...B.pose(P.tower(s.side), [-1, 0], q)],
    fade = up > 1.02 || form !== 'up';
  const eb = edgeWorld([1.1, 0.5, 1 / Math.max(0.2, back - 0.1), 0], q),
    eu = edgeWorld([-1.1, 0.5, -1 / Math.max(0.2, up - 1.1), 0], q);
  for (let i = 1; i < back + 0.99; i++) list.push(...B.pose(P.road(i), [i, 0], q, { edge: eb, grey }));
  if (form === 'up' && fade) for (let i = 1; i < up; i++) list.push(...B.pose(P.stair(), [-1 - i, 0, i], q, { edge: eu, grey }));
  return list;
}
// 空間を行き来する人。見えない所から入り、見えない所へ出ていく。間隔は GAP
function walkers(s, q, { back, up }, who, fade = true) {
  const len = back + 1 + up,
    n = Math.ceil(len / GAP) + 1,
    s0 = (S.time * PACE) % GAP,
    list = [];
  const eb = fade && edgeWorld([1.1, 0.5, 1 / Math.max(0.2, back - 0.1), 0], q),
    eu = fade && edgeWorld([-1.1, 0.5, -1 / Math.max(0.2, up - 1.1), 0], q),
    dir = [-Math.cos(q.ang * D), -Math.sin(q.ang * D)];
  for (let i = 0; i < n; i++) {
    const d = s0 + i * GAP;
    if (d > len - 0.15 || d < 0.15) continue;
    const x = back + 1 - d;
    list.push(B.person(who, toWorld([x, 0.5, Math.max(0, -x)], q), dir, d, fade ? (x > 0 ? eb : eu) : undefined));
  }
  return list;
}
// 繋いで置いた空間と、伸びた道。cell(i) は、i 番目のマスの上下のずれ(null なら描かない)。0 は入口のマス
function placedItems(p) {
  const q = { at: p.at, ang: p.ang },
    list = [];
  const put = (items, l, dz) => { if (dz != null) list.push(...B.pose(items, [l[0], l[1], (l[2] || 0) + dz], q)); };
  put(P.road(0), [0, 0], p.dz[0]);
  put(P.tower(p.space.side), [-1, 0], p.dz[0]);
  p.r.route.forEach((c, i) => put(c.up ? P.stair() : P.road(i + 1), [-1 - i, 0, c.up ? i : 0], p.dz[i + 1]));
  if (p.ghostStair != null) put(P.stair(), [-1, 0], p.ghostStair);
  return list;
}
// ドローン。中心から方角 a(度)、半径 r、高さ z
function drone(c, a, r, z) {
  const d = P.drone(),
    [x, y] = [Math.cos(a * D), Math.sin(a * D)],
    p = [c[0] + x * r, c[1] + y * r, z + Math.sin(S.time * 2 + c[0]) * 0.04],
    w = S.time * 24;
  return [{ mesh: d.body, off: p, rot: [x, y], texO: [0, 0, 0] }, { mesh: d.prop, part: true, off: [p[0], p[1], p[2] + d.hub[2]], rot: [Math.cos(w), Math.sin(w)], texO: [0, 0, 0] }];
}
const poseOf = s => ({ at: [...s.at, 0], ang: ANG[s.dir] });
function wholeItems(except) {
  const solid = [...board],
    people = [];
  for (const p of S.placed) solid.push(...placedItems(p));
  for (const s of idle()) {
    if (s.id === except || (S.moving && S.moving.space.id === s.id)) continue;
    const q = poseOf(s);
    solid.push(...spaceItems(s, q, { ...S.ext[s.id], grey: 0.85 }));
    people.push(...walkers(s, q, S.ext[s.id], 'other'), ...drone([s.at[0] + 0.5, s.at[1] + 0.5], HOME, 1.15, 1.25));
  }
  if (S.moving) solid.push(...placedItems(S.moving), ...(S.moving.idle > 0 ? idleParts(S.moving) : []));
  const h = S.hero;
  people.push(B.person('hero', h.p, h.dir, h.walking ? h.dist : null, h.edge));
  return { solid, people };
}
// 動き出す・戻る途中の空間の、延長の道と階段
function idleParts(m) {
  const e = S.ext[m.space.id];
  return e ? spaceItems(m.space, { at: m.at, ang: m.ang }, { back: e.back * m.idle, up: Math.max(1, e.up * m.idle), grey: 0.85 }) : [];
}

// ---- 画面の大きさと、箱庭のカメラ ----
let W = 0,
  H = 0,
  dpr = 1,
  quality = 2; // 画面の細かさの上限。遅い端末では、自動で下げる
function resize() {
  dpr = Math.min(quality, devicePixelRatio || 1);
  W = box.clientWidth;
  H = box.clientHeight;
  box.width = Math.round(W * dpr);
  box.height = Math.round(H * dpr);
  glc.width = Math.max(box.width, 400);
  glc.height = Math.max(box.height, 400);
  if (stage && !S.open) S.view = wholeView();
}
const wholeView = () => ({ az: 0, c: [0.1, 0.1, 0.35], sc: Math.min(W * 0.079, H * 0.058) }),
  smallView = az => ({ az, c: [0.5, 0.5, 0.75], sc: Math.min(W * 0.105, H * 0.085) });

// 影の地図は、部品が変わったときだけ作り直す(key が前と同じなら、そのまま使う)
let shadowKey = null;
function shadow(list, key) {
  if (key && key === shadowKey) return;
  shadowKey = key || null;
  R.shadow(list);
}
function shot(list, people, view, opt = {}) {
  const v = viewOf(view, W, H),
    lk = look(false, opt.hex || 6),
    port = [0, 0, box.width, box.height];
  shadow(list, opt.key);
  R.draw([...list, ...people, ...(opt.grid ? [{ mesh: P.grid, off: [0, 0, 0], blend: true, alpha: 0.35 * opt.grid }] : [])], { vp: v.vp, viewport: port, look: lk, clear: [0, 0, 0, 0] });
  return v;
}
// 全体の画面の、動かない物は1枚の絵にしておき、人物とドローンのまわりだけを毎コマ描き直す
const still = document.createElement('canvas');
let stillKey = null;
function drawWhole() {
  if (S.moving) {
    const w = wholeItems();
    lastView = shot(w.solid, w.people, S.view, { grid: 1 });
    return blit(g);
  }
  const key = [no, W, H, dpr, S.st.used, S.placed.length, T.reach].join(),
    w = wholeItems();
  if (key !== stillKey) {
    lastView = shot(w.solid, [], S.view, { grid: 1, key });
    still.width = box.width;
    still.height = box.height;
    blit(still.getContext('2d'));
    stillKey = key;
  } else lastView = viewOf(S.view, W, H);
  shadow(w.solid, key);
  g.drawImage(still, 0, 0);
  const lk = look(false),
    sc = S.view.sc,
    grid = { mesh: P.grid, off: [0, 0, 0], blend: true, alpha: 0.35 };
  for (const m of w.people) {
    if (m.part) continue; // 羽根は、本体と一緒に描かれる
    const [cx, cy] = lastView.pr([m.off[0], m.off[1], m.off[2] + 0.35]),
      px = v => Math.round(v * dpr) & ~1,
      x0 = Math.max(0, px(cx - sc * 0.6)),
      y0 = Math.max(0, px(cy - sc * 0.75)),
      x1 = Math.min(box.width, px(cx + sc * 0.6)),
      y1 = Math.min(box.height, px(cy + sc * 0.75)),
      rw = x1 - x0,
      rh = y1 - y0;
    if (rw < 4 || rh < 4) continue;
    const vp = new Float32Array(lastView.vp),
      sx = box.width / rw,
      sy = box.height / rh,
      tx = (box.width - 2 * x0 - rw) / rw,
      ty = -(box.height - 2 * y0 - rh) / rh;
    for (let i = 0; i < 16; i += 4) {
      vp[i] = vp[i] * sx + vp[i + 3] * tx;
      vp[i + 1] = vp[i + 1] * sy + vp[i + 3] * ty;
    }
    const at = it => (it.rot && it.off ? toCenter(it) : null),
      near = w.solid.filter(it => { const c = at(it); return !c || Math.abs(lastView.pr(c)[0] - cx) < sc * 2.2; });
    R.draw([...near, ...w.people, grid], { vp, viewport: [x0, box.height - y1, rw, rh], look: lk, clear: [0, 0, 0, 0] });
    g.clearRect(x0, y0, rw, rh);
    g.drawImage(glc, x0, glc.height - box.height + y0, rw, rh, x0, y0, rw, rh);
  }
}
// 回して置いた部品の、原点のマスの真ん中が来る場所
const toCenter = it => [it.off[0] + 0.5 * it.rot[0] - 0.5 * it.rot[1], it.off[1] + 0.5 * it.rot[1] + 0.5 * it.rot[0], it.off[2]];
const blit = c => c.drawImage(glc, 0, glc.height - box.height, box.width, box.height, 0, 0, box.width, box.height);
const copy = () => {
  const c = document.createElement('canvas');
  c.width = box.width;
  c.height = box.height;
  return c;
};

// ---- 切り替わり:押した空間のほかが白く消え、近づく(戻るときは逆) ----
function makeGhost(id) {
  const w = wholeItems(id);
  shot(w.solid, w.people, wholeView(), { grid: 1 });
  const full = copy(),
    white = copy();
  blit(full.getContext('2d'));
  const c = white.getContext('2d');
  c.drawImage(full, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#fff';
  c.fillRect(0, 0, white.width, white.height);
  return { full, white, w: 0, a: 1 };
}
const localView = s => { const v = wholeView(); return { ...v, c: [v.c[0] - s.at[0], v.c[1] - s.at[1], v.c[2]] }; };
function zoomTo(s, k, d) {
  const a = localView(s),
    b = smallView(0);
  S.view = { az: lerp(0, (d - HOME) * D, k), c: mix(a.c, b.c, k), sc: lerp(a.sc, b.sc, k) };
  S.grid = k;
  S.near = { back: lerp(S.ext[s.id].back, SMALL.back, k), up: lerp(S.ext[s.id].up, SMALL.up, k), grey: 0.85 * (1 - k) };
}
async function enter(id, d0 = HOME) {
  const s = spaceOf(id);
  S.mode = 'fx';
  S.last = null;
  S.ghost = makeGhost(id);
  S.open = id;
  S.stop = null;
  S.stops = s.stops.map(k => ({ k, d: angleOf(s.side, k, ANG[s.dir]) }));
  S.d = S.raw = HOME;
  zoomTo(s, 0, HOME);
  panel();
  await tween(T.white, k => { S.ghost.w = clamp(k / 0.45); S.ghost.a = 1 - clamp((k - 0.4) / 0.6); }, k => k);
  S.ghost = null;
  const to = HOME + wrap(d0 - HOME);
  await tween(T.zoom, k => { S.d = lerp(HOME, to, k); zoomTo(s, k, S.d); });
  S.raw = S.d;
  S.touched = false;
  S.mode = 'turn';
  panel();
}
async function leave() {
  const s = spaceOf(S.open),
    d = HOME + wrap(S.d - HOME);
  S.mode = 'fx';
  panel();
  await tween(T.zoom, k => { S.d = lerp(d, HOME, k); zoomTo(s, 1 - k, S.d); });
  S.ghost = makeGhost(S.open);
  S.ghost.w = 1;
  S.ghost.a = 0;
  await tween(T.white, k => { S.ghost.a = clamp(k / 0.6); S.ghost.w = 1 - clamp((k - 0.45) / 0.55); }, k => k);
  S.ghost = null;
  S.open = null;
  S.view = wholeView();
}

// ---- 回す:画角の近くでは粘り、離すと吸い付く ----
const nearest = d => S.stops.map(s => ({ ...s, off: wrap(d - s.d) })).sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
function magnet(raw) {
  const n = nearest(raw),
    r = Math.abs(n.off) / T.pull;
  return r >= 1 ? raw : raw - n.off + n.off * r ** T.stick;
}
function turning(dt) {
  const want = S.touched ? magnet(S.raw) : S.raw;
  S.d += (want - S.d) * (1 - Math.exp(-T.spring * dt));
  const n = nearest(S.d),
    on = S.touched && Math.abs(n.off) < 1.6 ? n.k : null;
  if (on !== S.stop) {
    S.stop = on;
    if (on) {
      navigator.vibrate?.(12);
      flash();
    }
    panel();
  }
  S.clear = S.touched ? clamp(1 - Math.abs(n.off) / (T.pull * 0.9)) : 0;
  S.look = n.k;
  zoomTo(spaceOf(S.open), 1, S.d);
}
function flash() {
  $('wrapR').classList.remove('hit');
  void $('wrapR').offsetWidth;
  $('wrapR').classList.add('hit');
}

// ---- 人物を動かす ----
async function walkHero(pts, speed) {
  const n = lengthOf(pts),
    h = S.hero,
    d0 = h.dist;
  h.walking = true;
  await tween(n / speed, k => { const a = along(pts, n * k); h.p = a.p; h.dir = a.dir; h.dist = d0 + n * k; }, k => k);
  h.walking = false;
}

// ---- 繋ぐ ----
async function join() {
  if (S.mode !== 'turn' || !S.stop) return;
  const id = S.open,
    stop = S.stop,
    s = spaceOf(id),
    r = connect(stage, S.st, id, stop),
    d = S.d;
  if (r.mirror) return clash();
  await leave();
  S.last = { id, stop };
  const from = { at: [...s.at, 0], ang: ANG[s.dir] },
    to = { at: [...S.st.cur.at], ang: ANG[S.st.cur.dir] },
    route = r.route || [],
    m = { space: s, r: { ...r, route }, at: from.at, ang: from.ang, dz: [0, ...route.map(() => null)], ghostStair: 0, idle: 1 };
  S.moving = m;
  await tween(0.25, k => { m.idle = 1 - k; });
  const fly = (a, b) => tween(T.land, k => { m.at = [...mix(a.at, b.at, k)]; m.at[2] += Math.sin(k * Math.PI) * 0.9; m.ang = lerp(a.ang, b.ang, k); });
  await fly(from, to);
  if (r.blocked) {
    await shake(m, to);
    await fly(to, from);
    await tween(0.25, k => { m.idle = k; });
    S.moving = null;
    return enter(id, d);
  }
  // 想像した続きが、手前から順に本当になる。隠れていた階段は沈む
  if (r.up) m.ghostStair = null;
  const n = route.length,
    rise = 0.09 * n + 0.45;
  await tween(rise, k => {
    route.forEach((_, i) => { const q = clamp((k * rise - i * 0.09) / 0.45); m.dz[i + 1] = r.up && i === 0 ? 0 : q > 0 ? -2.4 * (1 - out(q)) : null; });
    if (m.ghostStair != null) m.ghostStair = -3.4 * clamp((k * rise) / 0.5) ** 2;
  }, k => k);
  m.ghostStair = null;
  const pts = routePoints({ ...r, route });
  if (r.ok) {
    S.history.push({ st: S.st, placed: [...S.placed], hero: { ...S.hero }, left: S.left });
    S.placed.push(m);
    S.moving = null;
    S.st = r.next;
    measure();
    await walkHero([...pts, ...pathPoints(r.join).slice(1)], T.walk);
    if (r.goal) return clear();
    S.left = r.join.id;
    S.mode = 'whole';
    return panel();
  }
  // 届かなかった:先まで行って止まり、先の方から崩れる。主人公は戻る
  const h0 = { ...S.hero };
  await walkHero(pts, T.walk * 1.4);
  await shake(m, to, 0.35);
  navigator.vibrate?.([20, 40, 20]);
  const backPts = [...pts].reverse(),
    falls = [];
  falls.push(walkHero(backPts, Math.max(T.walk, lengthOf(pts) / (T.fall * 0.75))));
  falls.push(tween(T.fall, k => { route.forEach((_, i) => { const q = clamp((k - ((n - 1 - i) / n) * 0.6) / 0.4); m.dz[i + 1] = r.up && i === 0 ? 0 : q >= 1 ? null : -3.6 * q * q; }); }, k => k));
  await Promise.all(falls);
  Object.assign(S.hero, { p: h0.p, dir: h0.dir });
  if (!r.up) {
    m.ghostStair = -2.4;
    await tween(0.25, k => { m.ghostStair = -2.4 * (1 - out(k)); });
  } else m.ghostStair = 0;
  m.dz = [0];
  m.r = { ...r, route: [] };
  await fly(to, from);
  await tween(0.25, k => { m.idle = k; });
  S.moving = null;
  return enter(id, d);
}
const shake = (m, at, sec = 0.4) => tween(sec, k => { const w = Math.sin(k * Math.PI * 6) * 0.05 * (1 - k); m.at = [at.at[0] + w, at.at[1] - w, at.at[2]]; }, k => k);
// 映像の左右が逆:2つの映像の矢印がぶつかる
async function clash() {
  S.mode = 'fx';
  S.clash = true;
  panel();
  const f = formOf(spaceOf(S.open), S.stop);
  $('dirL').textContent = S.st.cur.lr === 'L' ? '←' : '→';
  $('dirR').textContent = f.lr === 'L' ? '←' : '→';
  $('cams').classList.add('clash');
  await wait(1.1);
  $('cams').classList.remove('clash');
  S.clash = false;
  S.mode = 'turn';
  panel();
}
async function clear() {
  const [x, y] = stage.goal.end,
    z = stage.goal.z,
    c = [x + 0.5, y + 0.5, z],
    q = n => [c[0] - S2 * n, c[1] - S2 * n, z + Math.max(0, n - 0.75)];
  S.hero.edge = [c[0] - S2 * 1.7, c[1] - S2 * 1.7, -S2 / 1.8, -S2 / 1.8];
  await walkHero([pathPoints(stage.goal).at(-1), c, q(0.75), q(3.4)], 1.8);
  S.mode = 'done';
  panel();
}
function undo() {
  const h = S.history.pop();
  if (!h) return;
  Object.assign(S, { st: h.st, placed: h.placed, left: h.left, hero: { ...h.hero, walking: false } });
  measure();
  panel();
}

// ---- 映像 ----
function video(cv, kind, now) {
  const n = Math.round(cv.clientWidth * dpr) || 200;
  if (cv.width !== n) cv.width = cv.height = n;
  const c = cv.getContext('2d');
  if (!kind) {
    c.fillStyle = '#dcd9e2';
    c.fillRect(0, 0, n, n);
    snow(c, 0, 0, n, n, 3, now);
    return;
  }
  let list, people, cam;
  if (kind.road) {
    const r = roadOf(kind.road),
      pts = pathPoints(r),
      a = pts[0],
      b = pts.at(-1),
      dirs = cellDirs(r),
      hi = r.in === 'x' ? [1, 0] : [0, 1],
      last = dirs.at(-1)[1],
      ho = last === 'x' ? [-1, 0] : [0, -1],
      q = (at, dir) => ({ at, ang: ANG[dir] });
    const p0 = r.cells[0],
      p1 = r.cells.at(-1),
      e0 = [a[0], a[1], hi[0] / 2, hi[1] / 2],
      e1 = [b[0], b[1], ho[0] / 2, ho[1] / 2];
    list = r.cells.flatMap((cell, i) => B.pose(P.cell(linksOf(dirs[i]), cell), [0, 0], { at: [...cell, 0], ang: 0 }));
    for (let i = 1; i < 3; i++) list.push(...B.pose(P.road(i), [0, 0], q([p0[0] + hi[0] * i, p0[1] + hi[1] * i, 0], r.in), { edge: e0 }), ...B.pose(P.road(i), [0, 0], q([p1[0] + ho[0] * i, p1[1] + ho[1] * i, 0], last), { edge: e1 }));
    const path = [[a[0] + hi[0] * 2, a[1] + hi[1] * 2, 0], ...pts.map(p => [p[0], p[1], 0]), [b[0] + ho[0] * 2, b[1] + ho[1] * 2, 0]],
      d = (S.time * PACE) % lengthOf(path),
      w = along(path, d);
    people = [B.person('hero', w.p, w.dir, d, d < 2 ? e0 : e1)];
    cam = r.cam;
  } else {
    const s = spaceOf(kind.space),
      q = { at: [0, 0, 0], ang: 0 };
    list = spaceItems(s, q, { back: 5, up: 4 }).map(it => ({ ...it, edge: undefined, grey: 0 }));
    people = walkers(s, q, { back: 5, up: 4 }, 'other', false);
    cam = camOf(s.side, kind.stop);
  }
  R.draw([...list, ...people], { vp: perspective(cam), viewport: [0, 0, n, n], clear: [1, 1, 1, 1], look: { ...look(true), shadow: 0, shadowWalk: 0 } }); // 影の地図は箱庭の物なので、映像では使わない
  c.drawImage(glc, 0, glc.height - n, n, n, 0, 0, n, n);
  if (kind.clear < 0.98) {
    c.globalAlpha = 1 - kind.clear ** 2;
    c.fillStyle = '#dcd9e2';
    c.fillRect(0, 0, n, n);
    c.globalAlpha = 1;
    snow(c, 0, 0, n, n, 3, now);
  }
}
let vid = 0,
  vidT = 0;
function videos(now) {
  if (now - vidT < 1000 / 24) return; // 2つの枠を交代で、毎秒12コマずつ
  vidT = now;
  if (vid++ & 1) return video(cvL, S.mode === 'done' ? null : { road: S.left }, now);
  if (S.open && (S.mode === 'turn' || S.clash) && S.clear > 0) return video(cvR, { space: S.open, stop: S.look, clear: S.stop ? 1 : S.clear }, now);
  if (S.mode === 'fx' && S.last) return video(cvR, { space: S.last.id, stop: S.last.stop, clear: 1 }, now);
  video(cvR, null, now);
}

// ---- 目印 ----
const rectOf = (s, v) => {
  const q = poseOf(s),
    t = s.side === 'L' ? 1 : -1,
    pts = [[1, 0, 0], [1, 1, 0], [-1, 0, 1], [-1, 1, 1], [-1, t > 0 ? 2 : -1, 1.6], [0, t > 0 ? 2 : -1, 1.6], [0, t > 0 ? 2 : -1, 0]].map(p => v.pr(toWorld(p, q))),
    x = pts.map(p => p[0]),
    y = pts.map(p => p[1]);
  return [Math.min(...x) - 5, Math.min(...y) - 5, Math.max(...x) + 5, Math.max(...y) + 5];
};
function marks(v) {
  const hint = stage.hint.find(id => !S.st.used.includes(id)),
    pulse = 0.5 + 0.5 * Math.sin(S.time * 5);
  for (const s of idle()) {
    const [x0, y0, x1, y1] = rectOf(s, v),
      on = s.id === hint && T.guide,
      k = on ? pulse * 4 : 0,
      l = 11;
    g.strokeStyle = on ? NEXT : INK;
    g.lineWidth = on ? 3 : 1.8;
    g.lineCap = 'round';
    g.beginPath();
    for (const [x, y, sx, sy] of [[x0 - k, y0 - k, 1, 1], [x1 + k, y0 - k, -1, 1], [x1 + k, y1 + k, -1, -1], [x0 - k, y1 + k, 1, -1]]) {
      g.moveTo(x + sx * l, y);
      g.lineTo(x, y);
      g.lineTo(x, y + sy * l);
    }
    g.stroke();
  }
  // 次に届かせたい道の入口
  if (!T.guide) return;
  const used = S.placed.map(p => p.r.join.id),
    t = targets(stage).find(t => !used.includes(t.id));
  if (!t) return;
  const [x, y] = t.cells[0],
    poly = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => v.pr([x + a, y + b, t.z + 0.02])),
    top = v.pr([x + 0.5, y + 0.5, t.z + 0.75 + pulse * 0.14]);
  g.beginPath();
  poly.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
  g.closePath();
  g.globalAlpha = 0.18 + pulse * 0.3;
  g.fillStyle = NEXT;
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  g.moveTo(top[0] - 8, top[1] - 9);
  g.lineTo(top[0], top[1]);
  g.lineTo(top[0] + 8, top[1] - 9);
  g.strokeStyle = NEXT;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();
}

// ---- 毎コマ ----
let last = 0,
  fps = 60,
  lowT = 0,
  lastView;
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.05, (now - last) / 1000 || 0.016);
  fps = lerp(fps, 1000 / Math.max(1, now - last), 0.05);
  last = now;
  if ((S.mode === 'turn' || S.moving) && fps < 38 && quality > 1 && now - lowT > 1500) {
    quality = Math.max(1, Math.min(quality, dpr) - 0.5);
    lowT = now;
    resize();
  }
  step(real * S.rate, now);
}
function step(dt, now) {
  S.time += dt;
  for (const t of [...tweens]) {
    if (!tweens.includes(t)) continue;
    t.t += dt;
    const k = Math.min(1, t.t / t.sec);
    t.f(t.e(k));
    if (k === 1) {
      tweens.splice(tweens.indexOf(t), 1);
      t.done();
    }
  }
  if (S.mode === 'turn') turning(dt);
  videos(now);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, box.width, box.height);
  if (S.open) {
    if (S.ghost) {
      g.globalAlpha = S.ghost.a;
      g.drawImage(S.ghost.full, 0, 0);
      g.globalAlpha = S.ghost.a * S.ghost.w;
      g.drawImage(S.ghost.white, 0, 0);
      g.globalAlpha = 1;
    }
    const s = spaceOf(S.open),
      q = { at: [0, 0, 0], ang: ANG[s.dir] },
      k = S.grid,
      z = lerp(1.25, S.look === 'hide' ? 0.95 : S.look === 'show' ? 1.75 : 1.45, S.clear || 0);
    S.droneZ = lerp(S.droneZ ?? 1.25, k ? z : 1.25, 0.12);
    lastView = shot(spaceItems(s, q, S.near), [...walkers(s, q, S.near, 'other'), ...drone([0.5, 0.5], S.d, lerp(1.15, 2.6, k), S.droneZ)], S.view, { hex: SMALL.hex, grid: k, key: S.mode === 'turn' && `turn${no}${s.id}` });
    blit(g);
  } else {
    drawWhole();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.mode === 'whole') marks(lastView);
  }
}

// ---- 操作 ----
function panel() {
  const turn = S.mode === 'turn';
  $('go').disabled = !(turn && S.stop);
  $('undo').disabled = !(turn || (S.mode === 'whole' && S.history.length));
  $('wrapR').classList.toggle('empty', !turn && S.mode !== 'fx');
  $('hintTurn').toggleAttribute('hidden', !turn || S.touched);
  $('ui').hidden = S.mode === 'done';
  $('done').hidden = S.mode !== 'done';
}
let drag = null;
box.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, x0: e.clientX, t: performance.now(), v: 0 };
  try {
    box.setPointerCapture(e.pointerId);
  } catch (_) {
    // 作り物の指(自動の確かめ)では、つかめないことがある
  }
});
box.addEventListener('pointermove', e => {
  if (!drag || S.mode !== 'turn') return;
  const dx = e.clientX - drag.x,
    t = performance.now();
  if (!dx) return;
  if (!S.touched) {
    S.touched = true;
    panel();
  }
  S.raw += dx * T.turn; // 指を右へ動かすと、空間の手前側も右へ回る
  drag.v = lerp(drag.v, (dx * T.turn) / Math.max(8, t - drag.t), 0.5);
  drag.x = e.clientX;
  drag.t = t;
});
const release = e => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (S.mode === 'turn' && S.touched) {
    if (performance.now() - d.t < 80) S.raw += Math.max(-60, Math.min(60, d.v * 160)); // 払うと、少し先まで回る
    const n = nearest(S.raw);
    if (Math.abs(n.off) < T.pull) S.raw -= n.off;
    return;
  }
  if (S.mode !== 'whole' || Math.abs(e.clientX - d.x0) > 12) return;
  const r = box.getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top;
  const hit = idle()
    .map(s => {
      const [x0, y0, x1, y1] = rectOf(s, lastView);
      return { s, in: x > x0 - 12 && x < x1 + 12 && y > y0 - 12 && y < y1 + 12, d: Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) };
    })
    .filter(h => h.in)
    .sort((a, b) => a.d - b.d)[0];
  if (hit) enter(hit.s.id);
};
box.addEventListener('pointerup', release);
box.addEventListener('pointercancel', () => (drag = null));
async function back() {
  if (S.mode === 'whole') return undo();
  if (S.mode !== 'turn') return;
  S.last = null;
  await leave();
  S.mode = 'whole';
  panel();
}
$('go').onclick = join;
$('undo').onclick = back;
$('again').onclick = () => load(no);

// ---- 調整 ----
function sheet() {
  $('rows').innerHTML = '';
  for (const [k, [name, , lo, hi, st]] of Object.entries(TUNE)) {
    const row = document.createElement('label');
    row.className = 'row';
    row.innerHTML = `<span>${name}</span><output>${T[k]}</output><input type="range" min="${lo}" max="${hi}" step="${st}" value="${T[k]}">`;
    row.querySelector('input').oninput = e => {
      T[k] = +e.target.value;
      measure();
      row.querySelector('output').textContent = T[k];
      save();
    };
    $('rows').append(row);
  }
  $('pick').innerHTML = '';
  for (const n of Object.keys(STAGES)) {
    const b = document.createElement('button');
    b.textContent = STAGES[n].name;
    b.className = n === String(no) ? 'on' : '';
    b.onclick = () => {
      load(n);
      sheet();
    };
    $('pick').append(b);
  }
  $('fps').textContent = Math.round(fps) + ' fps';
}
const open = v => {
  $('sheet').hidden = $('shade').hidden = !v;
  if (v) sheet();
};
$('gear').onclick = () => open(true);
$('close').onclick = $('shade').onclick = () => open(false);
$('init').onclick = () => {
  reset();
  sheet();
};

addEventListener('resize', resize);
resize();
load(new URLSearchParams(location.search).get('stage') || 2);
// 自動の確かめと、撮影のための入口
window.__angle = {
  S,
  T,
  ready: true,
  rate: v => (S.rate = v),
  state: () => ({ mode: S.mode, open: S.open, stop: S.stop, used: S.st.used, d: S.d, hero: S.hero.p, moving: !!S.moving, busy: tweens.length, fps: Math.round(fps) }),
  at: id => {
    const [x0, y0, x1, y1] = rectOf(spaceOf(id), lastView),
      r = box.getBoundingClientRect();
    return [r.left + (x0 + x1) / 2, r.top + (y0 + y1) / 2];
  },
  toStop: k => wrap(S.stops.find(s => s.k === k).d - S.raw) / T.turn, // その画角まで、指を何画素動かすか
};
requestAnimationFrame(frame);
