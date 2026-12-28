// 遊べる版の画面。上に箱庭、下に映像の枠2つ(左:最後に繋いだ映像、右:次に繋ぐ候補)、「繋げる」「巻き戻し」(0049)。
// ・決まりの計算は src/rules、ステージを遊べる形に直すのは level.js(どちらも画面なし)。ここは描くことと、操作だけ
// ・動かない部分(道、カメラ空間の奥と手前)は1度だけ絵にして使い回す。毎コマ描くのは、人物・扉・人物より手前に来る壁・映像
// ・まだ扱えないこと:高さのあるステージ、奥の物に手前の物が重なる置き方(0044)
import { FLOOR, WALL, K, C, mix, poly } from '../camera-space/base.js';
import { scene, actor, actorAt, leafOpen } from '../camera-space/scene.js';
import { drawSpace, drawPiece, drawLeaf, project } from '../camera-space/draw-box.js';
import { drawCam } from '../camera-space/draw-cam.js';
import { buildLevel, stateOf } from './level.js';

const $ = id => document.getElementById(id);
const bx = $('box'), g = bx.getContext('2d'), cvL = $('camL'), cvR = $('camR'), bGo = $('go'), bUndo = $('undo'), elDone = $('done'), elMsg = $('msg');
const SLIDE = 520, WALK = 1.1, PAUSE = 1.1, FAST = 3.2;   // 空間が動く時間(ミリ秒)、歩く速さ(マス/秒)、道の端で待つ秒、クリアの通し歩きで道を進む速さの倍率
const CAMVIEW = { ps: .6, fov: 100 };
let L = null, order = [], st = null, cand = null, phase = 'play', phaseT0 = 0, ents = [], walk = null, walkT0 = 0;
let W = 0, H = 0, dpr = 1, s = 20, ox = 0, oy = 0, hex = [], baseDirty = true, grow = null, clock = () => performance.now();
const base = document.createElement('canvas');

// ---- 準備 ----
function setup(stage) {
  L = buildLevel(stage); order = []; cand = null; phase = 'play';
  const mk = (key, kind, opt, cell) => { const at = { x: cell[0], y: cell[1], z: 0 }, o = { ...opt, at, N: L.size, stairMore: false };
    return { key, kind, ref: { x: cell[0], y: cell[1] }, pos: { x: cell[0], y: cell[1] }, slide: null, S: scene(o), SV: scene(o) }; };   // S は箱庭用、SV は映像用(扉の開き具合を別々に持つ)
  ents = [mk('start', 'start', L.start.opt, L.start.cell), ...L.spaces.filter(sp => sp.opt).map(sp => mk(sp.id, 'space', sp.opt, sp.init)), mk('goal', 'goal', L.goal.opt, L.goal.cell)];
  if (L.spaces.some(sp => !sp.opt)) L.problems.push('この見た目の版には、階段の空間の部品が無い(play3d で遊べる)');
  if (L.problems.length) { elMsg.textContent = 'このステージは、まだ遊べません:' + L.problems.join(' / '); elMsg.hidden = false; }
  setState(stateOf(L, order), false); layout();
}
const ent = key => ents.find(e => e.key === key);
const lastEnt = () => order.length ? ent(order[order.length - 1]) : ent('start');
const connected = e => e.kind === 'start' || (e.kind === 'space' && order.includes(e.key)) || (e.kind === 'goal' && (phase === 'clear' || phase === 'done'));

// ---- 大きさと、使い回す絵 ----
function layout() {
  dpr = Math.min(3, window.devicePixelRatio || 1); W = bx.clientWidth; H = bx.clientHeight; const N = L.size, pad = 4;
  for (const cv of [bx, base]) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  s = Math.min((W - pad * 2) / (2 * N * K), (H - pad * 2) / (2 * N)); ox = W / 2; oy = H / 2;
  hex = [[-N, -N], [0, -N], [N, 0], [N, N], [0, N], [-N, 0]].map(p => project(p[0], p[1], 0, s));
  ents.forEach(bake); baseDirty = true;
}
function bake(e) { const B = e.S.box, xs = [], ys = [];
  for (const x of [B.bx0, B.bx1]) for (const y of [B.by0, B.by1]) for (const z of [e.S.o.z, e.S.zt]) { const p = project(x, y, z, s); xs.push(p[0]); ys.push(p[1]); }
  const m = 6, x0 = Math.floor(Math.min(...xs)) - m, y0 = Math.floor(Math.min(...ys)) - m, w = Math.ceil(Math.max(...xs)) + m - x0, h = Math.ceil(Math.max(...ys)) + m - y0;
  e.bb = { x0, y0, w, h }; e.sil = [[B.bx0, B.by0, e.S.zt], [B.bx1, B.by0, e.S.zt], [B.bx1, B.by0, e.S.o.z], [B.bx1, B.by1, e.S.o.z], [B.bx0, B.by1, e.S.o.z], [B.bx0, B.by1, e.S.zt]].map(p => project(...p, s));
  for (const layer of ['back', 'front']) { const cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr); drawSpace(c, s, e.S, null, { layer, cells: false, frontWall: 'edge', now: 0 }); e[layer] = cv; } }
const delta = e => project(e.pos.x - e.ref.x, e.pos.y - e.ref.y, 0, s);
const snap = v => Math.round(v * dpr) / dpr;
function blit(c, e, layer) { const d = delta(e); c.drawImage(e[layer], snap(ox + e.bb.x0 + d[0]) - ox, snap(oy + e.bb.y0 + d[1]) - oy, e[layer].width / dpr, e[layer].height / dpr); }
const hexPath = c => { c.beginPath(); hex.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); };

// 道のマス1つ:床+低い壁。カメラ空間より淡く描く(0038)。まだ繋いでいないカメラ空間から伸びる道は、さらに淡い
function corridor(c, cell) { const k = cell.own === 'hero' ? .34 : .7, col = n => mix(C[n], C.bg, k), top = col('top'), sd = col('side'), sdD = col('sideD'), cap = col('cap');
  const P = (x, y, z) => project(x, y, z, s), box = (b, t, l, r) => {
    poly(c, [P(b.x0, b.y0, b.z1), P(b.x1, b.y0, b.z1), P(b.x1, b.y1, b.z1), P(b.x0, b.y1, b.z1)], t, t, .5);
    poly(c, [P(b.x0, b.y1, b.z1), P(b.x1, b.y1, b.z1), P(b.x1, b.y1, b.z0), P(b.x0, b.y1, b.z0)], l, l, .5);
    poly(c, [P(b.x1, b.y0, b.z1), P(b.x1, b.y1, b.z1), P(b.x1, b.y1, b.z0), P(b.x1, b.y0, b.z0)], r, r, .5); };
  const { x, y, z } = cell, alongY = cell.v[0] === 0, z0 = z + FLOOR, h = .22;
  box({ x0: x, x1: x + 1, y0: y, y1: y + 1, z0: z, z1: z0 }, top, sd, sdD);
  for (const near of [false, true]) box(alongY ? { x0: near ? x + 1 - WALL : x, x1: near ? x + 1 : x + WALL, y0: y, y1: y + 1, z0, z1: z0 + h } : { y0: near ? y + 1 - WALL : y, y1: near ? y + 1 : y + WALL, x0: x, x1: x + 1, z0, z1: z0 + h }, cap, sd, sdD); }

// 透明になっていく道のマス:小さな絵に描いてから、cell.fade の向きへ向かって消す
const scratch = document.createElement('canvas');
function corridorFade(c, cell) { const { x, y, z } = cell, v = cell.fade, top = z + FLOOR + .22, xs = [], ys = [];
  for (const cx of [x, x + 1]) for (const cy of [y, y + 1]) for (const cz of [z, top]) { const p = project(cx, cy, cz, s); xs.push(p[0]); ys.push(p[1]); }
  const x0 = Math.floor(Math.min(...xs)) - 2, y0 = Math.floor(Math.min(...ys)) - 2, w = Math.ceil(Math.max(...xs)) + 2 - x0, h = Math.ceil(Math.max(...ys)) + 2 - y0;
  scratch.width = Math.ceil(w * dpr); scratch.height = Math.ceil(h * dpr); const t = scratch.getContext('2d'); t.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr);
  corridor(t, cell);
  const a = project(x + .5 - v[0] * .5, y + .5 - v[1] * .5, z + FLOOR, s), b = project(x + .5 + v[0] * .5, y + .5 + v[1] * .5, z + FLOOR, s), gr = t.createLinearGradient(a[0], a[1], b[0], b[1]);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.12, 'rgba(0,0,0,1)'); gr.addColorStop(.95, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  t.globalCompositeOperation = 'destination-in'; t.fillStyle = gr; t.fillRect(x0, y0, w, h); t.globalCompositeOperation = 'source-over';
  c.drawImage(scratch, x0, y0, scratch.width / dpr, scratch.height / dpr); }

function rebuild(now) { const c = base.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = C.bg; c.fillRect(0, 0, W, H); c.translate(ox, oy);
  poly(c, hex, '#efeadf', null);
  const items = [], shown = grow ? Math.max(0, (now - grow.t0) / grow.dur) * grow.n : Infinity;
  st.roads.forEach(r => { if (r.fresh != null && r.fresh > shown) return; items.push({ k: r.x + r.y + 1, f: () => (r.fade ? corridorFade : corridor)(c, r) }); });
  ents.forEach(e => items.push({ k: e.pos.x + e.pos.y + 1.0005, f: () => blit(c, e, 'back') }));
  items.sort((a, b) => a.k - b.k).forEach(i => i.f());
  poly(c, hex, null, C.ink, 2); baseDirty = false; }

// ---- 状態 ----
function setState(ns, animate) { const now = clock(), old = new Set(st ? st.roads.filter(r => r.own === 'hero').map(r => r.x + ',' + r.y) : []);
  st = ns; let n = 0; if (animate) st.roads.forEach(r => { if (r.own === 'hero' && !old.has(r.x + ',' + r.y)) r.fresh = ++n; });
  grow = n ? { t0: now + SLIDE * .35, dur: 380 + n * 28, n } : null;
  for (const e of ents) { if (e.kind !== 'space') continue; const to = st.places[e.key];
    if (to[0] !== e.pos.x || to[1] !== e.pos.y) { if (animate) e.slide = { t0: now, from: { ...e.pos }, to: { x: to[0], y: to[1] } }; else { e.pos = { x: to[0], y: to[1] }; e.slide = null; } } }
  walk = buildWalk(false); walkT0 = now; baseDirty = true; ui(); }
function ui() { bGo.disabled = phase !== 'play' || cand == null; bUndo.disabled = phase !== 'play' || !order.length; elDone.hidden = phase !== 'done'; $('ui').hidden = phase === 'done';
  cvL.parentElement.className = 'cam'; cvR.parentElement.className = 'cam' + (cand == null && phase === 'play' ? ' empty' : ''); }
function select(key) { if (phase !== 'play') return; const e = ent(key); if (!e) return;
  if (e.kind === 'space' && !order.includes(key)) cand = key; else if (e.kind === 'goal' && st.goal) cand = 'goal'; else return; ui(); }
function connect() { if (phase !== 'play' || cand == null) return; const now = clock();
  if (cand === 'goal') { if (!st.goal) return; phase = 'clear'; phaseT0 = now; setState(stateOf(L, order, true), true); walk = buildWalk(true); walkT0 = now; videos.last = ent('start'); return; }   // ゴールの映像を繋ぐと、ゴールまでの道が伸びる
  const ns = stateOf(L, order.concat(cand));
  if (!ns.ok) { phase = 'fail'; phaseT0 = now; ui(); return; }
  order.push(cand); cand = ns.goal ? 'goal' : null; setState(ns, true);
  // 人物は、繋ぎ目の少し手前から歩き直す(空間が動き終わる頃に、繋ぎ目を通る)
  const join = walk.marks[walk.marks.length - 3] ?? 0; walkT0 = now + SLIDE - Math.max(0, join - .4) * 1000; }
function undo() { if (phase !== 'play' || !order.length) return; order.pop(); const ns = stateOf(L, order); cand = ns.goal ? 'goal' : null; setState(ns, true); }
function again() { order = []; cand = null; phase = 'play'; setState(stateOf(L, order), false); }

// ---- 人物の道筋(スタートの扉 → 繋いだ空間と道 → 道の端。クリアのときは、ゴールの扉の向こうまで) ----
function buildWalk(clear) { const S0 = ent('start').S, SG = ent('goal').S;
  const t0 = S0.durs[0] + S0.durs[1] + .5 / WALK, segs = [], marks = []; let t = t0;   // スタートの空間の中は、その空間の動き(扉を待つ → 入る → 出口の辺)をそのまま使う
  for (const leg of st.legs) { marks.push(t); const sp = clear && leg.kind === 'road' ? WALK * FAST : WALK;
    for (let i = 1; i < leg.pts.length; i++) { const a = leg.pts[i - 1], b = leg.pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1e-6) continue;
      segs.push({ a, b, len, t, dur: len / sp, dir: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] }); t += len / sp; } }
  const tEnd = t, gIn = 1.2 / WALK, T = clear ? tEnd + (SG.T - gIn) : tEnd + PAUSE;
  const face = (i, d) => { const sg = segs[i], ang = v => Math.atan2(v[1], v[0]), turn = (from, to, w) => { let da = ang(to) - ang(from); while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const a = ang(from) + da * w; return [Math.cos(a), Math.sin(a)]; };
    const nx = segs[i + 1], pv = segs[i - 1];   // 角の前後 0.25 マスで、向きを変える
    if (nx && sg.len - d < .25) return turn(sg.dir, nx.dir, .5 - (sg.len - d) / .5); if (pv && d < .25) return turn(pv.dir, sg.dir, .5 + d / .5); return sg.dir; };
  const at = u => { if (u < 0) return null;
    if (u < t0) { const A = actorAt(S0, u); return A && { x: A.x, y: A.y, z: FLOOR, fx: A.fx, fy: A.fy }; }
    if (u >= tEnd) { if (clear) { const A = actorAt(SG, gIn + u - tEnd); return A && { x: A.x, y: A.y, z: FLOOR, fx: A.fx, fy: A.fy }; }
      const sg = segs[segs.length - 1]; return sg ? { x: sg.b[0], y: sg.b[1], z: FLOOR, fx: sg.dir[0], fy: sg.dir[1] } : null; }
    for (let i = 0; i < segs.length; i++) { const sg = segs[i]; if (u > sg.t + sg.dur) continue; const d = Math.max(0, u - sg.t) / sg.dur * sg.len, f = face(i, d);
      return { x: sg.a[0] + sg.dir[0] * d, y: sg.a[1] + sg.dir[1] * d, z: FLOOR, fx: f[0], fy: f[1] }; }
    return null; };
  return { T, t0, tEnd, gIn, marks, clear, at }; }
const walkU = now => { const u = (now - walkT0) / 1000; return walk.clear ? u : u < 0 ? u : u % walk.T; };
// 人物が、どのカメラ空間の物として描かれるか。奥の壁の向こう(1マスまで)も、その空間の物(壁の後ろに隠れるので)
function ownerOf(w) { for (const e of ents) { const B = e.S.box, dx = e.pos.x - e.ref.x, dy = e.pos.y - e.ref.y, x = w.x - dx, y = w.y - dy;
    if (x > B.bx0 - 1 && x < B.bx1 + .02 && y > B.by0 - 1 && y < B.by1 + .02 && !(x < B.bx0 && y < B.by0)) return e; } return null; }

// ---- 毎コマ ----
function tick(now) { let moving = false;
  for (const e of ents) if (e.slide) { const k = Math.min(1, (now - e.slide.t0) / SLIDE), q = k * k * (3 - 2 * k); e.pos = { x: e.slide.from.x + (e.slide.to.x - e.slide.from.x) * q, y: e.slide.from.y + (e.slide.to.y - e.slide.from.y) * q }; if (k >= 1) { e.pos = e.slide.to; e.slide = null; } moving = true; }
  if (grow) { moving = true; if (now > grow.t0 + grow.dur) { st.roads.forEach(r => delete r.fresh); grow = null; } }
  if (phase === 'clear' && (now - walkT0) / 1000 > walk.T) { phase = 'done'; ui(); }
  if (phase === 'fail' && now - phaseT0 > failPlan().end) { phase = 'play'; ui(); }
  return moving; }
function frame(now) { now = clock();
  if (tick(now) || baseDirty) rebuild(now);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(base, 0, 0, W, H); g.translate(ox, oy);
  const u = walkU(now), w = walk.at(u), owner = w && ownerOf(w), S0 = ent('start').S, SG = ent('goal').S;
  const piece = A => { g.save(); hexPath(g); g.clip(); drawPiece(g, s, A, { ps: CAMVIEW.ps }); g.restore(); };   // 人物は、箱庭の枠の中だけ
  for (const e of ents.slice().sort((a, b) => a.pos.x + a.pos.y - b.pos.x - b.pos.y)) { const S = e.S, B = S.box, dx = e.pos.x - e.ref.x, dy = e.pos.y - e.ref.y, d = delta(e); let A = null, open = 0;
    if (e.kind === 'start') open = leafOpen(S0, u); else if (e.kind === 'goal' && walk.clear) open = leafOpen(SG, walk.gIn + u - walk.tEnd);
    if (owner === e) A = { x: w.x - dx, y: w.y - dy, z: 0, fx: w.fx, fy: w.fy };
    else if (!connected(e) && !e.slide) { A = actor(S, now); if (e.kind === 'goal') open = S.open; }   // まだ繋いでいない空間には、その映像の人物がいる
    const front = A && (A.x >= B.bx1 || A.y >= B.by1), world = A && { ...A, x: A.x + dx, y: A.y + dy, z: S.zf + A.z };
    g.save(); g.translate(d[0], d[1]);
    if (S.leaf && S.leaf.side !== 'l' && S.leaf.side !== 'r') drawLeaf(g, s, S, open);
    g.restore();
    if (A && !front) piece(world);
    if (A) { g.save(); g.translate(d[0], d[1]); drawSpace(g, s, S, A, { layer: 'post', cells: false, now: 0 }); g.restore(); }
    blit(g, e, 'front');
    if (S.leaf && (S.leaf.side === 'l' || S.leaf.side === 'r')) { g.save(); g.translate(d[0], d[1]); drawLeaf(g, s, S, open); g.restore(); }
    if (A && front) piece(world); }
  if (w && !owner) piece(w);
  // 映像の枠と対応する空間に、枠を付ける(左=実線、右=点線)
  const ring = (e, dash) => { if (!e) return; const d = delta(e); g.save(); g.translate(d[0], d[1]); g.setLineDash(dash); poly(g, e.sil, null, C.ink, 2); g.restore(); };
  if (phase === 'play' || phase === 'fail') { ring(lastEnt(), []); ring(cand != null ? ent(cand) : null, [5, 4]); }
  videos(now, u, w);
  requestAnimationFrame(frame); }

// ---- 映像 ----
// 繋がらないとき:左の映像の終わりを流し、続けて右の映像の初めを流す(食い違いを、そのまま見せる)。そのあと、元に戻す
function failPlan() { const a = lastEnt().SV, b = ent(cand).SV, Ta = a.opt.act === 'move' ? 3.09 : a.T, Tb = b.opt.act === 'move' ? 3.09 : b.T;
  const d1 = Ta * .55 * 1000, d2 = Tb * .6 * 1000; return { a, b, d1, d2, end: d1 + d2 + 420 }; }
function blank(cv) { const c = cv.getContext('2d'), w = cv.clientWidth; if (cv.width !== Math.round(w * dpr)) { cv.width = cv.height = Math.round(w * dpr); } c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#ded8ca'; c.fillRect(0, 0, w, w); }
const label = e => 'CAM ' + String(e.kind === 'start' ? 0 : e.kind === 'goal' ? ents.length - 1 : e.key + 1).padStart(2, '0');
function show(cv, e, t) { const A = t == null ? actor(e.SV, clock()) : actor(e.SV, 0, t); drawCam(cv, e.SV, A, clock(), { ...CAMVIEW, label: label(e), open: e.SV.open }); }
function videos(now, u, w) { const left = lastEnt(), right = cand != null ? ent(cand) : null, boxL = cvL.parentElement, boxR = cvR.parentElement;
  if (phase === 'fail') { const p = failPlan(), t = now - phaseT0, first = t < p.d1, shake = t > p.d1 + p.d2;
    show(cvL, left, first ? .45 + .55 * t / p.d1 : 1); show(cvR, right, first ? 0 : Math.min(.6, .6 * (t - p.d1) / p.d2));
    boxL.className = 'cam' + (shake ? ' shake' : first ? '' : ' dim'); boxR.className = 'cam' + (shake ? ' shake' : first ? ' dim' : ''); return; }
  if (phase === 'clear' || phase === 'done') {   // 通しで歩く人物を、その場所のカメラが映す
    const e = (w && ownerOf(w)) || videos.last; videos.last = e; const dx = e.pos.x - e.ref.x, dy = e.pos.y - e.ref.y, S = e.SV;
    const near = w && Math.hypot(w.x - dx - S.rc[0], w.y - dy - S.rc[1]) < 2.4, A = near ? { x: w.x - dx, y: w.y - dy, z: 0, fx: w.fx, fy: w.fy } : null;
    drawCam(cvL, S, A, now, { ...CAMVIEW, label: label(e), open: e.kind === 'start' ? leafOpen(S, u) : e.kind === 'goal' ? leafOpen(S, walk.gIn + u - walk.tEnd) : 0 });
    boxR.className = 'cam off'; return; }
  show(cvL, left); if (right) show(cvR, right); else blank(cvR); }

// ---- 操作 ----
bx.addEventListener('pointerdown', ev => { const r = bx.getBoundingClientRect(), x = ev.clientX - r.left - ox, y = ev.clientY - r.top - oy;
  const inside = (pts, d) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if (((a[1] + d[1] > y) !== (b[1] + d[1] > y)) && x < (b[0] - a[0]) * (y - a[1] - d[1]) / (b[1] - a[1]) + a[0] + d[0]) c = !c; } return c; };
  const hit = ents.filter(e => e.kind !== 'start' && inside(e.sil, delta(e))).sort((a, b) => b.pos.x + b.pos.y - a.pos.x - a.pos.y)[0];
  if (hit) select(hit.key); });
bGo.addEventListener('click', connect); bUndo.addEventListener('click', undo); $('again').addEventListener('click', again);
addEventListener('resize', () => { if (L) layout(); });

const q = new URLSearchParams(location.search), stageNo = (q.get('stage') || '1').padStart(2, '0');
fetch(new URL(`../data/stages/${stageNo}.json`, import.meta.url)).then(r => r.json()).then(stage => { setup(stage); requestAnimationFrame(frame);
  // 確かめ用(tools/check):空間の画面上の場所、今の状態、時計の差し替え
  window.__play = { ready: true, at: key => { const e = ent(key), r = bx.getBoundingClientRect(), d = delta(e), c = project(e.S.rc[0], e.S.rc[1], .5, s); return [r.left + ox + c[0] + d[0], r.top + oy + c[1] + d[1]]; },
    state: () => ({ order: order.slice(), cand, phase, goal: st.goal, problems: L.problems }), select, connect, undo }; });
