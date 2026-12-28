// 画角を探す試作の流れ:全体の画面 → 空間を押す(ドローンが飛んでいく) → ほかが白く消えて近づく → 回して画角を探す → 繋ぐ
//   ドローンは2体。1体は今の映像(左の枠)、もう1体は次の映像(右の枠)を撮る。繋ぐと、次のドローンが「今」になる
//   → 受け皿に届く/箱庭の壁に当たる・向き合ってぶつかる(道ごと崩れ、主人公も落ちて、次の主人公がスタートから来る)
import { createRenderer } from '../../src/bridge/gl.js';
import { rawTex } from '../../src/bridge/texture.js';
import { snow } from '../../src/view/snow.js';
import { V, toneCss } from '../../src/view/play3d/config.js';
import { STAGES } from './stages.js';
import { HEAD, begin, connect, idleExtent, targets } from './rules.js';
import { createBuild, viewOf, perspective, look, camOf, camAt, angleOf, ANG, toWorld, fadeEdge, fadeAll, along, lengthOf, pathPoints, climbIn, climbOut, climbEdge, cellDirs, linksOf, routePoints } from './build.js';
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
  NEXT = '#4a4fb3', // 次の映像の色(枠・番号札・撮る範囲)。箱庭の影と同じ藍
  NEAR = 105, // 押した所からこの近さ(画素)に撮れる場所があれば、ドローンがそれを示す
  LONELY = 7, // 何もしないでいると、ドローンが次の撮れる場所を示しに行くまでの秒数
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
const S = { rate: 1, time: 0, mode: 'fx', mark: 'A' };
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
  Object.assign(S, { st: begin(stage), placed: [], moving: null, rise: null, open: null, focus: false, stop: null, ghost: null, mode: 'whole', shots: [{ road: 'start' }], see: 0, recv: null, end: false, last: null, ext: {}, history: [], extra: null, wall: null, spark: null, hero: null, point: null, lonely: 0, cut: false });
  S.view = wholeView();
  measure();
  setPath([...climbIn(stage.start), ...pathPoints(stage.start)]);
  Object.assign(S, { flow: 5, first: 0, auto: true }); // 主人公の列。先頭が進んだ距離
  S.now = shotPose(S.shots[0]);
  S.dr = centre();
  $('stage').textContent = 'TEST ' + stage.name;
  panel();
}
// 主人公の道筋。L は、できている道の端まで。その先に、消えていく道(1マス)があり、そこから落ちる
function setPath(path) {
  const r = S.placed.length ? S.placed.at(-1).r.join : stage.start,
    goal = r.id === 'goal',
    e = path.at(-1),
    [hx, hy] = HEAD[r.out || r.in];
  S.path = path;
  S.L = lengthOf(path);
  S.way = [...path, ...(goal ? climbOut(stage.goal) : [[e[0] + hx, e[1] + hy, e[2]]])];
  S.fall = lengthOf(S.way); // ここまで歩ける
  S.up = goal;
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
  for (const t of targets(stage)) road(t, t.z > 0); // 高い道は浮かせる。下を、低い道が通れる
  items.push(...P.end(false, ...stage.start.end, stage.start.z), ...P.end(true, ...stage.goal.end, stage.goal.z));
  return items;
}
// 開いている道の端には、1マスだけ延びて消えていく道が付く。繋ぐと、本当の道に替わる
function stubs() {
  const joined = S.placed.map(p => p.r.join.id),
    list = [],
    put = ([x, y], z, dir, side) => {
      const at = [x - side * HEAD[dir][0], y - side * HEAD[dir][1]],
        [ox, oy] = HEAD[dir].map(v => -side * v), // 道から離れる向き
        [i, j] = [at[0] + 0.5 - ox / 2, at[1] + 0.5 - oy / 2]; // 道に付いている側の辺
      list.push(...B.pose(P.cell(linksOf([dir, dir]), at, z > 0), [0, 0], { at: [...at, z], ang: 0 }).map(it => ({ ...it, edge: [i + ox * 0.3, j + oy * 0.3, ox / 0.7, oy / 0.7] })));
    };
  const roads = [stage.start, ...targets(stage)],
    here = joined.at(-1) || 'start';
  for (const r of roads) {
    const id = r.id || 'start';
    if (id !== 'start' && !joined.includes(id) && S.cut !== 'both') put(r.cells[0], r.z, r.in, 1); // 入る側
    if (id !== 'goal' && !(id === here ? S.cut : id === 'start' || joined.includes(id))) put(r.cells.at(-1), r.z, r.out || r.in, -1); // 出る側
  }
  return list;
}
// カメラが撮る所(2マスと塔)。grey は、ドローンが示すまでの色の薄さ
const coreItems = (s, q, { film, grey = 0 } = {}) => [...(S.mark === 'B' && !film ? B.pose(P.turntable(s.side), [0, 0], q) : []), ...[[P.road(0), 0], [P.stair(), -1], [P.tower(s.side), -1]].flatMap(([items, x]) => B.pose(items, [x, 0], q, { grey }))];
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
  const list = [],
    eb = fade && fadeEdge([1, 0.5], 1, back, pale, q),
    eu = fade && fadeEdge([-1, 0.5], -1, up - 1, pale, q),
    dir = [-Math.cos(q.ang * D), -Math.sin(q.ang * D)],
    walked = S.time * PACE; // 箱庭でも映像でも、同じ時刻には同じ所にいる
  for (let x = back + 0.85 - ((((back + 0.85 + walked) % GAP) + GAP) % GAP); x > -up + 0.15; x -= GAP) list.push(B.person('other', toWorld([x, 0.5, Math.max(0, -x)], q), dir, walked - x + 100, fade ? (x > 1 ? eb : x < -1 ? eu : undefined) : undefined));
  return list;
}
// 主人公の列。階段から上がってきて、道の先まで歩き、落ちる。次の主人公が、T.gap マスおきに続く
const lineGap = () => T.gap || S.fall + 3;
const lineAt = i => S.flow - i * lineGap();
function heroes() {
  const list = [];
  for (let i = S.first; ; i++) {
    const s = lineAt(i);
    if (s < 0.1) break;
    const { p, dir } = along(S.way, Math.min(s, S.fall)),
      t = (s - S.fall) / PACE;
    if (t <= 0) list.push({ p, dir, dist: s, walking: true, edge: s < 3 ? climbEdge(stage.start, false) : S.up && s > S.L ? climbEdge(stage.goal, true) : undefined });
    else if (!S.up && t < 1.35) list.push(tumble({ p: [p[0] + dir[0] * Math.min(t, 0.7) * 1.1, p[1] + dir[1] * Math.min(t, 0.7) * 1.1, p[2] + Math.sin(Math.min(1, t / 0.36) * Math.PI) * 0.22], dir, dist: s + t * 4 }, Math.max(0, t - 0.3)));
    else S.first = i + 1;
  }
  return S.hero && !S.hero.gone ? [...list, S.hero] : list;
}
// 落ちる人。t は落ち始めてからの秒数。くるくる回りながら、消えていく
function tumble({ p, dir, dist, who }, t) {
  const a = Math.atan2(dir[1], dir[0]) + t * t * 5;
  return { who, p: [p[0], p[1], p[2] - 5 * t * t], dir: [Math.cos(a), Math.sin(a)], dist, walking: true, edge: fadeAll(p, clamp((t - 0.45) / 0.5)) };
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
// 映像(盤面の道 { road }/繋いだ空間 { space, stop, m 置いた所 })を撮る所。cam があるとき、撮る範囲の枠を出す(飛んでいる間は消える)
function shotPose(shot) {
  let { eye, target, fov } = shot.road ? roadOf(shot.road).cam : camOf(spaceOf(shot.space).side, shot.stop);
  if (shot.road) [eye, target] = [eye, target].map(p => [p[0], p[1], p[2] + roadOf(shot.road).z]);
  else [eye, target] = [eye, target].map(p => toWorld(p, shot.m));
  const p = mix(target, eye, shot.road ? 0.6 : 0.4);
  if (shot.road) [p[0], p[2]] = [p[0] + 0.9, p[2] + 0.4]; // 歩く人にかぶらないよう、画面の右下へ寄せる
  return { p, a: Math.atan2(eye[1] - target[1], eye[0] - target[0]) / D, cam: { eye, target, fov } };
}
// 次を撮るドローンは、選ぶ空間が決まるまで、画面の真ん中に浮かんで待つ
const centre = () => ({ p: onScreen(W / 2, H * 0.5), a: HOME });
// 画面の点 → その点に見える、高さ 1.2 の所
function onScreen(x, y) {
  const v = viewOf(wholeView(), W, H),
    z = 1.2,
    [o, a, b] = [[0, 0, z], [1, 0, z], [0, 1, z]].map(v.pr),
    [ax, ay, bx, by] = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]],
    det = ax * by - ay * bx;
  return [((x - o[0]) * by - (y - o[1]) * bx) / det, ((y - o[1]) * ax - (x - o[0]) * ay) / det, z];
}
const sidePose = at => ({ p: [at[0] + 0.5 + Math.cos(HOME * D) * 1.2, at[1] + 0.5 + Math.sin(HOME * D) * 1.2, (at[2] || 0) + 1.3], a: HOME });
const stopsOf = s => s.stops.map(k => ({ k, d: angleOf(s.side, k, ANG[s.dir]) }));
const camNow = s => (S.stop && S.mode === 'turn' ? camOf(s.side, S.stop) : camAt(s.side, S.stops, S.d, ANG[s.dir]));
// 全体の画面で、その空間を示すときの場所。回し始める前の画角と同じ
const pointPose = s => { const cam = camAt(s.side, stopsOf(s), HOME, ANG[s.dir]), q = poseOf(s); return { ...shootPose(s, cam, HOME), cam: { eye: toWorld(cam.eye, q), target: toWorld(cam.target, q), fov: cam.fov } }; };
function shootPose(s, c = camNow(s), d = S.d) {
  const
    v = c.eye.map((e, i) => e - c.target[i]),
    l = Math.hypot(...v);
  return { p: toWorld(c.target.map((t, i) => t + (v[i] / l) * FAR), poseOf(s)), a: d };
}
const fly = (who, to, sec = T.zoom) => { const from = S[who]; return tween(sec, k => { S[who] = mixPose(from, to, k); S[who].p[2] += Math.sin(k * Math.PI) * 0.5; if (k === 1) S[who] = to; }); },
  flyTo = (to, sec) => fly('dr', to, sec);
const poseOf = s => ({ at: [...s.at, 0], ang: ANG[s.dir] });
const extOf = s => ({ ...S.ext[s.id], grey: 0.5, pale: T.pale });
const dull = s => (S.mark === 'A' && S.point !== s.id ? 0.55 : 0); // A では、ドローンが示すまで、色が薄い
function wholeItems(except) {
  const solid = [...board, ...stubs()],
    people = [];
  for (const p of S.placed) solid.push(...placedItems(p));
  for (const s of idle()) {
    if (s.id === except || (S.moving && S.moving.space.id === s.id)) continue;
    const q = poseOf(s);
    if (S.rise && S.rise.id === s.id) q.at[2] = S.rise.z;
    solid.push(...coreItems(s, q, { grey: dull(s) }), ...extItems(q, extOf(s)));
    people.push(...walkers(q, extOf(s)));
  }
  const m = S.moving;
  if (m) solid.push(...placedItems(m));
  if (m && m.idle > 0) {
    const e = extOf(m.space);
    solid.push(...extItems(m, { ...e, back: e.back * m.idle, up: Math.max(1, e.up * m.idle) }));
  }
  for (const h of [...heroes(), S.extra]) if (h) people.push(B.person(h.who || 'hero', h.p, h.dir, h.walking ? h.dist : null, h.edge));
  const next = !except && !S.end; // ゴールに着いたら、次を撮るドローンはもういない
  solid.push(...frame(0, S.now, INK), ...(next ? frame(1, S.dr, NEXT) : []));
  people.push(...drone(S.now), ...(next ? drone(S.dr) : []));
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
  const key = [no, W, H, dpr, S.st.used, S.placed.length, S.cut, T.reach, T.pale, T.grid, T.frame, S.mark, S.point, S.now.cam?.eye, S.dr.cam?.eye].join(),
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
  S.point = id;
  S.stops = stopsOf(s);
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
    to = pointPose(s);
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
  S.dr = to;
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

// 主人公の列を、dist マス進める
const march = (dist, speed) => { const f = S.flow; S.auto = false; return tween(dist / speed, k => { S.flow = f + dist * k; }, k => k); };
// sec 秒後に道の端へ着く主人公を選び、列の速さを合わせる。いつもの速さに、いちばん近い人にする
function lead(sec) {
  const gap = lineGap(),
    want = S.L - PACE * sec;
  let i = Math.max(S.first, Math.round((S.flow - want) / gap));
  while (lineAt(i) > S.L - 0.3) i++;
  S.lead = i;
  const dist = S.L - lineAt(i);
  return march(dist, dist / sec);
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
  const rise = 0.09 * grow.length + 0.45,
    arrive = lead(T.zoom + T.white + 0.25 + T.land + rise); // 道ができるときに、ちょうど主人公が端へ着く
  await leave();
  S.moving = m;
  await tween(0.25, k => { m.idle = 1 - k; });
  S.cut = 'out';
  flyTo(sidePose([to.at[0], to.at[1], r.entry[2] + 1.2]), T.land); // 人にかぶらないよう、少し上から見守る
  await tween(T.land, k => { m.at = mix(from.at, to.at, k); m.at[2] += Math.sin(k * Math.PI) * 0.9; m.ang = lerp(from.ang, to.ang, k); });
  m.ang = turn;
  // 想像した続きが、手前から順に本当になる。隠れていた階段は沈む
  S.point = null;
  S.cut = r.ok ? 'both' : 'out';
  await tween(rise, k => {
    grow.forEach((o, i) => spring(o, k * rise - i * 0.09));
    if (!r.up) stair.dz = -3.4 * clamp((k * rise) / 0.5) ** 2;
  }, k => k);
  if (!r.up) stair.dz = null;
  await arrive;
  if (!r.ok) {
    // この主人公だけ、列から離れて進む
    const a = along(S.path, S.L);
    S.hero = { p: a.p, dir: a.dir, dist: S.L, walking: true };
    S.first = S.lead + 1;
    S.auto = true;
  }
  if (r.mirror) await meet(m);
  else {
    const pts = routePoints({ ...r, route });
    if (r.ok) {
      const more = [...pts, ...pathPoints(r.join).slice(1)];
      S.history.push({ st: S.st, placed: [...S.placed], shots: S.shots, path: S.path });
      S.placed.push(m);
      S.moving = null;
      S.st = r.next;
      const from = S.L;
      setPath([...S.path, ...more.slice(1)]);
      S.cut = false;
      measure();
      S.shots = [...S.shots, { space: id, stop, m }];
      see(S.shots.length - 1);
      // 受け皿も1本の映像。次のドローンが先に着いて待ち、右の枠に映す
      const road = { road: r.join.id };
      S.recv = road;
      flash();
      panel();
      flyTo(shotPose(road), 0.9);
      await march(S.L - from, T.walk);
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
      S.auto = true;
      S.lonely = 0;
      flyTo(centre());
      S.mode = 'whole';
      return panel();
    }
    await walkHero(pts, T.walk * 1.4);
    hitWall(pts.at(-1), r.dir);
  }
  await collapse(m, S.hero.p);
  // 空間は元の場所へ戻り、次の主人公がスタートから来る
  S.moving = null;
  S.cut = false;
  S.rise = { id, z: -3 };
  S.point = id;
  flyTo(pointPose(s), 0.6);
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
    people = [S.hero, S.extra].filter(Boolean).map(h => ({ h, from: { ...h } }));
  await tween(T.fall, k => {
    for (const { o, d } of list) { const q = clamp((k - (d / far) * 0.45) / 0.55); o.dz = q >= 1 ? null : -5 * q * q; }
    for (const { h, from } of people) Object.assign(h, tumble({ ...from, dist: from.dist + k * T.fall * 6 }, Math.max(0, k * T.fall - 0.08)), { gone: k > 0.96 });
  }, k => k);
  S.extra = S.hero = null;
}
async function clear() {
  await march(2.6, 1.8);
  S.auto = true; // 後の人も、同じ道を続いて渡っていく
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
  Object.assign(S, { st: h.st, placed: h.placed, shots: h.shots, see: h.shots.length - 1, now: shotPose(h.shots.at(-1)), dr: centre(), point: null, lonely: 0, auto: true, cut: false });
  setPath(h.path);
  while (lineAt(S.first) > S.L) S.first++; // 消えた道の上にいた主人公は、列から外す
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
      dirs = cellDirs(r),
      hi = r.in === 'x' ? [1, 0] : [0, 1],
      last = dirs.at(-1)[1],
      ho = last === 'x' ? [-1, 0] : [0, -1],
      q = (at, dir) => ({ at, ang: ANG[dir] });
    const p0 = r.cells[0],
      p1 = r.cells.at(-1);
    list = r.cells.flatMap((cell, i) => B.pose(P.cell(linksOf(dirs[i]), cell), [0, 0], { at: [...cell, 0], ang: 0 }));
    if (kind.road === 'start') list.push(...P.end(false, ...r.end, 0));
    else for (let i = 1; i < 3; i++) list.push(...B.pose(P.road(i), [0, 0], q([p0[0] + hi[0] * i, p0[1] + hi[1] * i, 0], r.in)));
    if (kind.road === 'goal') list.push(...P.end(true, ...r.end, 0));
    else list.push(...B.pose(P.road(1), [0, 0], q([p1[0] + ho[0], p1[1] + ho[1], 0], last)));
    // 箱庭にいる主人公を、そのまま撮る
    people = heroes().map(h => B.person('hero', [h.p[0], h.p[1], h.p[2] - r.z], h.dir, h.walking ? h.dist : null));
    cam = r.cam;
  } else {
    const s = spaceOf(kind.space),
      q = { at: [0, 0, 0], ang: 0 };
    if (kind.m) {
      // 繋いだ後の空間は、箱庭でそこを通る主人公を、そのまま撮る
      const back = { at: [0, 0, 0], ang: -kind.m.ang },
        [c, n] = [Math.cos(back.ang * D), Math.sin(back.ang * D)],
        local = p => { const u = p[0] - kind.m.at[0] - 0.5, v = p[1] - kind.m.at[1] - 0.5; return [0.5 + u * c - v * n, 0.5 + u * n + v * c, p[2] - kind.m.at[2]]; };
      list = placedItems({ ...kind.m, at: [0, 0, 0], ang: 0 });
      list.push(...B.pose(P.road(1), [1, 0], q));
      people = heroes().map(h => B.person('hero', local(h.p), [h.dir[0] * c - h.dir[1] * n, h.dir[0] * n + h.dir[1] * c], h.dist));
    } else {
      list = [...coreItems(s, q, { film: true }), ...extItems(q, { back: 5, up: 4 }).map(it => ({ ...it, edge: undefined }))];
      people = walkers(q, { back: 5, up: 4 }, false);
    }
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
  if (S.point && S.mode === 'whole') { const s = spaceOf(S.point); return video(cvR, { space: s.id, cam: camAt(s.side, stopsOf(s), HOME, ANG[s.dir]), clear: 0.6 }, now); } // 示している所が、砂嵐の向こうに少し見える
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
    g.strokeStyle = INK;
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
const frames = [];
function frame(n, { p, cam }, col, k = 1, w = 0.028) {
  if (!T.frame || !cam || k <= 0) return [];
  const { eye, target: tar, fov } = cam,
    key = [p, eye, tar, fov, col, k, w].join(),
    old = frames[n] || {};
  if (old.key !== key) {
    const f = tar.map((v, i) => v - eye[i]),
      l = Math.hypot(...f),
      d = f.map(v => v / l),
      r0 = Math.hypot(d[0], d[1]),
      r = [-d[1] / r0, d[0] / r0, 0],
      u = [r[1] * d[2], -r[0] * d[2], r[0] * d[1] - r[1] * d[0]],
      h = Math.tan((fov * D) / 2) * l * k,
      P4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => tar.map((v, i) => v + r[i] * a * h + u[i] * b * h));
    frames[n] = { key, mesh: P.beams(P4.flatMap((q, i) => [[q, P4[(i + 1) % 4], w, col], [p, q, 0.011, col]]), old.mesh) };
  }
  return [{ mesh: frames[n].mesh }];
}
// 回す画面の枠
function turnFrame(s, q, dr) {
  const c = camNow(s);
  return frame(2, { p: dr.p, cam: { eye: toWorld(c.eye, q), target: toWorld(c.target, q), fov: c.fov } }, S.stop ? NEXT : '#8a857a', clamp((S.grid - 0.6) / 0.4), S.stop ? 0.035 : 0.024);
}

// ---- 毎コマ ----
let last = 0,
  fps = 60,
  lowT = 0,
  lastView;
function tick(now) {
  requestAnimationFrame(tick);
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
  if (S.auto) S.flow += PACE * dt;
  if (S.mode === 'turn') turning(dt);
  if (S.mode === 'whole' && T.guide && !S.point && idle().length && (S.lonely += dt) > LONELY) point(stage.hint.find(id => !S.st.used.includes(id)));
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
    lastView = shot([...coreItems(s, q), ...extItems(q, S.near)], [...walkers(q, S.near), ...drone(dr), ...turnFrame(s, q, dr)], S.view, { hex: SMALL.hex, grid: S.grid, key: S.mode === 'turn' && `turn${no}${s.id}${S.mark}` });
    blit(g);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!S.ghost) tags(lastView, s.at);
  } else {
    drawWhole();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  const list = idle()
      .map(s => {
        const [x0, y0, x1, y1] = rectOf(s, lastView);
        return { id: s.id, in: x > x0 - 6 && x < x1 + 6 && y > y0 - 6 && y < y1 + 6, d: Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) };
      })
      .sort((a, b) => a.d - b.d),
    hit = list.find(h => h.in),
    near = hit || (list[0]?.d < NEAR ? list[0] : null);
  if (hit || (near && near.id === S.point)) return enter(near.id); // 撮れる場所を押すと、そのまま近づく。示している所は、近くを押してもよい
  if (near) return point(near.id);
  S.point = null;
  S.lonely = 0;
  flyTo({ p: onScreen(x, y), a: HOME }, 0.6);
};
// ドローンが、撮れる場所へ飛んで示す。着くと、撮る範囲の枠が出て、空間が小さく跳ねる
async function point(id) {
  if (S.point === id) return;
  S.point = id;
  await flyTo(pointPose(spaceOf(id)), 0.7);
  if (S.point !== id || S.mode !== 'whole') return;
  flash();
  S.rise = { id, z: 0 };
  await tween(0.32, k => { if (S.rise) S.rise.z = Math.sin(k * Math.PI) * 0.28; }, k => k);
  S.rise = null;
}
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
}
$('go').onclick = join;
$('undo').onclick = back;
$('again').onclick = () => load(no);

// ---- 調整 ----
// 撮れる場所の見せ方。A ドローンが示すまで色が薄い/B いつも回り舞台に載っている
const MARKS = 'AB',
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
markAs(MARKS.includes(ask.get('mark')) ? ask.get('mark') : 'A');
// 自動の確かめと、撮影のための入口
window.__angle = {
  S,
  T,
  ready: true,
  rate: v => (S.rate = v),
  state: () => ({ mode: S.mode, open: S.open, stop: S.stop, used: S.st.used, d: S.d, moving: !!S.moving, point: S.point, gone: !!S.hero, shots: S.shots.length, see: S.see, busy: tweens.length, fps: Math.round(fps) }),
  at: id => {
    const [x0, y0, x1, y1] = rectOf(spaceOf(id), lastView),
      r = box.getBoundingClientRect();
    return [r.left + (x0 + x1) / 2, r.top + (y0 + y1) / 2];
  },
  toStop: k => wrap(S.stops.find(s => s.k === k).d - S.raw) / T.turn, // その画角まで、指を何画素動かすか
};
requestAnimationFrame(tick);
