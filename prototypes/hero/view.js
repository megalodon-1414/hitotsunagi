// 主人公のモデルを確かめるページ。形と動きは src/character/hero.js、描くのは遊べる版と同じ src/bridge(見た目の値も game3d.js の写し)
import { K } from '../../src/camera-space/base.js';
import { THEMES, build } from '../../src/bridge/rule.js';
import { rawTex } from '../../src/bridge/texture.js';
import { SUN } from '../../src/bridge/paint.js';
import { meshOf } from '../../src/bridge/mesh.js';
import { createRenderer, orthoVP, perspVP } from '../../src/bridge/gl.js';
import { heroParts, heroPose, heroBake, heroWalkFrames, walkPhase, walkFrame, OTHER } from '../../src/character/hero.js';

const $ = id => document.getElementById(id), rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16)/255), BG = '#e2e5ff', LG = 14, WALK = 1.1, NF = 16;
const S = { act:'walk', view:'turn', eye:'ring', head:'sketch', sole:'none', h:.75 };
const glc = document.createElement('canvas'); let R, parts, M = {}, yaw = 2.2, pitch = .22, amp = 1, lookA = 0, dist = 0, prev = 0, freeze = null;
const LOOK = { strength:[.5, .5], texScale:[1.5, 1.5], bump:.35, shadow:.46, shadowCol:rgb('#006e73'), shadowWalk:.2, soft:2.3, grain:.08, grainSize:1, grainDark:.2, cell:{ mode:6, strength:.5, color:rgb('#8a8f96'), len:.34 }, bg:rgb(BG), leg:[.5, 2.5, .9] };

// 歩く道:ひと回りできる四角。角は丸く曲がる
const CELLS = [[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1]], RC = .22, SIDE = 2-2*RC, ARC = RC*Math.PI/2, LOOP = 4*(SIDE+ARC);
function path(d) { d = ((d%LOOP)+LOOP)%LOOP; const i = Math.floor(d/(SIDE+ARC)), k = d-i*(SIDE+ARC), cs = [[.5,.5],[2.5,.5],[2.5,2.5],[.5,2.5]], a = i*Math.PI/2, f = [Math.cos(a), Math.sin(a)], r = [-f[1], f[0]], p0 = cs[i];
  if (k < SIDE) return { x:p0[0]+f[0]*(RC+k), y:p0[1]+f[1]*(RC+k), a }; const b = (k-SIDE)/RC, u = RC+SIDE+Math.sin(b)*RC, v = (1-Math.cos(b))*RC; return { x:p0[0]+f[0]*u+r[0]*v, y:p0[1]+f[1]*u+r[1]*v, a:a+b }; }

function rebuild() { parts = heroParts({ eye:S.eye, head:S.head, sole:S.sole }); M.other = heroWalkFrames({ ...OTHER, eye:S.eye, head:S.head, sole:S.sole }, S.h, NF).map((d, i) => R.mesh(d, M.other && M.other[i])); $('hv').textContent = S.h.toFixed(2)+' マス'; }
function sync() { for (const row of document.querySelectorAll('[data-k]')) for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', S[row.dataset.k] === b.dataset.v); }
for (const row of document.querySelectorAll('[data-k]')) row.addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; const k = row.dataset.k; S[k] = v; sync(); if (k === 'eye' || k === 'head' || k === 'sole') rebuild(); if (k === 'view') { pitch = v === 'top' ? 1.5 : .12; if (v === 'turn') pitch = .22; else yaw = { front:0, side:Math.PI/2, back:Math.PI, top:0 }[v]; } });
$('h').value = S.h; $('h').addEventListener('input', e => { S.h = +e.target.value; rebuild(); });
{ let p = null; const c = $('big'); c.addEventListener('pointerdown', e => { p = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (!p) return; if (S.view) { S.view = ''; sync(); } yaw += (e.clientX-p[0])*.011; pitch = Math.min(1.5, Math.max(-.1, pitch+(e.clientY-p[1])*.008)); p = [e.clientX, e.clientY]; }); for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => p = null); }

function shoot(id, list, f) { const c = $(id), d = Math.min(devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight, w = Math.round(W*d), h = Math.round(H*d); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); } const o = f(W, H), x = c.getContext('2d'); (Array.isArray(list[0]) ? list : [list]).forEach((l, i) => R.draw(l, { viewport:[0, 0, w, h], clear:[...LOOK.bg, 1], look:LOOK, ...o, keep:i > 0 })); x.drawImage(glc, 0, glc.height-h, w, h, 0, 0, w, h); }

function frame(now) { const dt = Math.min(.1, (now-prev)/1000 || 0); prev = now; draw(now/1000, dt); if (!freeze) requestAnimationFrame(frame); }
function draw(t, dt) { const go = S.act === 'stand' ? 0 : 1; amp += (go-amp)*Math.min(1, dt*7); if (Math.abs(go-amp) < .01) amp = go; dist += dt*WALK*amp; const wantLook = S.act === 'look' && (t%4) > 1 && (t%4) < 3 ? .95 : 0; lookA += (wantLook-lookA)*Math.min(1, dt*8);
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
  R.shadow([{ mesh:M.bridge, off:[0, 0, -LG] }]); sync(); rebuild(); requestAnimationFrame(frame);
  window.__hero = { ready:true, still(o) { freeze = true; Object.assign(S, o.set || {}); rebuild(); sync(); if (o.yaw !== undefined) yaw = o.yaw; if (o.pitch !== undefined) pitch = o.pitch; if (o.phase !== undefined) dist = o.phase*.92*S.h+(o.base || 0); amp = S.act === 'stand' ? 0 : 1; lookA = o.look || 0; S.view = ''; draw(o.t || 1, 0); }, tris:() => M.me.n/3 };
} catch (e) { $('msg').textContent = 'この端末では表示できません:'+e.message; $('msg').hidden = false; console.error(e.message); }
