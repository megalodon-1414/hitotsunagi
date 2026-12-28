// 新しい見た目(橋の形・3D)の遊べる版。上に箱庭、下に映像の枠2つ(左:最後に繋いだ映像、右:次に繋ぐ候補)、「繋げる」「巻き戻し」(0049)。
// ・決まりの計算は src/rules、ステージを遊べる形に直すのは level.js(どちらも画面なし。前の見た目の遊べる版 game.js と同じ物を使う)。ここは描くことと、操作だけ
// ・形は src/bridge(橋の形の決まり、立体、描画)。見た目の値は、実験ページ prototypes/bridge-3d でユーザーが決めた設定の写し(下の V)
// ・箱庭の場所は見た目の場所。歩く面を高さ 0 に置き、足は下へ伸ばして地の色に溶かす。六角形の外は見せない。映像は、同じ立体をカメラの位置から遠近つきで撮る
// ・軽くする作りは、下の「毎コマ」の頭に書いてある(docs/research/web-performance.md)
// ・まだ無いこと:繋がるとき・繋がらないとき・クリアの演出の作り込み、カメラごとの置き場所、高さのあるステージ
import { K } from '../camera-space/base.js';
import { THEMES, build } from '../bridge/rule.js';
import { makeTextures, rawTex } from '../bridge/texture.js';
import { SUN } from '../bridge/paint.js';
import { meshOf, droneMesh, doorItems, bushMesh, gridPlane, isTop } from '../bridge/mesh.js';
import { createRenderer, orthoVP, perspVP } from '../bridge/gl.js';
import { heroParts, heroPose, heroBake, heroWalkFrames, walkFrame, heroStairs } from '../character/hero.js';
// 見え方の決まり(0060):箱庭では色を抜かない。ほかの人物は、主人公と違う地味な色(白黒にすると主人公と同じ明るさ)。白黒にするのは、映像の方
const OTHER = { red:'#5a7986', part:'#445c66', black:'#242326' }, CLEARV = 2;   // CLEARV:クリアで通して歩く速さ(歩きの何倍か)
import { buildLevel, stateOf } from './level.js';
import { snow } from './snow.js';

const V = { walk:'#ffffff', side:'#ecaf99', shade:'#00171a', shadeAmount:.5, strength:.5, texScale:1.5, bushAmount:1, bump:.35, bg:'#e2e5ff', rail:{ h:.1875, t:.0625 }, legIn:.0625, period:2, chip:1,
  shadow:{ color:'#006e73', alpha:.46, walk:.2, len:.76, angle:11, soft:2.3 }, grain:.08, grainDark:.2, screenStr:.4,
  stain:{ color:'#5f7f86', low:.45, lowH:.7, top:.3, topH:.8, step:.0625 }, veg:{ color:'#6f9a4c', amount:.3, size:.045, alpha:.6 }, bush:{ color:'#5f9440', size:.07, alpha:.8, speed:1, amp:.012 },
  cell:{ mode:6, strength:.5, color:'#8a8f96', len:.34 }, grid:{ mode:1, alpha:.2, len:.09, color:'#6f7890', w:.001 }, leg:[.5, 2.5, .9],
  frame:{ color:'#e0412f', w:1.5, pad:.04, h:.8, grey:.85, fan:.4 }, cam:{ color:'#ffc21a', size:1.4 }, video:{ fov:52, fade:.9, lift:.45 }, quality:2 };
const SLIDE = 520, WALK = 1.1, PAUSE = 1.1, FAST = 3.2, FAIL = 700, LG = 14;   // 空間が動く時間(ミリ秒)、歩く速さ(マス/秒)、道の端で待つ秒、クリアの通し歩きの速さの倍率、繋がらないときに揺れる時間、足の長さ
const $ = id => document.getElementById(id), bx = $('box'), g = bx.getContext('2d'), cvL = $('camL'), cvR = $('camR'), bGo = $('go'), bUndo = $('undo'), elDone = $('done'), elMsg = $('msg');
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16)/255), mixHex = (a, b, t) => '#'+[1,3,5].map(i => Math.round(parseInt(a.slice(i, i+2), 16)*(1-t)+parseInt(b.slice(i, i+2), 16)*t).toString(16).padStart(2, '0')).join('');
const DV = { px:[1,0], nx:[-1,0], py:[0,1], ny:[0,-1] }, nameOf = v => v[0] > 0 ? 'px' : v[0] < 0 ? 'nx' : v[1] > 0 ? 'py' : 'ny', OPP = { px:'nx', nx:'px', py:'ny', ny:'py' }, HVEC = { R:[0,-1], L:[-1,0], r:[1,0], l:[0,1] };
const far = l => ['nx', 'ny'].includes(OPP[l]) ? OPP[l] : l === 'nx' ? 'ny' : 'nx';   // 扉は、道の出る辺の向かい。それが手前の辺なら、奥の別の辺(仮)
const tex = makeTextures(), glc = document.createElement('canvas'); let R = null;
let L = null, N = 6, order = [], st = null, cand = null, phase = 'play', phaseT0 = 0, ents = [], roads = [], pool = [], walk = null, walkD = 0, prev = 0, shKey = null, M = {}, fails = 0;

// ---- 立体 ----
const tag = (items, seed = 0) => items.map(it => ({ ...it, theme:'arch', seed }));
function part(items, extra = [], old = {}) { const o = { chips:V.chip };
  return { top:R.mesh(meshOf([...items.filter(isTop), ...extra], o), old.top), legs:R.mesh(meshOf(items.filter(it => !isTop(it)), o), old.legs), bush:R.mesh(bushMesh(items, V.bushAmount, V.bush.size, V.bush.color), old.bush) }; }
const inHex = (a, b) => Math.abs(a) < N && Math.abs(b) < N && Math.abs(a-b) < N;
function makeEnt(key, kind, cell, inH, outH, items, extra, also = []) { const e = { key, kind, ref:cell.slice(), pos:cell.slice(), slide:null, inH, outH, m:part(items, extra) };
  // カメラ(浮かぶ球):空間の手前の角から、もう1つ手前の交点。低く浮き、プロペラは下。(仮。カメラごとの置き場所は、後でステージのデータに持たせる)
  const d = [2, 2, .2, 'down'];   // 箱庭の枠の外(余白)へ出てもよい
  const info = droneMesh({ color:V.cam.color, size:V.cam.size, base:[cell[0]+d[0], cell[1]+d[1]], z:LG+d[2], target:[cell[0]+.5, cell[1]+.5, LG+.2], prop:d[3] });
  e.cam = { info, body:R.mesh(info.data), prop:R.mesh(info.prop) }; return e; }
// スタートとゴールは、扉ではなく階段(0059)。階段は、画面の真下(スタート)・真上(ゴール)へ延びる=マスの対角の向き。スタートは画面の外の下から上ってくる。ゴールは浮いたまま、階段が画面の外の上へ続く。スタートだけ、階段の始まりに門が立つ
//   地面の整え方:マスの角(階段の側)を、階段と同じ幅の踊り場で包む。マスの辺の残り(角から踊り場まで)に手すりを足して、階段の手すりへ繋ぐ
const S2 = Math.SQRT1_2, RT = 1/16, RH = 3/16, CUT = 1-S2, X0 = .75, INTRO = 2.6;   // CUT:踊り場の辺が、マスの辺と出会う所(角から .707)
function stairMesh(up, seed) { const it = [], n = 24, B = (part, x0, x1, y0, y1, z0, z1) => it.push({ kind:'box', part, b:{ x0, x1, y0, y1, z0:LG+z0, z1:LG+z1 } });
  B('deck', .2, X0, -.5, .5, -.3, .002); for (const y0 of [-.5, .5-RT]) B('rail', .5-S2, X0, y0, y0+RT, 0, RH);   // 踊り場(マスの角を包む)と、その手すり
  for (let i = 0; i < n; i++) { const x0 = X0+i/8, x1 = x0+1/8, top = (up ? 1 : -1)*(i+1)/8; B('deck', x0, x1, -.5, .5, top-.3, top);
    if (up) B('rail', x0-.004, x0+.02, -.5+RT, .5-RT, top-1/8, top-.004); else B('rail', x1-.02, x1+.004, -.5+RT, .5-RT, top-1/8, top-.004);
    for (const y0 of [-.5, .5-RT]) B('rail', x0, x1, y0, y0+RT, top-(up ? 1/8 : 0), top+RH); }
  if (up) return R.mesh(meshOf(tag(it, seed), { chips:V.chip }));   // ゴールは門なし
  const a = X0-.14; B('post', a, a+.14, -.5, -.5+.1, 0, 1.05); B('post', a, a+.14, .5-.1, .5, 0, 1.05); B('post', a-.01, a+.15, -.52, .52, 1.05, 1.17); B('post', a, a+.14, -.2, .2, 1.17, 1.24);   // 門:階段の始まりに立つ
  return R.mesh(meshOf(tag(it, seed), { chips:V.chip })); }
const stairZ = (x, up) => x > X0 ? (up ? 1 : -1)*(Math.floor((x-X0)*8)+1)/8 : 0, stairEdge = t => [t.at[0]+t.dir[0]*1.7, t.at[1]+t.dir[1]*1.7, t.dir[0]/1.8, t.dir[1]/1.8];   // 階段の上での足の高さ(段ごと)、階段が先へ溶ける所
const noCorner = (items, c, up) => items.filter(it => !(it.part === 'post' && it.b && (up ? it.b.x1 <= c[0]+RT+1e-6 && it.b.y1 <= c[1]+RT+1e-6 : it.b.x0 >= c[0]+1-RT-1e-6 && it.b.y0 >= c[1]+1-RT-1e-6)));   // 階段の側の角に立つ柱は、踊り場の真ん中に残るので外す
function stairOf(c, up) { const q = up ? -1 : 1, d = [q*S2, q*S2]; return { mesh:stairMesh(up, up ? 5 : 4), rot:d, at:[c[0]+.5, c[1]+.5], dir:d }; }
function sideRails(c, up, links) { const out = [], B = (x0, x1, y0, y1) => out.push({ kind:'box', part:'rail', theme:'arch', seed:0, b:{ x0:c[0]+x0, x1:c[0]+x1, y0:c[1]+y0, y1:c[1]+y1, z0:LG, z1:LG+RH } });
  if (up) { if (!links.includes('nx')) B(0, RT, S2, 1); if (!links.includes('ny')) B(S2, 1, 0, RT); } else { if (!links.includes('px')) B(1-RT, 1, 0, CUT); if (!links.includes('py')) B(0, CUT, 1-RT, 1); } return out; }
function makeEnts() { const T = L.derived, cellsOf = c => [{ x:c[0], y:c[1] }], out = [];
  const sh = T.start.h || [0,-1], sl = nameOf(sh), sc = L.start.cell;
  out.push(makeEnt('start', 'start', sc, null, sh, tag(noCorner(build({ theme:'arch', H:LG, cells:cellsOf(sc), links:[...new Set([sl, 'px', 'py'])] }, { period:1 }), sc, false)), sideRails(sc, false, [sl])));
  out[0].stair = stairOf(sc, false);
  for (const sp of L.spaces) { if (!sp.opt) continue; const t = T.types[sp.id], links = [nameOf([-t.inH[0], -t.inH[1]]), nameOf(t.outH)];
    out.push(makeEnt(sp.id, 'space', sp.init, t.inH, t.outH, tag(build({ theme:'arch', H:LG, cells:cellsOf(sp.init), links }, { period:1 }), 1.7+sp.id*2.1), [], [sp.home])); }
  const gh = HVEC[L.goal.opt.din] || [0,-1], gl = nameOf([-gh[0], -gh[1]]), gc = L.goal.cell, gz = LG-.16;   // ゴールは浮かぶ:足の代わりに、下へ不ぞろいに欠けた岩(仮)
  const rock = [[.02,.98,.02,.98,0,.2],[.08,.56,.1,.62,.2,.72],[.5,.94,.36,.92,.2,.48],[.3,.72,.56,.95,.2,.6],[.36,.6,.28,.56,.72,1.12],[.62,.86,.08,.4,.2,.4],[.14,.34,.66,.9,.2,.36]].map(([u0, u1, v0, v1, d0, d1]) => ({ kind:'box', part:'pier', b:{ x0:gc[0]+u0, x1:gc[0]+u1, y0:gc[1]+v0, y1:gc[1]+v1, z0:gz-d1, z1:gz-d0 } }));
  out.push(makeEnt('goal', 'goal', gc, gh, null, [...tag(noCorner(build({ theme:'arch', H:LG, cells:cellsOf(gc), links:[...new Set([gl, 'nx', 'ny'])] }, { period:1 }), gc, true)).filter(isTop), ...tag(rock, 3.3)], sideRails(gc, true, [gl])));
  out[out.length-1].stair = stairOf(gc, true);
  return out; }
const ent = key => ents.find(e => e.key === key), lastEnt = () => order.length ? ent(order[order.length-1]) : ent('start');
const connected = e => e.kind === 'start' || (e.kind === 'space' && order.includes(e.key)) || (e.kind === 'goal' && (phase === 'clear' || phase === 'done'));

// 道:状態の道のマスを、まっすぐな続きごとにまとめて、橋にする。まだ繋いでいない空間から延びる道は、箱庭の端の1マス外まで作る(枠の外へ続いて見える)。自分の列の先の1マスは、先へ溶かす(0051)
let ext = {};   // まだ繋いでいない空間から延びる道(空間ごとに、入口の側 back と出口の側 fwd)。その映像の人物が歩く
function buildRoads() { const runs = []; let cur = null; ext = {};
  for (const c of st.roads) { const p = cur && cur.cells[cur.cells.length-1];
    if (!cur || cur.own !== c.own || cur.v[0] !== c.v[0] || cur.v[1] !== c.v[1] || Math.abs(p.x-c.x)+Math.abs(p.y-c.y) !== 1) { cur = { own:c.own, v:c.v, cells:[], fade:false }; runs.push(cur); }
    cur.cells.push(c); if (c.fade) cur.fade = true; }
  roads = runs.map((r, i) => { const cells = r.cells.map(c => ({ x:c.x, y:c.y })), last = cells[cells.length-1], mine = r.own === 'hero'; let edge = null;
    if (r.fade && mine) edge = [r.v[0] > 0 ? last.x : r.v[0] < 0 ? last.x+1 : 0, r.v[1] > 0 ? last.y : r.v[1] < 0 ? last.y+1 : 0, r.v[0], r.v[1]];
    else if (r.fade) { for (let k = 1; k <= 3; k++) cells.push({ x:last.x+r.v[0]*k, y:last.y+r.v[1]*k }); const e = cells[cells.length-1]; edge = [r.v[0] > 0 ? e.x : r.v[0] < 0 ? e.x+1 : 0, r.v[1] > 0 ? e.y : r.v[1] < 0 ? e.y+1 : 0, r.v[0], r.v[1]]; }   // 余白へ3マス続き、先が溶ける
    if (!mine) { const e = ent(r.own); if (e) (ext[r.own] = ext[r.own] || {})[e.outH && r.v[0] === e.outH[0] && r.v[1] === e.outH[1] ? 'fwd' : 'back'] = { cells, edge }; }
    pool[i] = part(tag(build({ theme:'arch', H:LG, cells, axis:r.v[0] ? 'x' : 'y' }, { period:V.period })), [], pool[i]); return { m:pool[i], grey:false, edge, own:r.own, id:r.own+':'+cells.map(c => c.x+','+c.y).join(';'), z:0 }; });
  if (phase !== 'clear' && phase !== 'done') { const g = ent('goal'), c = { x:g.pos[0]-g.inH[0], y:g.pos[1]-g.inH[1] }, v = [-g.inH[0], -g.inH[1]];   // ゴールにも、スタートと同じく、1マスだけ薄くなる道(入口の側)。ほかの道がそこに来たら、出さない
    if (!st.roads.some(q => q.x === c.x && q.y === c.y)) { g.stubM = g.stubM || part(tag(build({ theme:'arch', H:LG, cells:[c], axis:v[0] ? 'x' : 'y' }, { period:V.period })).filter(isTop), []); roads.push({ m:g.stubM, grey:false, edge:[v[0] > 0 ? c.x : v[0] < 0 ? c.x+1 : 0, v[1] > 0 ? c.y : v[1] < 0 ? c.y+1 : 0, v[0], v[1]], own:'goal', id:'goal:stub', z:0 }); } } }

// ---- 状態 ----
let stN = 0;
function setState(ns, animate) { st = ns; stN++; const now = performance.now();
  for (const e of ents) if (e.kind === 'space') { const to = st.places[e.key]; if (to[0] !== e.pos[0] || to[1] !== e.pos[1]) { if (animate) e.slide = { t0:now, from:e.pos.slice(), to:to.slice() }; else { e.pos = to.slice(); e.slide = null; } } }
  buildRoads(); buildWalk(); shKey = null; ui(); }
function ui() { const playing = phase === 'play' || phase === 'fail' || phase === 'fx'; $('ui').hidden = phase === 'done'; elDone.hidden = phase !== 'done';
  bGo.disabled = phase !== 'play' || cand == null; bUndo.disabled = phase !== 'play' || !order.length;
  cvL.parentElement.className = 'cam' + (phase === 'fail' ? ' shake' : ''); cvR.parentElement.className = 'cam' + (phase === 'fail' ? ' shake' : !playing ? ' off' : cand == null ? ' empty' : ''); }
function select(key) { if (phase !== 'play' || key === 'start' || key === 'goal' || order.includes(key)) return; cand = cand === key ? null : key; if (cand == null && st.goal) cand = 'goal'; selT0 = performance.now(); ui(); }
function connect() { if (phase !== 'play' || cand == null) return;
  if (cand === 'goal') { if (!st.goal) return; phase = 'clear'; setState(stateOf(L, order, true), true); walkD = 0; frame.follow = null; fxBoxes(0); return; }   // クリア:枠を重ねて、初めから通して流す(0061)
  const ns = stateOf(L, [...order, cand]); if (!ns.ok) { phase = 'fail'; fails++; phaseT0 = performance.now(); ui(); return; }
  fxStart(ns); }
function undo() { if (phase !== 'play' || !order.length) return; order.pop(); const ns = stateOf(L, order); cand = ns.goal ? 'goal' : null; walkD = 0; setState(ns, true); }
function again() { order = []; cand = null; phase = 'play'; walkD = -INTRO; for (const e of ents) e.flyT = 0; fxBoxes(-1); setState(stateOf(L, order), false); }

// ---- 人物の道筋(スタート → 繋いだ空間と道 → 道の端。クリアのときはゴールまで) ----
function buildWalk() { const pts = [[L.start.cell[0]+.5, L.start.cell[1]+.5]], push = p => { const q = pts[pts.length-1]; if (Math.hypot(p[0]-q[0], p[1]-q[1]) > 1e-6) pts.push(p); };
  for (const leg of st.legs) leg.pts.forEach(push); if (phase === 'clear' || phase === 'done') push([L.goal.cell[0]+.5, L.goal.cell[1]+.5]);
  let from = 0, dd = 0, q0 = pts[0]; { const flat = [pts[0]]; for (const leg of st.legs) { if (leg.kind === 'space') from = Math.max(0, dd-1); for (const p of leg.pts) { const q = flat[flat.length-1], l = Math.hypot(p[0]-q[0], p[1]-q[1]); if (l > 1e-6) { dd += l; flat.push(p); } } } }   // 映像を押して見直すときの始まり:最後に繋いだ空間の1マス手前
  const segs = []; let d = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i-1], b = pts[i], len = Math.hypot(b[0]-a[0], b[1]-a[1]); segs.push({ a, d, len, dir:[(b[0]-a[0])/len, (b[1]-a[1])/len] }); d += len; }
  walk = { segs, total:d, first:pts[0], from }; }
// 階段を上る(スタートは、階段の終わりを s=0 として s<0 が階段。ゴールは、階段の始まりを s=0 として s>0 が階段。s は水平に進んだ距離)。体は、段の真ん中を結んだ斜めの線に沿って上がり、足だけが段に着く
const RUN = 1/8, HH = .75, rootZ = (s, up) => up ? Math.max(0, s+RUN/2) : Math.min(0, s-RUN/2);
const DOWN = { from:-Infinity, to:0, run:RUN, h:HH }, UP = { from:0, to:Infinity, run:RUN, h:HH };
function stairPose(s, up, t, amp = 1) { const w = heroStairs(s, up ? UP : DOWN), z0 = rootZ(s, up);
  return heroPose({ phase:w.phase, amp, t, climb:w.climb, run:RUN/HH, ground:dx => { const q = s+dx*HH; return ((up ? stairZ(X0+q, true) : stairZ(X0-q, false))-z0)/HH; } }); }
function heroAt() { if (walkD < 0) { const t = ent('start').stair, x = -walkD; return { x:t.at[0]+S2*x, y:t.at[1]+S2*x, z:rootZ(X0-x, false), fx:-S2, fy:-S2, edge:stairEdge(t) }; }   // 始まり:階段を上ってくる
  const d = Math.min(walkD, walk.total); if (!walk.segs.length) return { x:walk.first[0], y:walk.first[1], fx:1, fy:0 };
  let s = walk.segs[walk.segs.length-1]; for (const q of walk.segs) if (d <= q.d+q.len) { s = q; break; } const k = Math.min(s.len, d-s.d); return { x:s.a[0]+s.dir[0]*k, y:s.a[1]+s.dir[1]*k, fx:s.dir[0], fy:s.dir[1] }; }
// まだ繋いでいない空間には、その映像の人物がいる:延びる道の端から歩いてきて、空間を通り、反対の端まで歩いていく。少し間を置いて繰り返す。道の先では、道と同じように地の色へ溶ける(急に消えない)
function actorAt(e, now) { const c = [e.pos[0]+.5, e.pos[1]+.5], x = ext[e.key] || {}, mid = r => { const k = r.cells[r.cells.length-1]; return [k.x+.5, k.y+.5]; };
  if (e.kind !== 'space') { const flat = .5+X0-RUN*2, tt = (now/1000+.2) % (flat/WALK+(.5+INTRO-flat)/(WALK*S2)+.7) * WALK, u = tt < flat ? tt : flat+(tt-flat)*S2; if (u > .5+INTRO) return null; if (u < .5) return { x:c[0]+e.inH[0]*(u-.5), y:c[1]+e.inH[1]*(u-.5), fx:e.inH[0], fy:e.inH[1], d:u, s:u-.5-X0 };
    const x = u-.5; return { x:c[0]-S2*x, y:c[1]-S2*x, z:rootZ(x-X0, true), fx:-S2, fy:-S2, edge:stairEdge(e.stair), d:u, s:x-X0 }; }   // ゴール:入口から真ん中へ、そのまま階段を上っていく(先で溶ける)
  const a = x.back ? mid(x.back) : [c[0]-e.inH[0]*.5, c[1]-e.inH[1]*.5], b = x.fwd ? mid(x.fwd) : [c[0]+e.outH[0]*.5, c[1]+e.outH[1]*.5], la = Math.hypot(c[0]-a[0], c[1]-a[1]), lb = Math.hypot(b[0]-c[0], b[1]-c[1]);
  const d = (now/1000*WALK+e.key*1.7) % (la+lb+.9); if (d > la+lb) return null;
  if (d < la) { const k = la-d; return { x:c[0]-e.inH[0]*k, y:c[1]-e.inH[1]*k, fx:e.inH[0], fy:e.inH[1], edge:x.back && x.back.edge, d }; }
  const k = d-la; return { x:c[0]+e.outH[0]*k, y:c[1]+e.outH[1]*k, fx:e.outH[0], fy:e.outH[1], edge:x.fwd && x.fwd.edge, d }; }

// ---- 毎コマ ----
// 軽くする作り(docs/research/web-performance.md):
//   ・動かない風景(橋、足、茂み、マス目、枠の外の白)は、下の層(#box)に1枚の絵として取っておく。描き直すのは、空間が動く間、繋がりや見え方や大きさが変わったとき、茂みが揺れる刻み(毎秒4回)
//   ・毎コマ描くのは、人物とドローンだけ(中の層。3D の画面をそのまま見せる。写し直さない)。枠・引出し線・パルス・砂嵐は、上の層に線で描く
//   ・映像は毎秒12コマ。2つあるときは、半コマずらして交代で撮る
//   ・色の調子(彩度・明るさ・コントラスト)は、画面全体のフィルターではなく、描くときに計算する
const main = document.querySelector('main'), over = document.createElement('canvas'), og = over.getContext('2d');
for (const c of [glc, over]) c.className = 'layer'; bx.after(glc, over);   // 箱庭のすぐ上に重ねる(ほかの部品の並びに頼らない)
const TONE = [1.25, .98, 1.18], toneCss = hex => { const c = rgb(hex), l = c[0]*.213+c[1]*.715+c[2]*.072; return 'rgb('+c.map(v => Math.round(255*Math.max(0, Math.min(1, ((l+(v-l)*TONE[0])*TONE[1]-.5)*TONE[2]+.5)))).join(',')+')'; };
function size(c, sq) { const dpr = Math.min(devicePixelRatio || 1, V.quality), W = c.clientWidth, H = sq ? W : c.clientHeight; if (c.width !== Math.round(W*dpr) || c.height !== Math.round(H*dpr)) { c.width = Math.round(W*dpr); c.height = Math.round(H*dpr); } return [dpr, W, H]; }
function grain(c, ctx) { ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = V.screenStr; ctx.fillStyle = ctx.createPattern(tex.laid.light, 'repeat'); ctx.fillRect(0, 0, c.width, c.height); ctx.restore(); }
const SNOWK = +(new URLSearchParams(location.search).get('snow') ?? localStorage.getItem('hito-snow') ?? 3);   // 砂嵐の見え方(prototypes/snow/ で選ぶ)
function tick(now, dt) {
  for (const e of ents) if (e.slide) { const k = Math.min(1, (now-e.slide.t0)/SLIDE), q = k*k*(3-2*k); e.pos = [e.slide.from[0]+(e.slide.to[0]-e.slide.from[0])*q, e.slide.from[1]+(e.slide.to[1]-e.slide.from[1])*q]; if (k >= 1) { e.pos = e.slide.to; e.slide = null; } }
  const clear = phase === 'clear'; walkD += dt*WALK*(clear ? CLEARV : heroStairs(walkD+X0, DOWN).speed);   // 階段の上は、斜めに進む速さが、歩きと同じになるように
  if (clear && walkD >= walk.total) { phase = 'done'; ents.filter(e => !e.flyT).forEach((e, i) => { e.flyT = now+i*180; }); ui(); } else if (walkD > walk.total) walkD = walk.total;   // 自分の人物は、道の先で立ち止まる(左の映像を押すと、もう1度歩く)
  if (phase === 'fail' && now-phaseT0 > FAIL) { phase = 'play'; ui(); } }
let geo = { sc:20, tx:0, ty:0 };
const me = { parts:heroParts(), amp:0, d:0 }, goer = heroParts(OTHER);   // goer:ゴールの階段を上る、灰色の人物(歩きから登りへ滑らかに移るので、毎コマ焼く)
function poseHero(now, dt) { const pd = poseD == null ? walkD : poseD, mv = Math.abs(pd-me.d) > 1e-6 ? 1 : 0; me.d = pd; me.amp += (mv-me.amp)*Math.min(1, dt*7); M.hero = R.mesh(heroBake(me.parts, stairPose(pd+X0, false, now/1000, me.amp), HH), M.hero); }
const P2 = (x, y, z) => [(x-y)*K*geo.sc, ((x+y)/2-z)*geo.sc];
function rectOf(e) { const pts = [], pad = V.frame.pad*geo.sc; for (const x of [e.pos[0], e.pos[0]+1]) for (const y of [e.pos[1], e.pos[1]+1]) for (const z of [0, V.frame.h]) pts.push(P2(x, y, z));
  return { X0:Math.min(...pts.map(p => p[0]))-pad, X1:Math.max(...pts.map(p => p[0]))+pad, Y0:Math.min(...pts.map(p => p[1]))-pad, Y1:Math.max(...pts.map(p => p[1]))+pad }; }
const eyeOf = e => [e.cam.info.eye[0]+e.pos[0]-e.ref[0], e.cam.info.eye[1]+e.pos[1]-e.ref[1], e.cam.info.eye[2]-LG];
// 見え方の案(右上のボタンで切り替え):余白の広さ、六角形の線、枠の外を白くする強さ、映像の下に帯を敷くか
const PAT = [{ name:'A 線あり・帯あり', margin:.03, line:true, veil:.65, panel:true }, { name:'B 線なし・映像が浮く', margin:.08, line:false, veil:.65, panel:false }, { name:'C 風景を濃く残す', margin:.08, line:false, veil:.4, panel:false }, { name:'D 線あり・映像が浮く', margin:.08, line:true, veil:.65, panel:false }];
let pat = 2; const setPat = i => { pat = (i+PAT.length) % PAT.length; main.classList.toggle('panel', PAT[pat].panel); $('pat').textContent = '見え方 '+PAT[pat].name; }; $('pat').addEventListener('click', () => setPat(pat+1));
let light = true; $('fps').addEventListener('click', () => { light = !light; });   // 左上の数字を押すと、軽くする作りを切って、前の重さと見比べられる
// 選択中の空間の人物:空間の中だけを繰り返し歩く(入口の辺の少し手前 → 出口の辺の少し先)。繰り返すたびに、一瞬の砂嵐を挟む
const LOOPM = .25, SNOW = .28; let selT0 = 0;
function loopAt(e, now) { const len = 1+2*LOOPM, u = ((now-selT0)/1000) % (len/WALK+SNOW) * WALK; if (u > len) return { snow:true }; const d = u-LOOPM-.5, h = d < 0 ? e.inH : e.outH; return { x:e.pos[0]+.5+h[0]*d, y:e.pos[1]+.5+h[1]*d, fx:h[0], fy:h[1], d:u }; }
let sceneKey = null, vidT = 0, vidN = 0, blankR = true, cost = 0, lowered = 0, fpsN = 0, fpsT = 0, gapAvg = 0, gapN = 0, t00 = 0, selSnow = false, rbCost = 0, lastBase = null;
function frame(now) { const t0 = performance.now(), gap = now-prev, dt = Math.min(.1, gap/1000); prev = now; tick(now, dt); fxStep(now); if (!t00) t00 = now;
  const [dpr, W, H] = size(bx), PT = PAT[pat]; for (const c of [glc, over]) if (c.width !== bx.width || c.height !== bx.height) { c.width = bx.width; c.height = bx.height; }
  const sc = Math.min(W*(1-2*PT.margin)/(2*N*K), (H-$('bottom').offsetHeight)/(2*N+2.6)), tx = W/2, ty = (N+.8)*sc; geo = { sc, tx, ty };   // 箱庭の下に、カメラが出られる余白を空ける
  const look = { tone:TONE, strength:[V.strength, V.strength], texScale:[V.texScale, V.texScale], bump:V.bump, shadow:V.shadow.alpha, shadowCol:rgb(V.shadow.color), shadowWalk:V.shadow.walk, soft:V.shadow.soft, dither:false, grain:V.grain, grainSize:dpr, grainDark:V.grainDark,
    veg:{ color:rgb(V.veg.color), amount:V.veg.amount, size:V.veg.size, alpha:V.veg.alpha }, bush:{ alpha:V.bush.alpha, time:now/1000*V.bush.speed, amp:V.bush.amp }, cell:{ mode:V.cell.mode, strength:V.cell.strength, color:rgb(V.cell.color), len:V.cell.len },
    grid:{ stage:[-N, N, -N, N], hex:N, fade:[1.3, .3], mode:V.grid.mode, len:V.grid.len, color:rgb(V.grid.color), w:V.grid.w }, bg:rgb(V.bg), leg:V.leg, lamp:now % 1700 < 1350 ? 1 : .3, stain:{ color:rgb(V.stain.color), low:V.stain.low, lowH:V.stain.lowH, top:V.stain.top, topH:V.stain.topH, step:V.stain.step, topZ:LG-.16 } };
  const Z = [0, 0, -LG], offs = ents.map(e => [e.pos[0]-e.ref[0], e.pos[1]-e.ref[1], -LG]), rd = k => roads.map(r => r.z <= -3.99 ? { mesh:null } : ({ mesh:r.m[k], off:r.z ? [0, 0, -LG+r.z] : Z, texO:Z, edge:r.edge, grey:r.grey ? V.frame.grey : 0 }));
  const gs = () => 0, en = k => ents.map((e, i) => { const f = fx && e === fx.e; if (f && (fx.hide || (k !== 'top' && fx.legZ <= -3.99))) return { mesh:null }; return { mesh:e.m[k], off:f && k !== 'top' ? [offs[i][0], offs[i][1], offs[i][2]+fx.legZ] : offs[i], texO:offs[i], grey:gs(e) }; });   // まだ繋いでいない空間は、枠の外(足など)の彩度を落とす
  const st3 = ents.filter(e => e.stair).map(e => { const t = e.stair; return { mesh:t.mesh, off:[t.at[0], t.at[1], -LG], rot:t.rot, edge:stairEdge(t) }; });
  const top3 = [...en('top'), ...rd('top'), ...st3], legs3 = [...en('legs'), ...rd('legs')], bush3 = [...en('bush'), ...rd('bush')];
  const cams3 = ents.flatMap((e, i) => { if (fx && FX.kind === 'a' && e === fx.e && fx.stage === G.fly) return []; const up = e.flyT && now > e.flyT ? ((now-e.flyT)/1000)**2*10 : 0; if (up > 16) return []; const bob = Math.sin(now/650+i*2.1)*.035+up, sp = now/1000*(up ? 30 : 14)+i, o = offs[i], hub = e.cam.info.hub; return [{ mesh:e.cam.body, off:[o[0], o[1], o[2]+bob] }, { mesh:e.cam.prop, off:[hub[0]+o[0], hub[1]+o[1], hub[2]+o[2]+bob], rot:[Math.cos(sp), Math.sin(sp)] }]; });
  const last = lastEnt(), right = cand != null ? ent(cand) : null, w = fx ? fxHero(now) : heroAt(); selSnow = false; poseHero(now, dt);
  const people = w ? [{ mesh:M.hero, off:[w.x, w.y, w.z || 0], rot:[w.fx, w.fy], edge:w.edge }] : [];
  for (const e of ents) { if (e.kind === 'start' || connected(e) || e.slide || (fx && e === fx.e && fx.stage >= 2)) continue; let a; if (e === right && e.kind === 'space' && phase === 'play') { a = loopAt(e, now); if (a.snow) { selSnow = true; continue; } } else a = actorAt(e, now); if (a && a.s !== undefined) M.goer = R.mesh(heroBake(goer, stairPose(a.s, true, 1), HH), M.goer); if (a) people.push({ mesh:a.s !== undefined ? M.goer : M.other[walkFrame(a.d, HH, M.other.length)], off:[a.x, a.y, a.z || 0], rot:[a.fx, a.fy], edge:a.edge }); }   // ほかの空間の人物は、色なし(灰色)
  const waiting = ents.filter(e => e.kind === 'space' && !connected(e));
  look.frames = waiting.slice(0, 4).map(e => { const r = rectOf(e); return [(r.X0+tx)*dpr, glc.height-(r.Y1+ty)*dpr, (r.X1+tx)*dpr, glc.height-(r.Y0+ty)*dpr]; });   // 枠の中では、色のまま
  const vp = orthoVP(sc, tx, ty, W, H), vpt = [0, 0, glc.width, glc.height], to2 = c => { c.setTransform(dpr,0,0,dpr,0,0); c.translate(tx, ty); };
  // 1 風景:変わったときだけ、下の層に描き直す
  const baseKey = [W, H, dpr, pat, stN, phase === 'clear' || phase === 'done', ...ents.map(e => e.pos.join())].join('|'), key = baseKey+'|'+(fx && fx.stage >= G.absorb && fx.stage < G.back ? now+'|'+fx.hide : '')+'|'+(light ? Math.floor(now/(rbCost > 50 ? 2000 : 250)) : now);   // 茂みの刻み。風景の描き直しが重い端末では、2秒に1回へ落とす
  if (key !== sceneKey) { sceneKey = key; const r0 = performance.now(); if (baseKey !== shKey) { R.shadow([...top3, ...legs3, ...cams3]); shKey = baseKey; }
    R.draw([...top3, ...legs3, ...bush3, { mesh:M.grid, off:[0,0,0], blend:true, alpha:V.grid.alpha }], { vp, viewport:vpt, look });
    const hx = [[-N,-N],[0,-N],[N,0],[N,N],[0,N],[-N,0]].map(([a, b]) => P2(a, b, 0)), hexPath = () => { hx.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); };
    g.setTransform(dpr,0,0,dpr,0,0); g.fillStyle = toneCss(V.bg); g.fillRect(0, 0, W, H); g.setTransform(1,0,0,1,0,0); g.drawImage(glc, 0, 0);
    to2(g); g.beginPath(); g.rect(-tx, -ty, W, H); hexPath(); g.fillStyle = `rgba(255,255,255,${PT.veil})`; g.fill('evenodd');   // 箱庭(六角形)の外は、白っぽくする
    if (PT.line) { g.beginPath(); hexPath(); g.strokeStyle = '#2b2a27'; g.lineWidth = 1.2; g.stroke(); } grain(bx, g); if (baseKey === lastBase) rbCost = performance.now()-r0; lastBase = baseKey; }
  // 2 映像:毎秒12コマ。マスの外は白へ溶ける
  const col = o => ({ ...o, grey:0 }), video = (cv, e, sn) => { size(cv, true); const c = cv.getContext('2d'); c.setTransform(1,0,0,1,0,0); if (!e) { c.fillStyle = '#ded8ca'; c.fillRect(0, 0, cv.width, cv.height); return; } if (sn) { snow(c, 0, 0, cv.width, cv.height, SNOWK, now); return; }
    const eye = eyeOf(e), dir = e.cam.info.dir; eye[2] += V.video.lift;   // カメラのレンズの位置と向きから撮る
    R.draw([...top3.map(col), ...legs3.map(col), ...bush3.map(col), ...people], { vp:perspVP(eye, [eye[0]+dir[0], eye[1]+dir[1], eye[2]+dir[2]], V.video.fov, 1, .1, 60, true), viewport:[0, 0, cv.width, cv.height], clear:[1,1,1,1], clip:[e.pos[0], e.pos[0]+1, e.pos[1], e.pos[1]+1], fade:V.video.fade, look:{ ...look, tone:[0, TONE[1], TONE[2]], bg:[1,1,1], frames:[] } });
    c.drawImage(glc, 0, glc.height-cv.height, cv.width, cv.height, 0, 0, cv.width, cv.height); grain(cv, c); };
  const clearing = phase === 'clear' || phase === 'done', two = !clearing && right;
  if (!light || now-vidT >= 1000/(two ? 24 : 12)) { vidT = now; vidN++;
    if (fx) { if (fx.stage < 2) { video(cvL, last); video(cvR, fx.e); } else if (fx.stage === G.b) video(cvR, fx.e); else { video(cvL, last, true); video(cvR, null); blankR = false; } }   // 空間が消えてから、足と道が伸び終わるまで、映像は砂嵐のまま
    else if (clearing) { const here = ents.find(e => w.x >= e.pos[0] && w.x <= e.pos[0]+1 && w.y >= e.pos[1] && w.y <= e.pos[1]+1); if (here && here !== frame.follow) { if (frame.follow) frame.follow.flyT = now; frame.follow = here; } video(cvL, frame.follow || last); if (blankR) { video(cvR, null); blankR = false; } }   // 通しで歩く人物を、その場所のカメラが映す
    else if (!right) { video(cvL, last); if (blankR) { video(cvR, null); blankR = false; } }
    else { blankR = true; if (!light) { video(cvL, last); video(cvR, right, selSnow); } else if (vidN % 2) video(cvL, last); else video(cvR, right, selSnow); } }
  // 3 人物とドローン:毎コマ。ほかの物の上から、はっきり描く
  R.draw([...people, ...cams3], { vp, viewport:vpt, look:{ ...look, frames:[] } });
  // 4 枠、引出し線、パルス、砂嵐
  og.setTransform(1,0,0,1,0,0); og.clearRect(0, 0, over.width, over.height); to2(og); marks(og, now, W, H); if (fx) fxMarks(og, now, W); fxSwell(now, W, H);
  // 重さの表示と、画面の細かさの調整(実際のコマの間隔で決める。始めの3秒は見ない。45コマの平均が毎秒30コマを切ったら 0.25 下げ、上げ直さない)
  cost = cost*.9+(performance.now()-t0)*.1; fpsN++; if (now-fpsT > 1000) { $('fps').textContent = `${Math.round(fpsN*1000/(now-fpsT))} fps・描く時間 ${cost.toFixed(1)} ms・細かさ ${V.quality}${light ? '' : '・軽量化なし'}`; fpsN = 0; fpsT = now; }
  if (now-t00 > 3000 && now-lowered > 3000 && gap < 3000) { gapAvg += gap; gapN++; const avg = gapAvg/gapN; if (gapN >= 45 || (gapN >= 6 && avg > 120)) { if (avg > 34 && V.quality > 1) { V.quality = Math.max(1, V.quality-(avg > 120 ? .5 : .25)); lowered = now; } gapAvg = 0; gapN = 0; } }   // とても重いときは、6コマで判断して 0.5 下げる
  requestAnimationFrame(frame); }
// ---- 「繋げる」の演出(0061)。見本のページ(prototypes/connect-fx/)は、window.__fx で、案と各段の長さを差し替える ----
//   0 寄る:2つの映像の枠が真ん中で重なる / 1 左の映像:主人公が出ていく / 2 右の映像:同じ枠で、入ってくる(ここから主人公の色) / 3 吸収:空間が砂嵐になって消える(B はドローンへ吸い込まれる)
//   視線の誘導(切り替え):sig 映像の枠からドローンへ、引出し線を信号が走る(吸収の前)/ back ドローンから左の映像の枠へ、信号が帰る(延長の後)/ dim その間、ほかを薄くする
//   4 移動:ドローンが新しい場所へ飛ぶ(A は消えて、現れる) / 5 書き込み:空間が上から1行ずつ現れる / 6 延長:足と道が、下から伸びてくる
const FX = window.__fx = window.__fx || {}, fill = (o, d) => { for (const k in d) if (!(k in o)) o[k] = d[k]; return o; },  FXN = ['join', 'a', 'b', 'sig', 'absorb', 'fly', 'write', 'grow', 'back'], G = { join:0, a:1, b:2, sig:3, absorb:4, fly:5, write:6, grow:7, back:8, end:9 }, fxDur = n => n === 'sig' ? (FX.sig1 ? FX.t.sig : 0) : n === 'back' ? (FX.sig2 ? FX.t.back : 0) : FX.t[n], DEEP = 4, ease = k => k*k*(3-2*k), back = k => { const c = .6, u = k-1; return 1+(c+1)*u*u*u+c*u*u; };
fill(FX, { kind:'b', look:'b', sig1:true, sig2:true, dim:true, t:{} }); fill(FX.t, { join:.5, a:1.1, b:1.4, sig:.7, absorb:.8, fly:.9, write:.8, grow:.9, back:.7 });   // 同じ物(window.__fx)を埋めるだけにする。ページの側が後から値を変えても、そのまま効くように。   // 各段の長さ(秒)。ページの側(設定の「Short FX」、見本のつまみ)が、先に window.__fx に入れた値を優先する
let fx = null, poseD = null;
function fxBoxes(stage) { const pl = cvL.parentElement, pr = cvR.parentElement, tr = (b, t) => { b.style.position = 'relative'; b.style.transition = t ? `transform ${t}s` : 'none'; };
  if (stage < 0) { for (const b of [pl, pr]) { b.style.transition = 'none'; b.style.transform = b.style.zIndex = b.style.opacity = b.style.filter = b.style.boxShadow = ''; } return; }
  if (stage === 0) { const dx = (pr.getBoundingClientRect().left-pl.getBoundingClientRect().left)/2; tr(pl, FX.t.join); tr(pr, FX.t.join); pl.style.transform = `translateX(${dx}px)`; pr.style.transform = `translateX(${-dx}px)`; pl.style.zIndex = 2; pr.style.zIndex = 1; }   // 2つの枠が、真ん中で重なる
  if (stage === G.b) { pl.style.zIndex = 1; pr.style.zIndex = 2; }   // 同じ場所で、右の映像に切り替わる
  if (stage === G.sig) { pl.style.zIndex = 2; tr(pr, 0); pr.style.opacity = 0; pr.style.transform = `translateX(${main.clientWidth}px)`; }   // 真ん中の枠は、左の映像の枠(黒)になって砂嵐。右の枠は、画面の外の右で待つ
  if (stage === G.fly) { tr(pl, .45); tr(pr, .45); pl.style.transform = ''; pr.style.opacity = ''; pr.style.transform = ''; } }   // 真ん中の枠が左へ収まり、右の枠が画面の外から入ってくる
function fxStart(ns) { fx = { key:cand, e:ent(cand), ns, t0:performance.now(), stage:0, k:0, hide:false, legZ:0, d0:walk.total }; fx.tDim = fx.t0; phase = 'fx'; fxBoxes(0); ui(); }
function distAt(p) { let best = 0, bd = 1e9; for (const q of walk.segs) { const k = Math.max(0, Math.min(q.len, (p[0]-q.a[0])*q.dir[0]+(p[1]-q.a[1])*q.dir[1])), dx = q.a[0]+q.dir[0]*k-p[0], dy = q.a[1]+q.dir[1]*k-p[1]; if (dx*dx+dy*dy < bd) { bd = dx*dx+dy*dy; best = q.d+k; } } return best; }
function fxStep(now) { if (!fx) return; const T = FX.t, e = fx.e; let s = (now-fx.t0)/1000, i = 0; while (i < FXN.length && s >= fxDur(FXN[i])) { s -= fxDur(FXN[i]); i++; }
  while (fx.stage < i) { const g = ++fx.stage; if (g < G.end) fxBoxes(g);
    if (g === G.a) walkD = Math.max(walk.from, walk.total-T.a*WALK); if (g === G.b) fx.cut = now;
    if (g === G.fly) { const old = new Set(roads.map(r => r.id)); fx.from = e.pos.slice(); order.push(fx.key); cand = null; setState(fx.ns, false); fx.to = e.pos.slice(); for (const r of roads) r.fxNew = !old.has(r.id); }
    if (g === G.end) { e.pos = fx.to.slice(); for (const r of roads) { r.fxNew = false; r.z = 0; } walkD = Math.min(walk.total, Math.max(fx.d0, walk.from)); poseD = null; cand = st.goal ? 'goal' : null; phase = 'play'; fx = null; blankR = true; fxBoxes(-1); selT0 = now; ui(); return; } }
  const k = fx.k = s/Math.max(.001, fxDur(FXN[i])), g = fx.stage, B = FX.kind !== 'a';
  if (g === G.fly) { const q = ease(k); e.pos = [fx.from[0]+(fx.to[0]-fx.from[0])*q, fx.from[1]+(fx.to[1]-fx.from[1])*q]; } else if (g > G.fly) e.pos = fx.to.slice();
  fx.hide = g === G.absorb ? k >= .4 : g === G.fly ? true : g === G.write ? B && k < .3 : false;
  fx.legZ = g === G.absorb ? -DEEP*ease(k) : g === G.fly || g === G.write ? -DEEP : g === G.grow ? -DEEP*(1-back(k)) : 0;
  { const pl = cvL.parentElement, pr = cvR.parentElement, drone = g > G.sig || (g === G.sig && k > .4), dim = FX.dim && drone ? (g === G.back ? .35+.65*ease(k) : .35) : 1;   // ドローンの周りの動きが始まったら、映像の枠も薄くする。信号が帰ってくるにつれて、元に戻る
    for (const b of [pl, pr]) b.style.filter = dim < 1 ? `opacity(${dim})` : ''; }   // 信号の始まりと終わりで、映像の枠が光る
  for (const r of roads) r.z = r.fxNew ? (g === G.grow ? -DEEP*(1-back(k)) : g > G.grow ? 0 : -DEEP) : g === G.absorb && r.own === fx.key ? -DEEP*ease(k) : 0; }
function fxHero(now) { const g = fx.stage, e = fx.e, c = [e.pos[0]+.5, e.pos[1]+.5]; if (g < 2) { poseD = null; return heroAt(); } if (g > 2) return null;   // 空間が消えてから、演出が終わるまで、主人公は出さない
  const u = (now-fx.cut)/1000*WALK, d = u-LOOPM-.5, h = d < 0 ? e.inH : e.outH; poseD = u; return { x:c[0]+h[0]*d, y:c[1]+h[1]*d, fx:h[0], fy:h[1], edge:d > .5 && ext[fx.key] && ext[fx.key].fwd ? ext[fx.key].fwd.edge : null }; }   // 右の映像:入ってきて、通り抜けて、歩き去る(いつもの映像と同じ)
function leadPath(e, cv, W) { const b = cv.parentElement.getBoundingClientRect(), m = main.getBoundingClientRect(), eye = P2(...eyeOf(e)), end = [b.left-m.left+b.width/2-geo.tx, b.top-m.top-geo.ty];
  const obs = ents.filter(o => o !== e).flatMap(o => { const r = rectOf(o), q = P2(...eyeOf(o)); return [{ X0:r.X0-4, X1:r.X1+4, Y0:r.Y0-4, Y1:r.Y1+4 }, { X0:q[0]-12, X1:q[0]+12, Y0:q[1]-12, Y1:q[1]+16 }]; }); { const pe = $('prog'); if (pe) { const r = pe.getBoundingClientRect(); obs.push({ X0:r.left-m.left-geo.tx-6, X1:r.right-m.left-geo.tx+6, Y0:r.top-m.top-geo.ty-6, Y1:r.bottom-m.top-geo.ty+6 }); } }   // 順番の表示(見本のページにだけある)をよける
  return route([eye[0], eye[1]+10], end, obs, W, geo.tx); }
const SIGC = '#ffcf3a';   // 信号の色(ドローンと同じ黄色の、明るいもの)
function subPath(path, q0, q1) { const ls = path.slice(1).map((p, i) => Math.abs(p[0]-path[i][0])+Math.abs(p[1]-path[i][1])), sum = ls.reduce((a, b) => a+b, 0), a = Math.max(0, Math.min(1, Math.min(q0, q1)))*sum, b = Math.max(0, Math.min(1, Math.max(q0, q1)))*sum, out = [alongPath(path, a/sum)]; let d = 0;
  for (let i = 0; i < ls.length; i++) { d += ls[i]; if (d > a && d < b) out.push(path[i+1]); } out.push(alongPath(path, b/sum)); return out; }   // 道すじの一部(角も通る)
function alongPath(path, q) { const ls = path.slice(1).map((p, i) => Math.abs(p[0]-path[i][0])+Math.abs(p[1]-path[i][1])), sum = ls.reduce((a, b) => a+b, 0); let d = Math.max(0, Math.min(1, q))*sum; for (let i = 0; i < ls.length; i++) { if (d <= ls[i] || i === ls.length-1) { const u = ls[i] ? d/ls[i] : 0; return [path[i][0]+(path[i+1][0]-path[i][0])*u, path[i][1]+(path[i+1][1]-path[i][1])*u]; } d -= ls[i]; } return path[0]; }
function fxMarks(c, now, W) { const g = fx.stage, k = fx.k, B = FX.kind !== 'a', INK = '#2b2a27'; const { X0, X1, Y0, Y1 } = rectOf(fx.e), eye = P2(...eyeOf(fx.e)), sn = (x0, y0, x1, y1, a = 1) => { if (x1-x0 < 1 || y1-y0 < 1) return; c.save(); c.globalAlpha = a; c.fillStyle = toneCss(V.bg); c.fillRect(x0, y0, x1-x0, y1-y0); c.restore(); c.save(); c.globalAlpha = a; snow(c, x0, y0, x1-x0, y1-y0, SNOWK, now); c.restore(); },
    toEye = q => sn(X0+(eye[0]-5-X0)*q, Y0+(eye[1]-5-Y0)*q, X1+(eye[0]+5-X1)*q, Y1+(eye[1]+5-Y1)*q);
  if (FX.dim) { const lastG = FX.sig2 ? G.back : G.grow, a = Math.min(1, (now-fx.tDim)/250)*(g === lastG ? Math.min(1, (1-k)/.4) : 1)*.55, drone = g >= G.sig;   // ほかを薄くする:初めは、映像の枠の外をぜんぶ。ドローンの周りの動きが始まったら、関わる空間とドローンの所だけ穴を開ける
    c.save(); c.globalAlpha = Math.max(0, a); c.fillStyle = toneCss(V.bg); c.beginPath(); c.rect(-4000, -4000, 8000, 8000); if (drone) { if (!fx.hide) c.rect(X0-6, Y0-6, X1-X0+12, Y1-Y0+12); c.moveTo(eye[0]+18, eye[1]+2); c.arc(eye[0], eye[1]+2, 18, 0, Math.PI*2); } c.fill('evenodd'); c.restore(); }
  if (g < G.sig) return;
  if (g === G.absorb) { if (k < .4) sn(X0, Y0, X1, Y1, k/.4); else if (B) toEye(ease((k-.4)/.6)); else sn(X0, Y0+(Y1-Y0)*(k-.4)/.6, X1, Y1); }
  if (g === G.fly && B) sn(eye[0]-5, eye[1]-5, eye[0]+5, eye[1]+5);
  if (g === G.write) { if (B && k < .3) toEye(1-ease(k/.3)); else { const q = B ? (k-.3)/.7 : k; sn(X0, Y0+(Y1-Y0)*q, X1, Y1); c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(X0, Y0+(Y1-Y0)*q-1, X1-X0, 2); } }   // 書き込みの行は、白い線が上から下へ走る
  if (g === G.sig || g === G.back) { const path = leadPath(fx.e, cvL, W); c.save(); c.strokeStyle = INK; c.lineWidth = V.frame.w*1.2; c.lineJoin = 'miter'; c.beginPath(); path.forEach((v, n) => n ? c.lineTo(...v) : c.moveTo(...v)); c.stroke(); c.restore(); } }   // 引出し線そのもの。信号(膨らみ)は、いちばん上の層に描く(fxSwell)
// 信号:映像の枠の線と、引出し線を、ひと続きの線とみなして、線そのものが少し膨らみ、その膨らみが進む。
//   行き(sig):枠の下の真ん中から、左右に分かれて枠をのぼり、上の真ん中で1つになって、引出し線をドローンまで進む。帰り(back)は逆。
//   膨らみの中身(FX.look):a 墨のまま / b 砂嵐(映像が線を通っていく)/ c 黄色に、ざらつき
let fxTop = null, fxOff = null;
function fxSwell(now, W, H) { if (!fxTop) { fxTop = document.createElement('canvas'); fxTop.className = 'layer'; main.append(fxTop); fxOff = document.createElement('canvas'); }
  const dpr = Math.min(devicePixelRatio || 1, 2), c = fxTop.getContext('2d'); if (fxTop.width !== Math.round(W*dpr) || fxTop.height !== Math.round(H*dpr)) { fxTop.width = fxOff.width = Math.round(W*dpr); fxTop.height = fxOff.height = Math.round(H*dpr); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fxTop.width, fxTop.height); const g = fx ? fx.stage : -1; if (g !== G.sig && g !== G.back) return;
  const b = cvL.parentElement.getBoundingClientRect(), m = main.getBoundingClientRect(), x0 = b.left-m.left+1.5, x1 = b.right-m.left-1.5, y0 = b.top-m.top+1.5, y1 = b.bottom-m.top-1.5, xm = (x0+x1)/2;
  const line = leadPath(fx.e, cvL, W).map(p => [p[0]+geo.tx, p[1]+geo.ty]).reverse(), runs = [[[xm, y1], [x0, y1], [x0, y0], [xm, y0]], [[xm, y1], [x1, y1], [x1, y0], [xm, y0]]];   // 枠の左回りと右回り。どちらも、下の真ん中 → 上の真ん中
  const len = p => p.slice(1).reduce((a, v, i) => a+Math.hypot(v[0]-p[i][0], v[1]-p[i][1]), 0), LF = len(runs[0]), LL = len(line), SIG = 26, AMP = 5.5, k = fx.k, t = g === G.sig ? ease(k) : 1-ease(k), head = -SIG*2.5+(LF+LL+SIG*5)*t;
  const o = fxOff.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1; o.clearRect(0, 0, fxOff.width, fxOff.height); o.setTransform(dpr, 0, 0, dpr, 0, 0); o.lineCap = 'round'; o.strokeStyle = FX.look === 'c' ? SIGC : '#2b2a27';
  let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9; const swell = (pts, s0, base) => { let d = s0; for (let i = 1; i < pts.length; i++) { const a = pts[i-1], q = pts[i], L = Math.hypot(q[0]-a[0], q[1]-a[1]), n = Math.max(1, Math.ceil(L/3)); for (let j = 0; j < n; j++) { const u0 = j/n, u1 = (j+1)/n, sm = d+L*(u0+u1)/2, w = AMP*2*Math.exp(-(((sm-head)/SIG)**2));
        if (w > .4) { const ax = a[0]+(q[0]-a[0])*u0, ay = a[1]+(q[1]-a[1])*u0, qx = a[0]+(q[0]-a[0])*u1, qy = a[1]+(q[1]-a[1])*u1; o.lineWidth = base+w; o.beginPath(); o.moveTo(ax, ay); o.lineTo(qx, qy); o.stroke(); bx0 = Math.min(bx0, ax-9); by0 = Math.min(by0, ay-9); bx1 = Math.max(bx1, qx+9, ax+9); by1 = Math.max(by1, qy+9, ay+9); } } d += L; } };
  swell(runs[0], 0, 3); swell(runs[1], 0, 3); swell(line, LF, V.frame.w*1.2); if (bx1 < bx0) return;
  if (FX.look !== 'a') { o.globalCompositeOperation = 'source-atop'; o.globalAlpha = FX.look === 'c' ? .3 : .95; snow(o, bx0, by0, bx1-bx0, by1-by0, 1, now); o.globalAlpha = 1; o.globalCompositeOperation = 'source-over'; }   // 膨らみの中にだけ、粒をのせる
  c.drawImage(fxOff, 0, 0); }
// 引出し線の道すじ:縦と横だけで折れる。ほかのカメラ空間の枠とドローンを、できるだけ避ける
function route(a, b, obs, W, tx) { const hit = (p, q, r) => Math.max(p[0], q[0]) > r.X0 && Math.min(p[0], q[0]) < r.X1 && Math.max(p[1], q[1]) > r.Y0 && Math.min(p[1], q[1]) < r.Y1, cands = [];
  for (let y = a[1]+8; y < b[1]-6; y += 8) cands.push([a, [a[0], y], [b[0], y], b]);   // 縦 → 横 → 縦
  for (const x of [-tx+12, W-tx-12]) for (let y = Math.max(a[1], b[1]-60); y < b[1]-6; y += 10) cands.push([a, [x, a[1]], [x, y], [b[0], y], b]);   // 横(画面の端へ)→ 縦 → 横 → 縦
  let best = null, bs = 1e9; for (const c of cands) { let s = 0; for (let i = 1; i < c.length; i++) { s += (Math.abs(c[i][0]-c[i-1][0])+Math.abs(c[i][1]-c[i-1][1]))*.01; for (const r of obs) if (hit(c[i-1], c[i], r)) s += 10; } if (s < bs) { bs = s; best = c; } } return best || [a, [a[0], b[1]-8], [b[0], b[1]-8], b]; }
// 枠(上の層に平らに描く):左の映像の空間は太い線と角の印、選択中は太い線と映像の枠への引出し線、まだ繋いでいない空間は細い線。レンズから出る光が、枠の幅まで開く
function marks(c, now, W, H) { const F = V.frame, INK = '#2b2a27', rv = hex => [1,3,5].map(i => parseInt(hex.slice(i, i+2), 16)).join(','); if (phase === 'done') return;
  const last = lastEnt(), right = cand != null ? ent(cand) : null, rects = new Map(ents.map(e => [e, rectOf(e)]));
  for (const e of ents) { const on = e === last || e === right; if ((!on && connected(e)) || (fx && e === fx.e && fx.hide)) continue; const { X0, X1, Y0, Y1 } = rects.get(e), eye = P2(...eyeOf(e));
    const colr = e === last ? INK : F.color, rgbv = rv(colr); c.save(); c.globalAlpha = on ? 1 : .5;   // 左の映像の組(空間の枠・引出し線・映像の枠)は黒、選択中の組は赤
    { const out = eye[0] < X0 || eye[0] > X1 || eye[1] < Y0 || eye[1] > Y1, cx = (X0+X1)/2-eye[0], cy = (Y0+Y1)/2-eye[1]; let pa, pb;
      if (out) { const cs = [[X0,Y0],[X1,Y0],[X1,Y1],[X0,Y1]].map(p => ({ p, a:Math.atan2(cx*(p[1]-eye[1])-cy*(p[0]-eye[0]), cx*(p[0]-eye[0])+cy*(p[1]-eye[1])) })).sort((u, v) => u.a-v.a); pa = cs[0].p; pb = cs[3].p; } else { pa = [X0, Y0]; pb = [X1, Y0]; }
      const gr = c.createLinearGradient(eye[0], eye[1], (pa[0]+pb[0])/2, (pa[1]+pb[1])/2); gr.addColorStop(0, `rgba(${rgbv},${F.fan})`); gr.addColorStop(1, `rgba(${rgbv},${F.fan*.15})`); c.fillStyle = gr; c.beginPath(); c.moveTo(...eye); c.lineTo(...pa); c.lineTo(...pb); c.closePath(); c.fill(); }
    if (e === right && selSnow) snow(c, X0, Y0, X1-X0, Y1-Y0, SNOWK, now);   // 選択中:繰り返すたびに、枠の中が一瞬砂嵐になる
    c.strokeStyle = c.fillStyle = colr; const lw = F.w*(on ? 1.5 : .7); c.lineWidth = lw; c.strokeRect(X0, Y0, X1-X0, Y1-Y0);
    if (e === last) { const t = Math.max(3, (X1-X0)*.07), L2 = Math.max(6, (X1-X0)*.17); for (const [cx, cy, sx, sy] of [[X0,Y0,1,1],[X1,Y1,-1,-1]]) { c.lineWidth = lw*2; c.beginPath(); c.moveTo(cx+sx*L2, cy); c.lineTo(cx, cy); c.lineTo(cx, cy+sy*L2); c.stroke(); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx+sx*t, cy); c.lineTo(cx, cy+sy*t); c.closePath(); c.fill(); } }
    if (!on && e.kind === 'space' && phase === 'play') { const p = ((now/1000+e.key*1.3) % 3.6)/.9; if (p < 1) { const d = p*14; c.globalAlpha = (1-p)*.6; c.lineWidth = 1.2; c.strokeRect(X0-d, Y0-d, X1-X0+2*d, Y1-Y0+2*d); } }   // ときどき、枠から外へパルスが出る(押せる、の合図)
    c.restore(); }
  // ドローンから、映像の枠へ引出し線(左:最後に繋いだ空間 → 左の枠。右:選択中 → 右の枠)
  const lead = (e, cv, colr) => { const path = leadPath(e, cv, W); c.save(); c.strokeStyle = c.fillStyle = colr; c.lineWidth = F.w*1.2; c.lineJoin = 'miter'; c.beginPath(); path.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); c.fillRect(path[0][0]-3, path[0][1]-3, 6, 6); c.restore(); };
  if (phase !== 'clear' && !fx) { lead(last, cvL, INK); if (right) lead(right, cvR, F.color); } }

// ---- 操作 ----
bx.addEventListener('pointerdown', ev => { if (!L) return; const r = bx.getBoundingClientRect(), x = ev.clientX-r.left-geo.tx, y = ev.clientY-r.top-geo.ty;
  const hit = ents.filter(e => e.kind === 'space' && !order.includes(e.key)).find(e => { const q = rectOf(e), c = P2(...eyeOf(e)); return (x > q.X0-6 && x < q.X1+6 && y > q.Y0-6 && y < q.Y1+6) || Math.hypot(x-c[0], y-c[1]) < 22; });   // 空間か、そのカメラを押す
  if (hit) select(hit.key); });
cvL.parentElement.addEventListener('click', () => { if (phase === 'play' && walk) walkD = walk.from; });   // 左の映像を押す:最後の映像を、もう1度だけ見る
bGo.addEventListener('click', connect); bUndo.addEventListener('click', undo); $('again').addEventListener('click', again);

// ---- 始める ----
const img = src => new Promise((ok, ng) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ng(new Error('読み込めない:'+src)); im.src = new URL('../../assets/tex/'+src, import.meta.url); });
const q = new URLSearchParams(location.search), stageNo = (q.get('stage') || '1').padStart(2, '0');
try { R = createRenderer(glc);
  const [stage, ao, nrm, metal] = await Promise.all([fetch(new URL(`../data/stages/${stageNo}.json`, import.meta.url)).then(r => r.json()), img('paving-ao.jpg'), img('paving-normal.jpg'), img('metal-mix.jpg')]);
  R.texture('stone', rawTex(ao).light); R.texture('stoneN', nrm); R.texture('metal', rawTex(metal).light);
  Object.assign(THEMES.arch.col, { walk:V.walk, cap:V.side, side:V.side, sideD:mixHex(V.side, V.shade, V.shadeAmount), rail:V.side, railD:mixHex(V.side, V.shade, V.shadeAmount) }); THEMES.arch.ins = V.legIn; THEMES.arch.rh = V.rail.h; THEMES.arch.rt = V.rail.t;
  const an = (-45+V.shadow.angle)*Math.PI/180; SUN[0] = V.shadow.len*Math.cos(an); SUN[1] = V.shadow.len*Math.sin(an); R.setSun();
  setPat(+(q.get('look') || 2));
  L = buildLevel(stage); N = L.size; R.setLight([0, 0, -2], N*2); M.other = heroWalkFrames(OTHER, HH, 16).map(d => R.mesh(d)); M.grid = R.mesh(gridPlane(.004, [-N, N, -N, N])); ents = makeEnts(); walkD = -INTRO;
  if (L.problems.length) { elMsg.textContent = 'このステージは、まだ遊べません:' + L.problems.join(' / '); elMsg.hidden = false; }
  setState(stateOf(L, order), false); prev = performance.now(); requestAnimationFrame(frame);
  // 確かめ用(tools/check):空間の画面上の場所、今の状態。前の見た目の遊べる版と同じ形
  window.__play = { ready:true, at:key => { const r = bx.getBoundingClientRect(), b = rectOf(ent(key)); return [r.left+geo.tx+(b.X0+b.X1)/2, r.top+geo.ty+(b.Y0+b.Y1)/2]; }, state:() => ({ order:order.slice(), cand, phase, fails, goal:st.goal, problems:L.problems, spaces:ents.filter(e => e.kind === 'space').length }), select, connect, undo, again, view:() => { const e = (phase === 'clear' || phase === 'done') && frame.follow ? frame.follow : lastEnt(); return e.key; }, fx:() => fx ? fx.stage : -1 };
} catch (e) { elMsg.textContent = 'この端末では表示できません:' + e.message; elMsg.hidden = false; console.error('新しい見た目の遊べる版:', e.message); }
