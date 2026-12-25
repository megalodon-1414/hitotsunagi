// 主人公のモデルを確かめるページ。形と動きは src/character/hero.js、描くのは遊べる版と同じ src/bridge(見た目の値も game3d.js の写し)
import { K } from '../../src/camera-space/base.js';
import { THEMES, build } from '../../src/bridge/rule.js';
import { rawTex } from '../../src/bridge/texture.js';
import { SUN } from '../../src/bridge/paint.js';
import { meshOf } from '../../src/bridge/mesh.js';
import { createRenderer, orthoVP, perspVP } from '../../src/bridge/gl.js';
import { heroParts, heroPose, heroBake, heroWalkFrames, walkPhase, walkFrame, climbPhase, heroJump, heroLand, JUMP_T, LAND_T, STEP, OTHER } from '../../src/character/hero.js';

const $ = id => document.getElementById(id), rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16)/255), BG = '#e2e5ff', LG = 14, WALK = 1.1, NF = 16;
const S = { act:'walk', view:'turn', eye:'ring', head:'sketch', sole:'none', h:.75 };
const glc = document.createElement('canvas'); let R, parts, M = {}, scene = '', stX = 0, stS = -1.7, yaw = 2.2, pitch = .22, amp = 1, lookA = 0, dist = 0, prev = 0, freeze = null;
const LOOK = { strength:[.5, .5], texScale:[1.5, 1.5], bump:.35, shadow:.46, shadowCol:rgb('#006e73'), shadowWalk:.2, soft:2.3, grain:.08, grainSize:1, grainDark:.2, cell:{ mode:6, strength:.5, color:rgb('#8a8f96'), len:.34 }, bg:rgb(BG), leg:[.5, 2.5, .9] };

// 歩く道:ひと回りできる四角。角は丸く曲がる
const CELLS = [[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1]], RC = .22, SIDE = 2-2*RC, ARC = RC*Math.PI/2, LOOP = 4*(SIDE+ARC);
function path(d) { d = ((d%LOOP)+LOOP)%LOOP; const i = Math.floor(d/(SIDE+ARC)), k = d-i*(SIDE+ARC), cs = [[.5,.5],[2.5,.5],[2.5,2.5],[.5,2.5]], a = i*Math.PI/2, f = [Math.cos(a), Math.sin(a)], r = [-f[1], f[0]], p0 = cs[i];
  if (k < SIDE) return { x:p0[0]+f[0]*(RC+k), y:p0[1]+f[1]*(RC+k), a }; const b = (k-SIDE)/RC, u = RC+SIDE+Math.sin(b)*RC, v = (1-Math.cos(b))*RC; return { x:p0[0]+f[0]*u+r[0]*v, y:p0[1]+f[1]*u+r[1]*v, a:a+b }; }

function rebuild() { parts = heroParts({ eye:S.eye, head:S.head, sole:S.sole }); M.other = heroWalkFrames({ ...OTHER, eye:S.eye, head:S.head, sole:S.sole }, S.h, NF).map((d, i) => R.mesh(d, M.other && M.other[i])); $('hv').textContent = S.h.toFixed(2)+' マス'; M.stairB = R.mesh(stairBig(), M.stairB); }
// ---- 階段 ---- ゲームと同じ形:1マスに8段、1マスで高さ1上がる。−x の向きへ登る。段の始まりは x=2
const NS = 8, RUN = 1/NS, SQ = Math.SQRT1_2, smooth = t => { t = Math.min(1, Math.max(0, t)); return t*t*(3-2*t); };
const box = (o, b, top, sideA, sideB) => { const q = (pts, n, c) => { for (const i of [0,1,2,0,2,3]) o.push(...pts[i], ...n, ...c, 0, 0, 5); }, { x0, x1, y0, y1, z0, z1 } = b;
  q([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], [0,0,1], top); q([[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1]], [-1,0,0], sideA); q([[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]], [1,0,0], sideA); q([[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]], [0,-1,0], sideB); q([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]], [0,1,0], sideB); };
// 大きい絵の階段(背の高さを 1 とした大きさ。+x へ登る)。人物をその場に置いたまま、階段の方を流す
function stairBig() { const o = [], r = RUN/S.h; for (let i = -9; i < 9; i++) box(o, { x0:i*r, x1:(i+1)*r, y0:-.42, y1:.42, z0:(i-3)*r, z1:(i+1)*r }, rgb('#ffffff'), rgb('#d9a08c'), rgb('#ecaf99')); return new Float32Array(o); }
// 箱庭と映像の階段:下の道 → 階段 → 上の道
function stairScene() { const tag = a => a.map(it => ({ ...it, theme:'arch', seed:0 })), cells = xs => xs.map(x => ({ x, y:0 })), rt = .0625, rh = .1875, st = [];
  for (let i = 0; i < NS; i++) { const x0 = 2-(i+1)*RUN, x1 = 2-i*RUN, z1 = LG+(i+1)*RUN; st.push({ kind:'box', part:'deck', b:{ x0, x1, y0:0, y1:1, z0:LG-.01, z1 } }); for (const y0 of [0, 1-rt]) st.push({ kind:'box', part:'rail', b:{ x0, x1, y0, y1:y0+rt, z0:z1, z1:z1+rh } }); }
  return meshOf([...tag(build({ theme:'arch', H:LG, cells:cells([1, 2, 3, 4]), axis:'x' }, { period:2 })), ...tag(build({ theme:'arch', H:LG+1, cells:cells([-1, 0]), axis:'x' }, { period:2 })), ...tag(st)], { chips:1 }); }
const surf = s => s < 0 ? 0 : s >= 1 ? 1 : (Math.floor(s*NS+1e-9)+1)*RUN, rootZ = s => Math.min(1, Math.max(0, s+RUN/2));   // 床の高さ(段々)と、人物を置く高さ(段の真ん中を結んだ線)
function useScene(k) { if (scene === k) return; scene = k; if (k === 'ring') { R.setLight([1.5, 1.5, -2], 6); R.shadow([{ mesh:M.bridge, off:[0, 0, -LG] }]); } else { R.setLight([1.5, .5, -2], 7); R.shadow([{ mesh:M[k], off:[0, 0, -LG] }]); sim = null; } }
// ---- 跳ぶ・落ちる ---- 歩く → 跳ぶ(ため → 宙)→ 着地 → 歩く / 歩く → 端で小さく跳ぶ → 着地するマスの真ん中の真上まで行く → まっすぐ落ちる → 着地 → 歩く。−x の向きへ進む
const roadScene = chunks => meshOf(chunks.flatMap(([xs, z]) => build({ theme:'arch', H:LG+z, cells:xs.map(x => ({ x, y:0 })), axis:'x' }, { period:2 })).map(it => ({ ...it, theme:'arch', seed:0 })), { chips:1 });
const GRAV = 7, JUMP_V = 2.5, JUMP_VX = 1.9, HOP_V = 1.98, HOP_TO = 2.5, X0 = 4.75, lvl = (k, x) => k === 'drop' && x >= 3 ? 1 : 0;   // 重さ、跳び上がる速さ、宙での進む速さ(マス/秒)、落ちる前の小さな跳びの速さ(高さ約 0.28 マス)、着地するマスの真ん中
let sim = null;
function simStep(k, dt) { const h = S.h; if (!sim || sim.k !== k) sim = { k, mode:'walk', tm:0, x:X0, z:lvl(k, X0), vz:0, ph:0, camZ:lvl(k, X0), o:{} };
  const m = sim; m.tm += dt; let sp = 0, o = { amp:1 };
  if (m.mode === 'walk') { sp = 1; if (m.x < (k === 'jump' ? 3.3 : 3.22) && m.x > 3.05 && m.mode === 'walk') { m.mode = 'pre'; m.tm = 0; } else if (m.x < -.75) { sim = null; return simStep(k, 0); } }
  else if (m.mode === 'pre') { o = heroJump(m.tm); sp = o.speed; if (m.tm >= JUMP_T) { m.mode = 'air'; m.tm = 0; m.vz = k === 'jump' ? JUMP_V : HOP_V; m.xa = m.x; } }
  if (m.mode === 'air') { const a = smooth(m.tm/.07); m.vz -= GRAV*dt; m.z += m.vz*dt; o = { crouch:1-a, air:a, vz:Math.max(-1, Math.min(1, m.vz/1.6)), amp:0 };
    if (k === 'jump') m.x -= JUMP_VX*dt; else { const u = Math.min(1, m.tm/(HOP_V/GRAV)); m.x = m.xa-(m.xa-HOP_TO)*(1-(1-u)*(1-u)); }   // 落ちる:跳びのてっぺんで、ちょうどマスの真ん中の真上に着く(横の動きは、そこで止まる)。あとは、まっすぐ落ちる
    const gz = lvl(k, m.x), over = k === 'jump' && m.x < 3 && m.x > 2; if (m.vz < 0 && m.z <= gz && !over) { m.z = gz; m.mode = 'land'; m.tm = 0; } }
  else if (m.mode === 'land') { o = heroLand(m.tm); sp = o.speed; if (m.tm >= LAND_T) m.mode = 'walk'; }
  m.x -= WALK*sp*dt; m.ph += WALK*sp*dt/(STEP*h); m.o = o; m.camZ += ((m.mode === 'air' && k === 'jump' ? m.camZ : m.z)-m.camZ)*Math.min(1, dt*5); return m; }
function drawChain(k, t, dt) { const h = S.h, m = simStep(k, dt), O = [0, 0, -LG], land = [{ mesh:M[k], off:O, texO:O }], me = [{ mesh:M.me, off:[m.x, .5, m.z], rot:[-1, 0] }];
  M.me = R.mesh(heroBake(parts, heroPose({ phase:m.ph-Math.floor(m.ph), t, ...m.o }), h), M.me);
  // 大きい絵:人物を追う(横だけ。跳ぶ高さは追わない)
  shoot('big', [...land, ...me], (W, H) => { const D = 3.1*Math.max(1, .95*H/W*.8)*h, c = Math.cos(pitch), tg = [m.x, .5, m.camZ+(m.z-m.camZ)*.5+.5*h]; return { vp:perspVP([tg[0]+Math.cos(yaw)*c*D, tg[1]+Math.sin(yaw)*c*D, tg[2]+Math.sin(pitch)*D], tg, 24, W/H, .1, 60, true) }; });
  shoot('box', [land, me], (W, H) => { const sc = Math.min(W/(7.3*K), H/5.6); return { vp:orthoVP(sc, W/2-1.3*sc, 2.1*sc, W, H) }; });
  const cam = k === 'jump' ? { eye:[3.6, 3.1, 1.7], tg:[2.45, .5, .35], clip:[1.2, 3.8, 0, 1] } : { eye:[1.5, 3.2, 1.9], tg:[2.7, .5, .6], clip:[1.6, 4, 0, 1] };
  shoot('cam', [...land, ...me], (W, H) => ({ vp:perspVP(cam.eye, cam.tg, 52, W/H, .1, 60, true), clear:[1,1,1,1], clip:cam.clip, fade:.9, look:{ ...LOOK, bg:[1,1,1] } })); }
function drawStairs(t, dt) { const h = S.h, runH = RUN/h;
  // 大きい絵:登り続ける。速さは、斜めに進む速さが歩きと同じ
  stX += dt*WALK*SQ; const XH = stX/h, n = Math.floor(XH/runH), pose = heroPose({ phase:climbPhase(stX, RUN), t, climb:1, run:runH, ground:dx => (Math.floor((XH+dx)/runH+1e-9)+1)*runH-(XH+runH/2) });
  M.big = R.mesh(heroBake(parts, pose, 1), M.big);
  shoot('big', [{ mesh:M.stairB, off:[-(XH-n*runH), 0, -(XH-n*runH)-runH/2] }, { mesh:M.big }], (W, H) => { const D = 3.1*Math.max(1, .95*H/W*.8), c = Math.cos(pitch); return { vp:perspVP([Math.cos(yaw)*c*D, Math.sin(yaw)*c*D, .5+Math.sin(pitch)*D], [0, 0, .5], 24, W/H, .1, 60, true), look:{ ...LOOK, shadow:0, shadowWalk:0 } }; });
  // 箱庭と映像:歩いてきて、登って、歩いていく
  const on = stS >= 0 && stS < 1; stS += dt*WALK*(on ? SQ : 1); if (stS > 2.6) stS = -1.9; const s = stS, cl = smooth((s+.1)/.16)*(1-smooth((s-.9)/.16)), per = STEP*h, ph = s < 0 ? climbPhase(0, RUN)+s/per : s <= 1 ? climbPhase(s, RUN) : climbPhase(1, RUN)+(s-1)/per, z = rootZ(s);
  M.me = R.mesh(heroBake(parts, heroPose({ phase:ph-Math.floor(ph), t, climb:cl, run:runH, ground:dx => (surf(s+dx*h)-z)/h }), h), M.me);
  const O = [0, 0, -LG], land = [{ mesh:M.stairs, off:O, texO:O }], me = [{ mesh:M.me, off:[2-s, .5, z], rot:[-1, 0] }];
  shoot('box', [land, me], (W, H) => { const sc = Math.min(W/(7.3*K), H/5.6); return { vp:orthoVP(sc, W/2-1.3*sc, 2.1*sc, W, H) }; });
  shoot('cam', [...land, ...me], (W, H) => ({ vp:perspVP([2.75, 2.15, 1.55], [1.45, .5, .62], 52, W/H, .1, 60, true), clear:[1,1,1,1], clip:[1, 2, 0, 1], fade:.9, look:{ ...LOOK, bg:[1,1,1] } })); }

function sync() { for (const row of document.querySelectorAll('[data-k]')) for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', S[row.dataset.k] === b.dataset.v); }
for (const row of document.querySelectorAll('[data-k]')) row.addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; const k = row.dataset.k; S[k] = v; sync(); if (k === 'eye' || k === 'head' || k === 'sole') rebuild(); if (k === 'view') { pitch = v === 'top' ? 1.5 : .12; if (v === 'turn') pitch = .22; else yaw = { front:0, side:Math.PI/2, back:Math.PI, top:0 }[v]; } });
$('h').value = S.h; $('h').addEventListener('input', e => { S.h = +e.target.value; rebuild(); });
{ let p = null; const c = $('big'); c.addEventListener('pointerdown', e => { p = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (!p) return; if (S.view) { S.view = ''; sync(); } yaw += (e.clientX-p[0])*.011; pitch = Math.min(1.5, Math.max(-.1, pitch+(e.clientY-p[1])*.008)); p = [e.clientX, e.clientY]; }); for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => p = null); }

function shoot(id, list, f) { const c = $(id), d = Math.min(devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight, w = Math.round(W*d), h = Math.round(H*d); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); } const o = f(W, H), x = c.getContext('2d'); (Array.isArray(list[0]) ? list : [list]).forEach((l, i) => R.draw(l, { viewport:[0, 0, w, h], clear:[...LOOK.bg, 1], look:LOOK, ...o, keep:i > 0 })); x.drawImage(glc, 0, glc.height-h, w, h, 0, 0, w, h); }

function frame(now) { const dt = Math.min(.1, (now-prev)/1000 || 0); prev = now; draw(now/1000, dt); if (!freeze) requestAnimationFrame(frame); }
function draw(t, dt) { const sc = ['stairs', 'jump', 'drop'].includes(S.act) ? S.act : 'ring'; useScene(sc); if (sc !== 'ring') { if (S.view === 'turn' && !matchMedia('(prefers-reduced-motion:reduce)').matches) yaw += dt*.6; amp = 1; return sc === 'stairs' ? drawStairs(t, dt) : drawChain(sc, t, dt); }
  const go = S.act === 'stand' ? 0 : 1; amp += (go-amp)*Math.min(1, dt*7); if (Math.abs(go-amp) < .01) amp = go; dist += dt*WALK*amp; const wantLook = S.act === 'look' && (t%4) > 1 && (t%4) < 3 ? .95 : 0; lookA += (wantLook-lookA)*Math.min(1, dt*8);
  if (S.view === 'turn' && !matchMedia('(prefers-reduced-motion:reduce)').matches) yaw += dt*.6;
  const pose = heroPose({ phase:walkPhase(dist, S.h), amp, t, look:lookA }); M.big = R.mesh(heroBake(parts, pose, 1), M.big); M.me = R.mesh(heroBake(parts, pose, S.h), M.me);
  // 大きい絵:主人公のまわりを見る人が回る
  shoot('big', [{ mesh:M.disc }, { mesh:M.big }], (W, H) => { const D = 3.1*Math.max(1, .95*H/W*.8), c = Math.cos(pitch); return { vp:perspVP([Math.cos(yaw)*c*D, Math.sin(yaw)*c*D, .46+Math.sin(pitch)*D], [0, 0, .46], 24, W/H, .1, 60, true), look:{ ...LOOK, shadow:0, shadowWalk:0 } }; });
  const p = path(dist), q = path(dist+LOOP*.5), O = [0, 0, -LG], bridge = [{ mesh:M.bridge, off:O, texO:O }], people = [{ mesh:M.me, off:[p.x, p.y, 0], rot:[Math.cos(p.a), Math.sin(p.a)] }, { mesh:M.other[walkFrame(t*WALK, S.h, NF)], off:[...at2(t), 0], rot:[1, 0], }];
  shoot('box', [bridge, people], (W, H) => { const s = Math.min(W/(3.3*2*K), H/4.6); return { vp:orthoVP(s, W/2, H*.17+.1*s, W, H) }; });
  // 映像:いちばん奥でない角のマスを、手前の外から撮る。マスの外は白へ溶ける
  const cam = [2.5, .5, .32], eye = [3.75, 1.55, .95]; shoot('cam', [...bridge, ...people], (W, H) => ({ vp:perspVP(eye, cam, 52, W/H, .1, 60, true), clear:[1,1,1,1], clip:[2, 3, 0, 1], fade:.9, look:{ ...LOOK, bg:[1,1,1] } })); }
const at2 = t => { const d = (t*WALK)%2.6; return [.2+d, 2.5]; };   // 灰色の人物:手前の辺を、まっすぐ歩いて繰り返す

try { R = createRenderer(glc); if (!R) throw new Error('WebGL2 が使えません'); const img = src => new Promise((ok, ng) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ng(new Error('読み込めない:'+src)); im.src = new URL('../../assets/tex/'+src, import.meta.url); });
  const [ao, nrm] = await Promise.all([img('paving-ao.jpg'), img('paving-normal.jpg')]); R.texture('stone', rawTex(ao).light); R.texture('stoneN', nrm);
  Object.assign(THEMES.arch.col, { walk:'#ffffff', cap:'#ecaf99', side:'#ecaf99', sideD:'#76575a', rail:'#ecaf99', railD:'#76575a' }); THEMES.arch.ins = .0625; THEMES.arch.rh = .1875; THEMES.arch.rt = .0625; const an = -34*Math.PI/180; SUN[0] = .76*Math.cos(an); SUN[1] = .76*Math.sin(an); R.setSun(); R.setLight([1.5, 1.5, -2], 6);
  const DIR = (a, b) => b[0] > a[0] ? 'px' : b[0] < a[0] ? 'nx' : b[1] > a[1] ? 'py' : 'ny', items = CELLS.flatMap((c, i) => build({ theme:'arch', H:LG, cells:[{ x:c[0], y:c[1] }], links:[DIR(c, CELLS[(i+7)%8]), DIR(c, CELLS[(i+1)%8])] }, { period:2 })).map(it => ({ ...it, theme:'arch', seed:0 }));
  M.bridge = R.mesh(meshOf(items, { chips:1 })); { const o = [], c = rgb('#ffffff'), m = 48; for (let i = 0; i < m; i++) for (const p of [[0,0], [i/m], [(i+1)/m]]) { const a = (p[0] || 0)*Math.PI*2, r = p.length > 1 ? 0 : .46; o.push(Math.cos(a)*r, Math.sin(a)*r, -.002, 0, 0, 1, ...c, 0, 0, 5); } M.disc = R.mesh(new Float32Array(o)); }
  M.stairs = R.mesh(stairScene()); M.jump = R.mesh(roadScene([[[3, 4, 5], 0], [[-1, 0, 1], 0]])); M.drop = R.mesh(roadScene([[[3, 4, 5], 1], [[-1, 0, 1, 2], 0]])); sync(); rebuild(); requestAnimationFrame(frame);
  window.__hero = { ready:true, still(o) { freeze = true; Object.assign(S, o.set || {}); rebuild(); sync(); if (o.yaw !== undefined) yaw = o.yaw; if (o.pitch !== undefined) pitch = o.pitch; if (o.phase !== undefined) dist = o.phase*.92*S.h+(o.base || 0); amp = S.act === 'stand' ? 0 : 1; lookA = o.look || 0; S.view = ''; if (o.stX !== undefined) stX = o.stX; if (o.stS !== undefined) stS = o.stS; if (o.simT !== undefined) { sim = null; scene = ''; useScene(S.act); for (let i = 0; i < o.simT*120; i++) simStep(S.act, 1/120); } draw(o.t || 1, 0); }, tris:() => M.me.n/3 };
} catch (e) { $('msg').textContent = 'この端末では表示できません:'+e.message; $('msg').hidden = false; console.error(e.message); }
