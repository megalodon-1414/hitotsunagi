// 画角を探す試作の流れ:全体の画面 → 空間を押す(ドローンが飛んでいく) → ほかが白く消えて近づく → 回して画角を探す → 繋ぐ
//   ドローンは2体。1体は今の映像(左の枠)、もう1体は次の映像(右の枠)を撮る。繋ぐと、次のドローンが「今」になる
//   → 受け皿に届く/箱庭の壁に当たる・向き合ってぶつかる(道ごと崩れ、主人公も落ちて、次の主人公がスタートから来る)
import { createRenderer } from '../../src/bridge/gl.js';
import { rawTex } from '../../src/bridge/texture.js';
import { snow } from '../../src/view/snow.js';
import { V, S2, toneCss } from '../../src/view/play3d/config.js';
import { STAGES } from './stages.js';
import { HEAD, begin, connect, idleExtent, targets } from './rules.js';
import { createBuild, viewOf, perspective, look, camOf, camAt, angleOf, ANG, toWorld, fadeEdge, along, lengthOf, pathPoints, cellDirs, linksOf, routePoints } from './build.js';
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
  FAR = 3.6, // 回す画面での、見る点からドローンまでの距離(マス)
  NEXT = '#e0412f',
  INK = '#2b2a27',
  WHITE = '#ffffff',
  BIG = 1.32; // 選んだときの、右の枠の大きさ(index.html の .pick と同じ値)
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
const S = { rate: 1, time: 0, mode: 'fx', mark: 'E' };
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
  Object.assign(S, { st: begin(stage), placed: [], moving: null, rise: null, open: null, focus: false, stop: null, ghost: null, mode: 'whole', shots: [{ road: 'start' }], see: 0, recv: null, end: false, last: null, ext: {}, history: [], extra: null, wall: null, spark: null });
  S.view = wholeView();
  measure();
  S.path = [[stage.start.end[0] + 0.5, stage.start.end[1] + 0.5, 0], ...pathPoints(stage.start)]; // 主人公が、スタートから今の場所まで歩く道筋
  S.hero = { p: S.path[0], dir: [0, -1], dist: 0 };
  S.now = shotPose(S.shots[0]);
  S.dr = beside(S.now);
  $('stage').textContent = 'TEST ' + stage.name;
  panel();
  S.home = walkHero(S.path, 1.6);
}
// 待っている空間の、道と階段の長さ
function measure() {
  const keys = new Set(S.placed.flatMap(p => p.r.keys));
  for (const s of idle()) {
    const e = idleExtent(stage, s, S.st.used, keys);
    S.ext[s.id] = { back: Math.min(e.back, T.reach), up: Math.min(e.up, T.reach) }; // まだ先へ続くが、薄れて見えなくなる
  }
}

// ---- 箱庭の部品 ----
function boardItems() {
  const items = [],
    road = (r, float) => cellDirs(r).forEach((d, i) => { const l = linksOf(d), c = r.cells[i]; items.push(...B.pose(P.cell(l, c, float), [0, 0, 0], { at: [c[0], c[1], r.z], ang: 0 })); });
  road(stage.start);
  for (const t of targets(stage)) {
    road(t, t.z > 0); // 高い道は浮かせる。下を、低い道が通れる
    items.push(...B.pose(P.dock(), [0, 0], { at: [...t.cells[0], t.z], ang: ANG[t.in] }));
  }
  items.push(...P.end(false, ...stage.start.end, stage.start.z), ...P.end(true, ...stage.goal.end, stage.goal.z));
  return items;
}
// カメラが撮る所(2マスと塔)
const coreItems = (s, q) => [...(S.mark === 'E' && !S.film ? B.pose(P.turntable(s.side), [0, 0], q) : []), ...B.pose(P.road(0), [0, 0], q), ...B.pose(P.stair(), [-1, 0], q), ...B.pose(P.tower(s.side), [-1, 0], q)];
// そこから先へ延びる道と階段。back・up は長さ(小数でよい)。pale の薄さから始まり、端へ向かって消える
function extItems(q, { back, up, grey = 0, pale = 0 }) {
  const list = [],
    eb = fadeEdge([1, 0.5], 1, back, pale, q),
    eu = fadeEdge([-1, 0.5], -1, up - 1, pale, q);
  for (let i = 1; i < back + 0.99; i++) list.push(...B.pose(P.road(i), [i, 0], q, { edge: eb, grey }));
  if (up > 1.02) for (let i = 1; i < up; i++) list.push(...B.pose(P.stair(), [-1 - i, 0, i], q, { edge: eu, grey }));
  return list;
}
// 空間を行き来する人。見えない所から入り、見えない所へ出ていく。間隔は GAP
function walkers(q, { back, up, pale = 0 }, fade = true) {
  const len = back + 1 + up,
    n = Math.ceil(len / GAP) + 1,
    s0 = (S.time * PACE) % GAP,
    list = [],
    eb = fade && fadeEdge([1, 0.5], 1, back, pale, q),
    eu = fade && fadeEdge([-1, 0.5], -1, up - 1, pale, q),
    dir = [-Math.cos(q.ang * D), -Math.sin(q.ang * D)];
  for (let i = 0; i < n; i++) {
    const d = s0 + i * GAP;
    if (d > len - 0.15 || d < 0.15) continue;
    const x = back + 1 - d;
    list.push(B.person('other', toWorld([x, 0.5, Math.max(0, -x)], q), dir, d, fade ? (x > 1 ? eb : x < -1 ? eu : undefined) : undefined));
  }
  return list;
}
// 動かしている・繋いで置いた空間。parts は [{ items 部品, l 空間の中のマス, dz 上下のずれ(null なら描かない)}]
const placedItems = m => m.parts.flatMap(o => (o.dz == null ? [] : B.pose(o.items, [o.l[0], o.l[1], (o.l[2] || 0) + o.dz], m)));
// ドローンは2体。今を撮る S.now と、次を撮る S.dr。どちらも { p, a 見る点から見た方角(度) }
function drone({ p, a }) {
  const d = P.drone(),
    z = p[2] + Math.sin(S.time * 2) * 0.04,
    w = S.time * 24;
  return [{ mesh: d.body, off: [p[0], p[1], z], rot: [Math.cos(a * D), Math.sin(a * D)], texO: [0, 0, 0] }, { mesh: d.prop, part: true, off: [p[0], p[1], z + d.hub[2]], rot: [Math.cos(w), Math.sin(w)], texO: [0, 0, 0] }];
}
const mixPose = (a, b, k) => ({ p: mix(a.p, b.p, k), a: a.a + wrap(b.a - a.a) * k });
// 映像(盤面の道 { road }/繋いだ空間 { space, stop, m 置いた所 })を撮る所
function shotPose(shot) {
  let { eye, target } = shot.road ? roadOf(shot.road).cam : camOf(spaceOf(shot.space).side, shot.stop);
  if (shot.road) [eye, target] = [eye, target].map(p => [p[0], p[1], p[2] + roadOf(shot.road).z]);
  else [eye, target] = [eye, target].map(p => toWorld(p, shot.m));
  return { p: mix(target, eye, shot.road ? 0.45 : 0.4), a: Math.atan2(eye[1] - target[1], eye[0] - target[0]) / D };
}
// 次を撮るドローンは、選ぶ空間が決まるまで、今を撮るドローンの隣で待つ
const beside = q => ({ p: [q.p[0] + 0.5, q.p[1] - 0.5, q.p[2] + 0.2], a: q.a });
const sidePose = at => ({ p: [at[0] + 0.5 + Math.cos(HOME * D) * 1.2, at[1] + 0.5 + Math.sin(HOME * D) * 1.2, (at[2] || 0) + 1.3], a: HOME });
const camNow = s => (S.stop && S.mode === 'turn' ? camOf(s.side, S.stop) : camAt(s.side, S.stops, S.d, ANG[s.dir]));
function shootPose(s) {
  const c = camNow(s),
    v = c.eye.map((e, i) => e - c.target[i]),
    l = Math.hypot(...v);
  return { p: toWorld(c.target.map((t, i) => t + (v[i] / l) * FAR), poseOf(s)), a: S.d };
}
const fly = (who, to, sec = T.zoom) => { const from = S[who]; return tween(sec, k => { S[who] = mixPose(from, to, k); S[who].p[2] += Math.sin(k * Math.PI) * 0.5; }); },
  flyTo = (to, sec) => fly('dr', to, sec);
const poseOf = s => ({ at: [...s.at, 0], ang: ANG[s.dir] });
const extOf = s => ({ ...S.ext[s.id], grey: 0.5, pale: T.pale });
function wholeItems(except) {
  const solid = [...board],
    people = [];
  for (const p of S.placed) solid.push(...placedItems(p));
  for (const s of idle()) {
    if (s.id === except || (S.moving && S.moving.space.id === s.id)) continue;
    const q = poseOf(s);
    if (S.rise && S.rise.id === s.id) q.at[2] = S.rise.z;
    solid.push(...coreItems(s, q), ...extItems(q, extOf(s)));
    people.push(...walkers(q, extOf(s)));
  }
  const m = S.moving;
  if (m) solid.push(...placedItems(m));
  if (m && m.idle > 0) {
    const e = extOf(m.space);
    solid.push(...extItems(m, { ...e, back: e.back * m.idle, up: Math.max(1, e.up * m.idle) }));
  }
  for (const h of [S.hero, S.extra]) if (h && !h.gone) people.push(B.person(h.who || 'hero', h.p, h.dir, h.walking ? h.dist : null, h.edge));
  people.push(...drone(S.now), ...(except || S.end ? [] : drone(S.dr))); // ゴールに着いたら、次を撮るドローンはもういない
  return { solid, people };
}

// ---- 画面の大きさと、箱庭のカメラ ----
let W = 0,
  H = 0,
  dpr = 1,
  vidPx = 400,
  quality = 2; // 画面の細かさの上限。遅い端末では、自動で下げる
function resize() {
  dpr = Math.min(quality, devicePixelRatio || 1);
  W = box.clientWidth;
  H = box.clientHeight;
  box.width = Math.round(W * dpr);
  box.height = Math.round(H * dpr);
  vidPx = Math.round(Math.min((Math.min(innerWidth, 480) - 56) / 2, innerHeight * 0.21) * BIG * dpr); // 映像の細かさ。枠の大きさが変わっても、いちばん大きいときに合わせておく
  glc.width = Math.max(box.width, vidPx);
  glc.height = Math.max(box.height, vidPx);
  if (stage && !S.open) S.view = wholeView();
}
const wholeView = () => ({ az: 0, c: [0, 0.2, 0.35], sc: Math.min(W * 0.075, H * 0.058) }),
  smallView = az => ({ az, c: [0.5, 0.5, 0.3], sc: Math.min(W * 0.098, H * 0.08) });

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
  R.draw([...list, ...people, ...(opt.grid && T.grid ? [{ mesh: P.grid, off: [0, 0, 0], blend: true, alpha: 0.35 * opt.grid * T.grid }] : [])], { vp: v.vp, viewport: port, look: lk, clear: [0, 0, 0, 0] });
  return v;
}
// 全体の画面の、動かない物は1枚の絵にしておき、人物とドローンのまわりだけを毎コマ描き直す
const still = document.createElement('canvas');
let stillKey = null;
function drawWhole() {
  if (S.moving || S.rise) {
    const w = wholeItems();
    lastView = shot(w.solid, w.people, S.view, { grid: 1 });
    return blit(g);
  }
  const key = [no, W, H, dpr, S.st.used, S.placed.length, T.reach, T.pale, T.grid, S.mark].join(),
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
    grid = T.grid ? [{ mesh: P.grid, off: [0, 0, 0], blend: true, alpha: 0.35 }] : [];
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
    R.draw([...near, ...w.people, ...grid], { vp, viewport: [x0, box.height - y1, rw, rh], look: lk, clear: [0, 0, 0, 0] });
    g.clearRect(x0, y0, rw, rh);
    g.drawImage(glc, x0, glc.height - box.height + y0, rw, rh, x0, y0, rw, rh);
  }
}
// 回して置いた部品の、原点のマスの真ん中が来る場所
const toCenter = it => [it.off[0] + 0.5 * it.rot[0] - 0.5 * it.rot[1], it.off[1] + 0.5 * it.rot[1] + 0.5 * it.rot[0], it.off[2]];
// ---- 撮れる場所の見せ方(相談中)。A 縁取り/B ピント枠/C 照明(セットに灯りが当たる)/D 床の色(ドローンと同じ黄色)/E 回り舞台(押すと回せる台に載っている) ----
let layers = [],
  layerKey = null;
function highlights() {
  const hint = stage.hint.find(id => !S.st.used.includes(id)),
    key = [no, W, H, dpr, S.mark, T.guide, S.st.used].join();
  if (key !== layerKey) {
    layerKey = key;
    const draw = { A: outline, B: corners, D: floors }[S.mark];
    layers = draw ? idle().map(s => ({ on: !!T.guide && s.id === hint, cv: draw(s, T.guide && s.id === hint) })) : S.mark === 'C' ? [{ flat: true, cv: lights() }] : [];
  }
  for (const l of layers) {
    g.globalAlpha = l.flat ? 1 : l.on ? 0.6 + 0.4 * Math.sin(S.time * 4) ** 2 : 0.9;
    g.globalCompositeOperation = S.mark === 'D' ? 'multiply' : 'source-over';
    g.drawImage(l.cv, 0, 0);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
// 灯り:まわりを少し暗くし、撮れる場所にだけ、上から灯りを当てる
function lights() {
  const cv = copy(),
    c = cv.getContext('2d'),
    v = viewOf(S.view, W, H);
  c.scale(dpr, dpr);
  c.fillStyle = 'rgba(70,72,150,.3)';
  c.fillRect(0, 0, W, H);
  for (const s of idle()) {
    const q = poseOf(s),
      cy = s.side === 'L' ? 1 : 0,
      ring = Array.from({ length: 48 }, (_, i) => v.pr(toWorld([Math.cos((i / 24) * Math.PI) * 1.75, cy + Math.sin((i / 24) * Math.PI) * 1.75, 0], q))),
      top = v.pr(toWorld([0, cy, 6.2], q)),
      mid = v.pr(toWorld([0, cy, 0], q)),
      l = ring.reduce((a, b) => (b[0] < a[0] ? b : a)),
      r = ring.reduce((a, b) => (b[0] > a[0] ? b : a)),
      cone = () => { c.beginPath(); c.moveTo(top[0] - 5, top[1]); c.lineTo(top[0] + 5, top[1]); c.lineTo(...r); const a = Math.atan2(r[1] - mid[1], r[0] - mid[0]); c.ellipse(mid[0], mid[1], r[0] - mid[0], (Math.max(...ring.map(p => p[1])) - Math.min(...ring.map(p => p[1]))) / 2, 0, a, Math.PI + a); c.lineTo(...l); c.closePath(); };
    c.globalCompositeOperation = 'destination-out';
    c.filter = `blur(${3 * dpr}px)`;
    cone();
    const cut = c.createLinearGradient(0, top[1], 0, mid[1]);
    cut.addColorStop(0, 'rgba(0,0,0,.1)');
    cut.addColorStop(0.55, 'rgba(0,0,0,.95)');
    c.fillStyle = cut;
    c.fill();
    c.globalCompositeOperation = 'source-over';
    const beam = c.createLinearGradient(0, top[1], 0, mid[1] + 30);
    beam.addColorStop(0, 'rgba(255,214,96,.8)');
    beam.addColorStop(1, 'rgba(255,222,120,.2)');
    c.fillStyle = beam;
    cone();
    c.fill();
    c.filter = 'none';
  }
  return cv;
}
// 床の色:歩く面だけを、ドローンと同じ黄色に
function floors(s) {
  const cv = copy(),
    c = cv.getContext('2d'),
    v = viewOf(S.view, W, H),
    q = poseOf(s);
  c.scale(dpr, dpr);
  c.fillStyle = V.cam.color;
  const top = (x0, x1, z) => { c.beginPath(); [[x0, 0.07], [x1, 0.07], [x1, 0.93], [x0, 0.93]].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](...v.pr(toWorld([x, y, z], q)))); c.fill(); };
  top(0, 1, 0);
  for (let i = 0; i < 8; i++) top(-(i + 1) / 8, -i / 8, (i + 1) / 8);
  if (s.side === 'L') {
    // 手前の塔に隠れる所は塗らない
    const { items, l } = P.plate(s.side)[2];
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(bare(B.pose(items, l, q), copy()), 0, 0);
  }
  return cv;
}
const bare = (list, cv) => {
  R.draw(list, { vp: viewOf(S.view, W, H).vp, viewport: [0, 0, box.width, box.height], look: { ...look(false), shadow: 0, shadowWalk: 0 }, clear: [0, 0, 0, 0] });
  blit(cv.getContext('2d'));
  return cv;
};
function outline(s, on) {
  const mask = bare(P.plate(s.side).flatMap(o => B.pose(o.items, o.l, poseOf(s))), copy()),
    cv = copy(),
    c = cv.getContext('2d');
  const ring = (r, color) => {
    const t = copy(),
      x = t.getContext('2d');
    for (let i = 0; i < 24; i++) x.drawImage(mask, Math.cos((i / 12) * Math.PI) * r * dpr, Math.sin((i / 12) * Math.PI) * r * dpr);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, t.width, t.height);
    c.drawImage(t, 0, 0);
  };
  ring(on ? 5 : 4, on ? NEXT : INK);
  ring(on ? 2 : 2.4, WHITE);
  c.globalCompositeOperation = 'destination-out';
  c.drawImage(mask, 0, 0);
  return cv;
}
function corners(s, on) {
  const list = [],
    q = poseOf(s),
    [x0, x1, z0, z1] = [-1.5, 1.35, -0.6, 2.05],
    w = on ? 0.045 : 0.032;
  for (const [x, dx] of [[x0, 1], [x1, -1]]) for (const [z, dz] of [[z0, 1], [z1, -1]]) {
    const p = (a, b) => toWorld([x + dx * a, 0.5, z + dz * b], q);
    list.push([p(0, 0), p(0.6, 0), w, on ? NEXT : INK], [p(0, 0), p(0, 0.6), w, on ? NEXT : INK]);
  }
  const mesh = P.beams(list),
    cv = bare([{ mesh }], copy());
  R.gl.deleteBuffer(mesh.buf);
  R.gl.deleteVertexArray(mesh.vao);
  return cv;
}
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
  S.near = { back: lerp(S.ext[s.id].back, SMALL.back, k), up: lerp(S.ext[s.id].up, SMALL.up, k), grey: 0.5 * (1 - k), pale: T.pale * (1 - k * 0.5) };
}
async function enter(id, d0) {
  const s = spaceOf(id),
    from = S.dr,
    fly = k => { S.dr = mixPose(from, shootPose(s), ease(clamp(k))); };
  S.mode = 'fx';
  S.last = null;
  see(S.shots.length - 1); // 見返していたら、いちばん新しい映像へ戻す(繋ぐのは、いつもその続き)
  S.ghost = makeGhost(id);
  S.open = id;
  S.focus = true;
  S.stop = null;
  S.stops = s.stops.map(k => ({ k, d: angleOf(s.side, k, ANG[s.dir]) }));
  S.d = S.raw = HOME;
  zoomTo(s, 0, HOME);
  panel();
  // ドローンは、白く消える間に飛び立ち、近づき終わるときに着く
  const all = T.white + T.zoom;
  await tween(T.white, k => { S.ghost.w = clamp(k / 0.45); S.ghost.a = 1 - clamp((k - 0.4) / 0.6); fly((k * T.white) / all); }, k => k);
  S.ghost = null;
  const to = HOME + wrap((d0 ?? HOME) - HOME);
  await tween(T.zoom, k => { const e = ease(k); S.d = lerp(HOME, to, e); zoomTo(s, e, S.d); fly((T.white + k * T.zoom) / all); }, k => k);
  S.raw = S.d;
  S.touched = d0 != null; // 間違えて戻ってきたときは、同じ画角の映像をそのまま見せる
  S.mode = 'turn';
  panel();
}
async function leave() {
  const s = spaceOf(S.open),
    d = HOME + wrap(S.d - HOME),
    from = S.dr,
    to = sidePose(s.at);
  S.mode = 'fx';
  S.focus = false;
  panel();
  await tween(T.zoom, k => { S.d = lerp(d, HOME, k); zoomTo(s, 1 - k, S.d); S.dr = mixPose(from, to, k); });
  S.ghost = makeGhost(S.open);
  S.ghost.w = 1;
  S.ghost.a = 0;
  await tween(T.white, k => { S.ghost.a = clamp(k / 0.6); S.ghost.w = 1 - clamp((k - 0.45) / 0.55); }, k => k);
  S.ghost = null;
  S.open = null;
  S.view = wholeView();
}

// ---- 回す:どの向きで手を離しても、いちばん近い画角に吸い付く ----
const nearest = d => S.stops.map(s => ({ ...s, off: wrap(d - s.d) })).sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
function magnet(raw) {
  const n = nearest(raw),
    side = n.off < 0 ? -1 : 1,
    gap = Math.min(...S.stops.filter(s => s.k !== n.k).map(s => ((side * (s.d - n.d)) % 360 + 360) % 360)) / 2, // 隣の画角との真ん中まで
    r = Math.abs(n.off) / Math.min(gap, T.pull);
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
  S.clear = S.touched ? clamp(1 - Math.abs(n.off) / 45) : 0;
  zoomTo(spaceOf(S.open), 1, S.d);
  S.dr = shootPose(spaceOf(S.open));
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
const spring = (o, t, sec = 0.45) => { const q = clamp(t / sec); o.dz = q > 0 ? -2.4 * (1 - out(q)) : null; }; // 下からせり上がる
async function join() {
  if (S.mode !== 'turn' || !S.stop) return;
  const id = S.open,
    stop = S.stop,
    s = spaceOf(id),
    r = connect(stage, S.st, id, stop),
    d = S.d;
  S.last = { id, stop };
  await leave();
  await S.home; // 次の主人公が、まだ歩いてくる途中なら待つ
  if (r.blocked) throw new Error('置けない配置:' + r.blocked); // check.mjs が止める
  const route = r.route || [],
    [hx, hy] = HEAD[r.dir],
    stair = { items: P.stair(), l: [-1, 0], dz: 0 }, // 空間に元からある階段
    m = { space: s, r, at: [...s.at, 0], ang: ANG[s.dir], idle: 1, parts: [{ items: P.road(0), l: [0, 0], dz: 0 }, { items: P.tower(s.side), l: [-1, 0], dz: 0 }, stair] },
    grow = [],
    add = (items, l) => { const o = { items, l, dz: null }; m.parts.push(o); grow.push(o); };
  // 続きの道。正しい向きなら、撮った続きが受け皿か箱庭の壁まで。左右が逆なら、空間は反対を向いて置かれ、人が来る側の道が伸びる
  if (r.mirror) {
    if (!r.up) add(P.road(1), [-1, 0]);
    for (let i = 1; i < 4; i++) add(P.road(i), [i, 0]);
  } else route.slice(r.up ? 1 : 0).forEach((c, i) => { const n = i + (r.up ? 1 : 0); add(c.up ? P.stair() : P.road(n + 1), [-1 - n, 0, c.up ? n : 0]); });
  const from = { at: m.at, ang: m.ang },
    turn = ANG[r.dir] + (r.mirror ? 180 : 0),
    to = { at: r.mirror ? [r.entry[0] + hx, r.entry[1] + hy, r.entry[2] + (r.up ? -1 : 0)] : [...r.entry], ang: m.ang + wrap(turn - m.ang) };
  S.moving = m;
  await tween(0.25, k => { m.idle = 1 - k; });
  flyTo(sidePose([to.at[0], to.at[1], r.entry[2] + 1.2]), T.land); // 人にかぶらないよう、少し上から見守る
  await tween(T.land, k => { m.at = mix(from.at, to.at, k); m.at[2] += Math.sin(k * Math.PI) * 0.9; m.ang = lerp(from.ang, to.ang, k); });
  m.ang = turn;
  // 想像した続きが、手前から順に本当になる。隠れていた階段は沈む
  const rise = 0.09 * grow.length + 0.45;
  await tween(rise, k => {
    grow.forEach((o, i) => spring(o, k * rise - i * 0.09));
    if (!r.up) stair.dz = -3.4 * clamp((k * rise) / 0.5) ** 2;
  }, k => k);
  if (!r.up) stair.dz = null;
  if (r.mirror) await meet(m);
  else {
    const pts = routePoints({ ...r, route });
    if (r.ok) {
      const more = [...pts, ...pathPoints(r.join).slice(1)];
      S.history.push({ st: S.st, placed: [...S.placed], shots: S.shots, path: S.path, dir: S.hero.dir });
      S.placed.push(m);
      S.moving = null;
      S.st = r.next;
      S.path = [...S.path, ...more];
      measure();
      S.shots = [...S.shots, { space: id, stop, m }];
      see(S.shots.length - 1);
      // 受け皿も1本の映像。次のドローンが先に着いて待ち、右の枠に映す
      const road = { road: r.join.id };
      S.recv = road;
      flash();
      panel();
      flyTo(shotPose(road), 0.9);
      await walkHero(more, T.walk);
      // 次のドローンが「今」になり、役目を終えたドローンは、次を撮るために隣へ来る
      S.shots = [...S.shots, road];
      S.see = S.shots.length - 1;
      [S.now, S.dr] = [S.dr, S.now];
      S.now = shotPose(road);
      S.recv = S.last = null;
      if (r.goal) {
        S.end = true;
        panel();
        return clear();
      }
      flyTo(beside(S.now));
      S.mode = 'whole';
      return panel();
    }
    await walkHero(pts, T.walk * 1.4);
    hitWall(pts.at(-1), r.dir);
  }
  await collapse(m, S.hero.p);
  // 空間は元の場所へ戻り、次の主人公がスタートから来る
  S.moving = null;
  S.rise = { id, z: -3 };
  S.home = walkHero(S.path, Math.max(T.walk, lengthOf(S.path) / 3));
  S.hero.gone = false;
  flyTo(sidePose(s.at), 0.6);
  await tween(0.6, k => { S.rise.z = -3 * (1 - out(k)); }, k => k);
  S.rise = null;
  await wait(0.7);
  return enter(id, d);
}
// 映像の左右が逆:主人公と、映像の人が、向かい合って歩いてきてぶつかる
async function meet(m) {
  const up = m.parts[2].dz != null,
    at = x => toWorld([x, 0.5, up ? Math.max(0, -x) : 0], m),
    dir = [-Math.cos(m.ang * D), -Math.sin(m.ang * D)],
    from = 3.8,
    e = (S.extra = { who: 'other', p: at(from), dir, dist: 0, walking: true }),
    h = S.hero,
    p0 = h.p,
    sec = 4 / Math.max(2, T.walk);
  h.dir = dir.map(v => -v);
  await tween(sec, k => {
    const x = lerp(from, -0.32, k),
      q = clamp((k - 0.8) / 0.2); // 主人公は、相手が近づいてから踏み出す
    e.p = at(x);
    e.dist = from - x;
    h.walking = q > 0;
    h.p = q ? at(lerp(-1, -0.68, q)) : p0;
    h.dist = q * 0.4;
  }, k => k);
  navigator.vibrate?.(30);
  S.spark = { p: at(-0.5), t: 0 };
  tween(0.5, k => { S.spark.t = k; }, out).then(() => (S.spark = null));
  // はね返って、尻もちの間
  await tween(0.28, k => {
    const hop = Math.sin(k * Math.PI) * 0.16;
    e.p = at(-0.32 + 0.24 * k);
    h.p = at(-0.68 - 0.24 * k);
    e.p[2] += hop;
    h.p[2] += hop;
  }, out);
}
// 箱庭の壁に当たった
function hitWall(p, dir) {
  S.wall = { p, dir, t: 0 };
  tween(1.1, k => { S.wall.t = k; }, k => k).then(() => (S.wall = null));
}
// 空間ごと崩れる。c に近い所から順に。乗っている人も落ちる
async function collapse(m, c) {
  navigator.vibrate?.([20, 40, 20]);
  const at = [...m.at];
  await tween(0.38, k => { const w = Math.sin(k * Math.PI * 6) * 0.06 * (1 - k * 0.5); m.at = [at[0] + w, at[1] - w, at[2]]; }, k => k);
  m.at = at;
  const list = m.parts.filter(o => o.dz != null).map(o => ({ o, d: Math.hypot(...toWorld([o.l[0] + 0.5, o.l[1] + 0.5], m).map((v, i) => (i < 2 ? v - c[i] : 0))) })),
    far = Math.max(1, ...list.map(x => x.d)),
    people = [S.hero, S.extra].filter(Boolean).map(h => ({ h, z: h.p[2], a: Math.atan2(h.dir[1], h.dir[0]), d0: h.dist }));
  await tween(T.fall, k => {
    for (const { o, d } of list) { const q = clamp((k - (d / far) * 0.45) / 0.55); o.dz = q >= 1 ? null : -5 * q * q; }
    for (const { h, z, a, d0 } of people) { const q = clamp((k - 0.06) / 0.8), w = a + q * q * 5; h.p = [h.p[0], h.p[1], z - 6 * q * q]; h.dir = [Math.cos(w), Math.sin(w)]; h.walking = true; h.dist = d0 + k * T.fall * 6; if (q >= 1) h.gone = true; }
  }, k => k);
  S.extra = null;
  Object.assign(S.hero, { gone: true, walking: false, dist: 0, p: S.path[0] });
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
// 今の映像を、n 本目の映像にする(前の映像を見返す)。今のドローンが、それを撮った所へ飛ぶ
function see(n) {
  if (n === S.see) return;
  S.see = n;
  fly('now', shotPose(S.shots[n]));
  panel();
}
function undo() {
  const h = S.history.pop();
  if (!h) return;
  tweens = [];
  S.home = Promise.resolve();
  Object.assign(S, { st: h.st, placed: h.placed, shots: h.shots, see: h.shots.length - 1, path: h.path, hero: { p: h.path.at(-1), dir: h.dir, dist: 0 }, now: shotPose(h.shots.at(-1)), dr: beside(shotPose(h.shots.at(-1))) });
  measure();
  panel();
}

// ---- 映像 ----
function video(cv, kind, now) {
  const n = vidPx;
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
    for (let i = 1; i < 3; i++) list.push(...B.pose(P.road(i), [0, 0], q([p0[0] + hi[0] * i, p0[1] + hi[1] * i, 0], r.in), { edge: e0 }));
    if (kind.road === 'goal') list.push(...P.end(true, ...r.end, 0));
    else for (let i = 1; i < 3; i++) list.push(...B.pose(P.road(i), [0, 0], q([p1[0] + ho[0] * i, p1[1] + ho[1] * i, 0], last), { edge: e1 }));
    const goal = kind.road === 'goal',
      c = goal && [r.end[0] + 0.5, r.end[1] + 0.5],
      path = [[a[0] + hi[0] * 2, a[1] + hi[1] * 2, 0], ...pts.map(p => [p[0], p[1], 0]), ...(goal ? [[...c, 0], [c[0] - S2 * 0.75, c[1] - S2 * 0.75, 0], [c[0] - S2 * 3.4, c[1] - S2 * 3.4, 2.65]] : [[b[0] + ho[0] * 2, b[1] + ho[1] * 2, 0]])],
      d = (S.time * PACE) % lengthOf(path),
      w = along(path, d);
    people = [B.person('hero', w.p, w.dir, d, d < 2 ? e0 : goal ? undefined : e1)];
    cam = r.cam;
  } else {
    const s = spaceOf(kind.space),
      q = { at: [0, 0, 0], ang: 0 };
    S.film = true; // 映像には、見せ方のための物を映さない
    list = [...coreItems(s, q), ...extItems(q, { back: 5, up: 4 }).map(it => ({ ...it, edge: undefined }))];
    S.film = false;
    people = walkers(q, { back: 5, up: 4 }, false);
    cam = kind.cam || camOf(s.side, kind.stop);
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
  if (vid++ & 1) return video(cvL, S.shots[S.see], now);
  if (S.open && S.mode === 'turn' && S.clear > 0) return video(cvR, { space: S.open, cam: camNow(spaceOf(S.open)), clear: S.stop ? 1 : S.clear }, now);
  if (S.recv) return video(cvR, S.recv, now);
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
  // 次に届かせたい受け皿
  if (!T.guide) return;
  const used = S.placed.map(p => p.r.join.id),
    t = targets(stage).find(t => !used.includes(t.id));
  if (!t) return;
  const [hx, hy] = HEAD[t.in],
    [x, y] = t.cells[0],
    pulse = 0.5 + 0.5 * Math.sin(S.time * 5),
    top = v.pr([x + 0.5 - hx * 0.7, y + 0.5 - hy * 0.7, t.z + 0.75 + pulse * 0.14]);
  for (const [w, color] of [[7, WHITE], [3, NEXT]]) {
    g.beginPath();
    g.moveTo(top[0] - 8, top[1] - 9);
    g.lineTo(top[0], top[1]);
    g.lineTo(top[0] + 8, top[1] - 9);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.lineJoin = g.lineCap = 'round';
    g.stroke();
  }
}
// ドローンの番号札。色と番号が、映像の枠と同じ
function tags(v, off = [0, 0]) {
  const put = ({ p }, n, color) => {
    const [x, y] = v.pr([p[0] - off[0], p[1] - off[1], p[2] + 0.42]),
      w = n > 9 ? 22 : 17;
    g.fillStyle = WHITE;
    g.beginPath();
    g.roundRect(x - w / 2 - 1.5, y - 17.5, w + 3, 18, 7);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x - w / 2, y - 16, w, 15, 5.5);
    g.fill();
    g.fillStyle = WHITE;
    g.font = '600 11px "Plex Mono",ui-monospace,monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, x, y - 8);
  };
  if (!S.open) put(S.now, S.see + 1, INK);
  if (!S.end) put(S.dr, S.shots.length + 1, NEXT);
}
// 箱庭の壁(当たった所だけ、波のように見える)と、ぶつかった印
function impacts(v) {
  if (S.wall) {
    const { p, dir, t } = S.wall,
      e = dir === 'x' ? [0, 1] : [1, 0],
      at = (a, b) => v.pr([p[0] + e[0] * a, p[1] + e[1] * a, p[2] + 0.4 + b]),
      n = 5,
      st = 0.45;
    g.strokeStyle = NEXT;
    g.lineWidth = 2;
    for (let i = -n; i <= n; i++) for (let j = -n; j < n; j++) for (const flip of [0, 1]) {
      const a = [i * st, j * st],
        b = [i * st, (j + 1) * st],
        r = Math.hypot(i, j + 0.5) / n,
        w = clamp(1 - Math.abs(r - out(t) * 1.1) * 2.4) * (1 - t);
      if (w < 0.03 || r > 1) continue;
      g.globalAlpha = w;
      g.beginPath();
      g.moveTo(...(flip ? at(a[1], a[0]) : at(...a)));
      g.lineTo(...(flip ? at(b[1], b[0]) : at(...b)));
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  if (S.spark) {
    const [x, y] = v.pr([S.spark.p[0], S.spark.p[1], S.spark.p[2] + 0.45]),
      t = S.spark.t;
    g.strokeStyle = NEXT;
    g.lineWidth = 3.5 * (1 - t) + 0.5;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2,
        c = Math.cos(a),
        n = Math.sin(a);
      g.moveTo(x + c * (8 + 16 * t), y + n * (8 + 16 * t));
      g.lineTo(x + c * (14 + 24 * t), y + n * (14 + 24 * t));
    }
    g.stroke();
  }
}
// 回す画面の、撮る範囲。ドローンから出る4本の線と、見る点の所に立つ枠。映像に映るのは、この枠の中
let frameMesh;
function frustum(s, q, dr) {
  if (!T.frame || S.grid < 0.6) return [];
  const c = camNow(s),
    eye = toWorld(c.eye, q),
    tar = toWorld(c.target, q),
    k = clamp((S.grid - 0.6) / 0.4),
    f = tar.map((v, i) => v - eye[i]),
    l = Math.hypot(...f),
    n = f.map(v => v / l),
    r0 = Math.hypot(n[0], n[1]),
    r = [-n[1] / r0, n[0] / r0, 0],
    u = [-r[1] * n[2], r[0] * n[2], r[1] * n[0] - r[0] * n[1]].map(v => -v),
    h = Math.tan((c.fov * D) / 2) * l * k,
    col = S.stop ? NEXT : '#8a857a',
    P4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => tar.map((v, i) => v + r[i] * a * h + u[i] * b * h)),
    w = S.stop ? 0.035 : 0.024;
  const list = P4.flatMap((p, i) => [[p, P4[(i + 1) % 4], w, col], [dr.p, p, 0.011, col]]);
  frameMesh = P.beams(list, frameMesh);
  return [{ mesh: frameMesh }];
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
      dr = { ...S.dr, p: [S.dr.p[0] - s.at[0], S.dr.p[1] - s.at[1], S.dr.p[2]] };
    lastView = shot([...coreItems(s, q), ...extItems(q, S.near)], [...walkers(q, S.near), ...drone(dr), ...frustum(s, q, dr)], S.view, { hex: SMALL.hex, grid: S.grid, key: S.mode === 'turn' && `turn${no}${s.id}${S.mark}` });
    blit(g);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!S.ghost) tags(lastView, s.at);
  } else {
    drawWhole();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.mode === 'whole') {
      g.setTransform(1, 0, 0, 1, 0, 0);
      highlights();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      marks(lastView);
    }
    impacts(lastView);
    tags(lastView);
  }
}

// ---- 操作 ----
function panel() {
  const turn = S.mode === 'turn';
  $('go').disabled = !(turn && S.stop);
  $('undo').disabled = !(turn || (S.mode === 'whole' && S.history.length));
  $('wrapR').classList.toggle('empty', !turn && S.mode !== 'fx');
  $('hintTurn').toggleAttribute('hidden', !turn || S.touched);
  $('cams').classList.toggle('pick', S.focus);
  $('wrapL').querySelector('b').textContent = S.see + 1;
  $('wrapR').querySelector('b').textContent = S.shots.length + 1;
  $('wrapR').querySelector('b').hidden = S.end;
  $('wrapL').classList.toggle('past', S.see < S.shots.length - 1);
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
    S.raw -= nearest(S.raw).off;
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
  if (hit) return enter(hit.s.id);
  // 通った所を押すと、その映像を見返す
  const back = S.shots
    .map((shot, i) => ({ i, d: Math.min(...spots(shot).map(p => Math.hypot(...lastView.pr(p).map((v, j) => v - [x, y][j])))) }))
    .sort((a, b) => a.d - b.d)[0];
  if (back.d < 30) see(back.i);
};
// その映像が撮る所の、マスの真ん中
const spots = ({ road, m }) => (road ? pathPoints(roadOf(road)) : [0, -1].map(x => toWorld([x + 0.5, 0.5, 0], m)));
$('wrapL').onclick = () => { if (S.mode === 'whole') see(S.see ? S.see - 1 : S.shots.length - 1); }; // 左の枠を押すと、1本ずつ前へ
box.addEventListener('pointerup', release);
box.addEventListener('pointercancel', () => (drag = null));
async function back() {
  if (S.mode === 'whole') return undo();
  if (S.mode !== 'turn') return;
  S.last = null;
  await leave();
  S.mode = 'whole';
  panel();
  flyTo(beside(S.now));
}
$('go').onclick = join;
$('undo').onclick = back;
$('again').onclick = () => load(no);

// ---- 調整 ----
const MARKS = 'ABCDE',
  markAs = n => {
    S.mark = n;
    $('mark').firstChild.textContent = n;
  };
$('mark').onclick = () => markAs(MARKS[(MARKS.indexOf(S.mark) + 1) % MARKS.length]);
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
const ask = new URLSearchParams(location.search);
load(ask.get('stage') || 2);
markAs(MARKS.includes(ask.get('mark')) ? ask.get('mark') : 'E');
// 自動の確かめと、撮影のための入口
window.__angle = {
  S,
  T,
  ready: true,
  rate: v => (S.rate = v),
  state: () => ({ mode: S.mode, open: S.open, stop: S.stop, used: S.st.used, d: S.d, hero: S.hero.p, moving: !!S.moving, gone: !!S.hero.gone, shots: S.shots.length, see: S.see, busy: tweens.length, fps: Math.round(fps) }),
  at: id => {
    const [x0, y0, x1, y1] = rectOf(spaceOf(id), lastView),
      r = box.getBoundingClientRect();
    return [r.left + (x0 + x1) / 2, r.top + (y0 + y1) / 2];
  },
  toStop: k => wrap(S.stops.find(s => s.k === k).d - S.raw) / T.turn, // その画角まで、指を何画素動かすか
};
requestAnimationFrame(frame);
