// 橋の部品を、箱庭と同じ並行投影で描く(2D)。面の模様は、面の向きごとに傾けて貼る。
//   paint(ctx, scale, items, view)
//   items:rule.js の部品に、ghost(描かないが水面に影は落とす。3D で別に描く部品)、alpha(透け具合)、noShadow(影を落とさない)、off [dx,dy,dz](かたまりの今のずれ)、grp(かたまりの名前。影を落とし合う仲間)、theme、lit(色を付けるか)、col(色の差し替え)を足したもの。{ kind:'fn', b, draw(ctx, scale, P) } は自前で描くもの(カメラ、人物)
//   view:{ rev 模様の中身を変えたら増やす番号, cache false なら毎コマ描き直す, tex 模様の一覧, mode 重ね方('none'|'multiply'|'overlay'|'soft-light'|'hard-light'|'color-burn'), strength 0〜1, texScale 模様1枚が占めるマスの数,
//          two 大きさの違う模様をもう1枚重ねる, line 線の太さ(0 はなし), fixed 'world' ステージに固定 | 'chunk' かたまりに固定,
//          byTex { 模様の名前:{ strength, texScale } }(模様ごとに強さと大きさを変える), noise { tex, strength, scale }(面に重ねるノイズ),
//          det 細部(detail.js の D), shadow { on 'none'|'water' 水面だけ|'all' 水面と床, style 'solid'|'hatch'|'dots'|'grain', alpha 濃さ, cool 青みか, color 色の指定, soft 縁のぼかし(水面の影) } }
import { K, mix } from '../camera-space/base.js';
import { THEMES, U } from './rule.js';
import { decorate, rng, seedOf, shadowTile, hull } from './detail.js';

export const INK = '#2b2a27', PAPER = '#efeadf', SUN = [.5, -.5];   // SUN(中身は書き換えてよい):高さ1につき、影が伸びる向きと長さ(光は左から。右下を向く面が陰になるのと合う)
let g = null, s = 20, V = null, GR = null;
const P = (x, y, z) => [(x-y)*K*s, ((x+y)*.5-z)*s];
const pats = new WeakMap();
function pattern(cv) { let p = pats.get(cv); if (!p) pats.set(cv, p = g.createPattern(cv, 'repeat')); return p; }
const BURN = m => m === 'multiply' || m === 'color-burn';

// 描く順:奥のものから。箱どうしが重ならない限り、どちらが手前かは箱の位置だけで決まる
export function order(items) { const n = items.length, B = items.map(it => { const b = it.b, o = it.off || [0,0,0]; return [b.x0+o[0], b.x1+o[0], b.y0+o[1], b.y1+o[1], b.z0+o[2], b.z1+o[2]]; });
  const e = 1e-6, behind = (a, b) => a[1] <= b[0]+e || a[3] <= b[2]+e || a[5] <= b[4]+e, next = Array.from({ length:n }, () => []), deg = new Int32Array(n);
  for (let i = 0; i < n; i++) for (let j = i+1; j < n; j++) { const ab = behind(B[i], B[j]), ba = behind(B[j], B[i]); if (ab && !ba) { next[i].push(j); deg[j]++; } else if (ba && !ab) { next[j].push(i); deg[i]++; } }
  const depth = B.map(b => b[0]+b[1]+b[2]+b[3]+b[4]+b[5]), done = new Uint8Array(n), out = [];
  for (let k = 0; k < n; k++) { let best = -1; for (let i = 0; i < n; i++) if (!done[i] && deg[i] <= 0 && (best < 0 || depth[i] < depth[best])) best = i;
    if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || depth[i] < depth[best])) best = i;   // 輪になったとき(ふつうは起きない)は、奥から
    done[best] = 1; out.push(items[best]); for (const j of next[best]) deg[j]--; }
  return out; }

const fadeC = new Map();
const fade = c => { let v = fadeC.get(c); if (!v) { const h = [1,3,5].map(i => parseInt(c.slice(i, i+2), 16)), y = Math.round(h[0]*.3+h[1]*.59+h[2]*.11).toString(16).padStart(2, '0'); fadeC.set(c, v = mix('#'+y+y+y, PAPER, .72)); } return v; };
function shadowStyle(ctx, m, e) { const sh = V.shadow; if (sh.style === 'solid') return sh.color || (sh.cool ? '#1c2642' : '#1e1812');   // 影の塗り。模様は、水平な面に寝かせた形に傾ける
  const pt = ctx.createPattern(shadowTile(sh.style, sh.cool), 'repeat'); pt.setTransform(new DOMMatrix([K*m, .5*m, -K*m, .5*m, e[0], e[1]])); return pt; }
// 面を1つ塗る。pts は立体の点(ずれを足した後)。plane は面の向き('z' 上、'x' 右下、'y' 左下)、at はその面の場所。O は模様の原点。I は細部のための面の情報(detail.js)、o はずれ
function face(pts, base, plane, at, tex, O, k, I, o) { const q = pts.map(p => P(...p));
  g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = base; g.fill();
  if (!V.line) { g.strokeStyle = base; g.lineWidth = .7; g.stroke(); }
  const T = tex && V.tex[tex], ov = V.byTex && V.byTex[tex], st = (ov ? ov.strength : V.strength)*k, wu0 = ov ? ov.texScale : V.texScale, nz = V.noise && V.noise.strength > 0 && k > 0 && V.tex[V.noise.tex];   // byTex:模様ごとの強さと大きさ。noise:面に重ねるノイズ
  if (T && V.mode !== 'none' && (st > 0 || nz)) { g.save(); g.globalCompositeOperation = V.mode;
    const lay = (tx, wu, alpha, sh) => { if (alpha <= 0) return; const cv = BURN(V.mode) ? tx.light : tx.mid, m = wu/tx.size*s, oo = [O[0]+sh, O[1]+sh*1.7, O[2]+sh*.6];   // m:模様の1画素が画面で占める大きさ
      const e = plane === 'z' ? P(oo[0], oo[1], at) : plane === 'x' ? P(at, oo[1]+.37*wu, oo[2]) : P(oo[0]+.71*wu, at, oo[2]);   // 向きごとに模様の位置をずらす(角で同じ柄が並ばない)
      const M = plane === 'z' ? [K*m, .5*m, -K*m, .5*m] : plane === 'x' ? [K*m, -.5*m, 0, m] : [K*m, .5*m, 0, m];
      const pt = pattern(cv); pt.setTransform(new DOMMatrix([...M, e[0], e[1]])); g.globalAlpha = Math.min(1, alpha); g.fillStyle = pt; g.fill(); };
    lay(T, wu0, st, 0); if (V.two) lay(V.tex.blotch, wu0*3.7, st*.8, 1.3); if (nz) lay(nz, V.noise.scale, V.noise.strength*k, 0);
    g.restore(); }
  if (I && o) { const deco = V.det && (I.lit !== false || I.inner) && plane !== 'z', cast = plane === 'z' && I.cast && I.cast.length && V.shadow && V.shadow.on === 'all';
    if (deco || cast) { g.save(); g.clip();   // ここから先は、面の上の座標(u 横、v 高さ)で描く
      const e = plane === 'z' ? P(o[0], o[1], at) : plane === 'x' ? P(at, o[1], o[2]) : P(o[0], at, o[2]);
      if (plane === 'z') g.transform(K*s, .5*s, -K*s, .5*s, e[0], e[1]); else g.transform(plane === 'x' ? -K*s : K*s, .5*s, 0, -s, e[0], e[1]);
      if (deco) decorate(g, s, plane, I, I.lit === false ? { shade:V.det.shade } : V.det);
      if (cast) { g.beginPath(); for (const b of I.cast) { const c = []; for (const z of [Math.max(b.z0, I.at), b.z1]) for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) c.push([x+SUN[0]*(z-I.at), y+SUN[1]*(z-I.at)]);
          hull(c).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }
        const sh = V.shadow; g.globalAlpha = sh.alpha; if (sh.style === 'solid') g.fillStyle = shadowStyle(g); else { const pt = g.createPattern(shadowTile(sh.style, sh.cool), 'repeat'); pt.setTransform(new DOMMatrix().scale(1.2/s)); g.fillStyle = pt; } g.fill('nonzero'); }
      g.restore(); g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); } }
  if (V.line) { g.strokeStyle = INK; g.lineWidth = V.line; g.lineJoin = 'round'; g.stroke(); } }

const TONE = { lamp:['cap','cap','cap',0], deck:['walk','side','sideD',0], rail:['cap','rail','railD',.6], post:['cap','rail','railD',.6], pier:['cap','side','sideD',.6], girder:['cap','side','sideD',.6] };
function tones(it) { if (it.col) return { z:it.col[0], y:it.col[1], x:it.col[2], tex:it.tex || null, kz:it.tex ? 1 : 0, k:1 };
  const th = THEMES[it.theme], t = TONE[it.part] || TONE.pier, f = it.lit === false ? fade : c => c, k = it.lit === false ? .4 : 1;
  return { z:f(th.col[t[0]]), y:f(th.col[t[1]]), x:f(th.col[t[2]]), tex:th.tex, kz:t[3]*k, k }; }
// 欠け:角や縁が、小さな立方体の形に欠ける。欠けた所に見える3つの面(床・2つの壁)を、上から描く
function chips(it, t, W) { const b = it.b, dx = b.x1-b.x0, dy = b.y1-b.y0, dz = b.z1-b.z0, r = rng(seedOf(b.x0, b.y0, b.z0, 99)), amt = V.det.amount || 1;
  const quad = (pts, col, sh) => { const q = pts.map(p => P(...W(...p))); g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = col; g.fill(); g.fillStyle = `rgba(26,32,50,${sh})`; g.fill(); };
  const cube = (x, y, z, c) => { quad([[x,y,z],[x+c,y,z],[x+c,y+c,z],[x,y+c,z]], t.z, .14); quad([[x,y,z],[x,y+c,z],[x,y+c,z+c],[x,y,z+c]], t.x, .1); quad([[x,y,z],[x+c,y,z],[x+c,y,z+c],[x,y,z+c]], t.y, .16); };
  const size = lim => { const c = [U/2, U/4, U/4, U/8][Math.floor(r()*4)]; return c <= lim+1e-9 ? c : (U/8 <= lim+1e-9 ? U/8 : 0); };
  const rate = { pier:1.3, girder:.5, rail:.5, post:.3 }[it.part] || 0; if (!rate) return;
  for (let i = 0, n = Math.floor(dz*2.2*rate*amt+r()); i < n; i++) { const c = size(Math.min(dx, dy)/2); if (c && dz > c*2.5) cube(b.x1-c, b.y1-c, b.z0+r()*(dz-c), c); }                        // 手前の縦の角
  if (it.part !== 'girder') { for (let i = 0, n = Math.floor(dx*2.4*rate*amt+r()*.8); i < n; i++) { const c = size(Math.min(dy, dz)/2); if (c && dx > c*2) cube(b.x0+r()*(dx-c), b.y1-c, b.z1-c, c); }   // 上の縁(左下の面との境)
    for (let i = 0, n = Math.floor(dy*2.4*rate*amt+r()*.8); i < n; i++) { const c = size(Math.min(dx, dz)/2); if (c && dy > c*2) cube(b.x1-c, b.y0+r()*(dy-c), b.z1-c, c); } } }                     // 上の縁(右下の面との境)
function drawItem(it, o) { const O = V.fixed === 'chunk' ? [o[0]+(it.seed || 0), o[1]+(it.seed || 0)*.6, o[2]] : [0,0,0];
  if (it.kind === 'fn') { it.draw(g, s, (x, y, z) => P(x+o[0], y+o[1], z+o[2])); return; }
  const t = tones(it), W = (x, y, z) => [x+o[0], y+o[1], z+o[2]], deco = !it.col, lit = it.lit;
  if (it.kind === 'box') { const b = it.b, part = it.part;
    const cast = part === 'deck' && GR ? (GR.get(it.grp) || []).filter(c => c !== b && c.z1 > b.z1+1e-6 && c.z0 >= b.z1-1e-6) : null;
    face([W(b.x0,b.y0,b.z1), W(b.x1,b.y0,b.z1), W(b.x1,b.y1,b.z1), W(b.x0,b.y1,b.z1)], t.z, 'z', b.z1+o[2], t.tex, O, t.kz, cast && { at:b.z1, cast, lit }, o);
    face([W(b.x0,b.y1,b.z1), W(b.x1,b.y1,b.z1), W(b.x1,b.y1,b.z0), W(b.x0,b.y1,b.z0)], t.y, 'y', b.y1+o[1], t.tex, O, t.k, deco && { part, rect:[b.x0,b.x1,b.z0,b.z1], at:b.y1, tones:{ self:t.y, other:t.x, top:t.z }, lit }, o);
    face([W(b.x1,b.y0,b.z1), W(b.x1,b.y1,b.z1), W(b.x1,b.y1,b.z0), W(b.x1,b.y0,b.z0)], t.x, 'x', b.x1+o[0], t.tex, O, t.k, deco && { part, rect:[b.y0,b.y1,b.z0,b.z1], at:b.x1, tones:{ self:t.x, other:t.y, top:t.z }, lit }, o);
    if (deco && V.det && V.det.chip && lit !== false) chips(it, t, W); return; }
  // アーチ:トンネルの中に見える足の面 → 切り口(先が無いとき) → 手前の面(アーチの形)
  const { x, y, zb, prof } = it, zE = prof[prof.length-1][1], w0 = it.axis === 'x' ? x : y, ins = it.ins || 0, Wa = (px, py, pz) => W(px, y+ins+(py-y)*(1-2*ins), pz), Wb = (px, py, pz) => W(x+ins+(px-x)*(1-2*ins), py, pz);   // ins:床の縁から内側へ引っ込む量
  const sof = u => { for (let i = 0; i < prof.length-1; i++) if (u <= prof[i+1][0]+1e-9) { const a = prof[i], b = prof[i+1], d = b[0]-a[0]; return d < 1e-9 ? Math.max(a[1], b[1]) : Math.max(a[1], b[1], a[1]+(b[1]-a[1])*(u-a[0])/d); } return prof[prof.length-1][1]; };
  const solid = (u, v) => u > w0+.02 && u < w0+.98 && v < zb-.04 && (sof(u) <= .001 ? true : v > sof(u)+.1);
  // トンネルの中:足の面と、アーチの内側のうち立ち上がりが急な所(こちらを向くので見える)。下の線を1区間ずつ見て、上がる量が進む量より大きい区間を面にする
  const inner = f => { for (let i = 0; i < prof.length-1; i++) { const a = prof[i], b = prof[i+1]; if (b[1]-a[1] > b[0]-a[0]+1e-9) f(a, b); } };
  const In = (a, b, c0) => ({ inner:true, rect:[c0, c0+1, Math.min(a[1], b[1]), Math.max(a[1], b[1])], at:a[0], lit });
  if (it.axis === 'x') { inner((a, b) => face([Wa(a[0],y,a[1]), Wa(a[0],y+1,a[1]), Wa(b[0],y+1,b[1]), Wa(b[0],y,b[1])], t.x, 'x', a[0]+o[0], t.tex, O, t.k, In(a, b, y), o));
    if (it.endHi) face([Wa(x+1,y,zE), Wa(x+1,y+1,zE), Wa(x+1,y+1,zb), Wa(x+1,y,zb)], t.x, 'x', x+1+o[0], t.tex, O, t.k);
    face([Wa(x,y+1,zb), Wa(x+1,y+1,zb), ...prof.slice().reverse().map(p => Wa(p[0], y+1, p[1]))], t.y, 'y', y+1-ins+o[1], t.tex, O, t.k, { part:'arch', rect:[x,x+1,0,zb], at:y+1-ins, prof, solid, tones:{ self:t.y, other:t.x, top:t.z }, lit }, o); }
  else { inner((a, b) => face([Wb(x,a[0],a[1]), Wb(x+1,a[0],a[1]), Wb(x+1,b[0],b[1]), Wb(x,b[0],b[1])], t.y, 'y', a[0]+o[1], t.tex, O, t.k, In(a, b, x), o));
    if (it.endHi) face([Wb(x,y+1,zE), Wb(x+1,y+1,zE), Wb(x+1,y+1,zb), Wb(x,y+1,zb)], t.y, 'y', y+1+o[1], t.tex, O, t.k);
    face([Wb(x+1,y,zb), Wb(x+1,y+1,zb), ...prof.slice().reverse().map(p => Wb(x+1, p[0], p[1]))], t.x, 'x', x+1-ins+o[0], t.tex, O, t.k, { part:'arch', rect:[y,y+1,0,zb], at:x+1-ins, prof, solid, tones:{ self:t.x, other:t.y, top:t.z }, lit }, o); } }

// 部品ごとに、模様まで描いた小さな絵を取っておき、毎コマはそれを置くだけにする(模様を毎コマ貼り直すと重い)。
// 描き直すのは、見た目の設定・大きさが変わったときと、「ステージに固定」で動いている間(模様が面の上を滑るので)
const caches = new WeakMap(), ZERO = [0,0,0];
function sprite(it, T, sprites) { const o = it.off || ZERO, world = V.fixed === 'world';
  const sig = [s, T.a, T.e, T.f, V.mode, V.strength, V.texScale, V.two, V.line, V.fixed, V.rev || 0, V.key, it.lit, world ? o.join() : ''].join('|');
  let sp = sprites.get(it); if (sp && sp.sig === sig) return sp;
  const b = it.b, xs = [], ys = []; for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) { const q = P(x+o[0], y+o[1], z+o[2]); xs.push(q[0]); ys.push(q[1]); }
  const ox = Math.floor(T.e+T.a*Math.min(...xs))-3, oy = Math.floor(T.f+T.d*Math.min(...ys))-3, w = Math.ceil(T.e+T.a*Math.max(...xs))+3-ox, h = Math.ceil(T.f+T.d*Math.max(...ys))+3-oy;
  const cv = (sp && sp.cv) || document.createElement('canvas'); cv.width = Math.max(1, w); cv.height = Math.max(1, h);
  const main = g; g = cv.getContext('2d'); g.setTransform(T.a, 0, 0, T.d, T.e-ox, T.f-oy); drawItem(it, o); g = main;
  sp = { sig, cv, ox, oy, at:P(...o) }; sprites.set(it, sp); return sp; }
// 水面(高さ0)に落ちる影:すべての部品の形を、光の向きに沿って水面へ写す。重なっても濃くならないよう、いったん別の紙に真っ黒で描いてから、色や模様を付けて重ねる
function groundShadow(items, T, C) { const sh = V.shadow, W = g.canvas.width, H = g.canvas.height, sig = [s, T.a, T.e, T.f, W, H, sh.style, sh.cool, sh.color, sh.soft, SUN.join(), items.map(it => it.kind === 'fn' || it.part === 'water' || it.noShadow ? '' : (it.off || ZERO).join()).join(';'), items.length].join('|');
  if (!C.sh || C.sh.sig !== sig) { const cv = (C.sh && C.sh.cv) || document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.setTransform(T.a, 0, 0, T.d, T.e, T.f); c.fillStyle = '#000';
    const poly = pts => { c.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1], 0); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); c.fill(); }, dn = (x, y, z) => [x+SUN[0]*z, y+SUN[1]*z];
    for (const it of items) { if (it.kind === 'fn' || it.part === 'water' || it.noShadow) continue; const o = it.off || ZERO, b = it.b;
      if (it.kind === 'box') { const pts = []; for (const z of [b.z0, b.z1]) for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) pts.push(dn(x+o[0], y+o[1], z+o[2])); poly(hull(pts)); continue; }
      const ring = [[it.axis === 'x' ? it.x : it.y, it.zb], [(it.axis === 'x' ? it.x : it.y)+1, it.zb], ...it.prof.slice().reverse()], at = (u, v, z) => it.axis === 'x' ? dn(u+o[0], v+o[1], z+o[2]) : dn(v+o[0], u+o[1], z+o[2]), c0 = (it.axis === 'x' ? it.y : it.x)+(it.ins || 0), c1 = c0+1-2*(it.ins || 0);
      poly(ring.map(p => at(p[0], c0, p[1]))); poly(ring.map(p => at(p[0], c1, p[1])));   // アーチ:形の両端と、その間をつなぐ帯
      ring.forEach((p, i) => { const q = ring[(i+1)%ring.length]; poly([at(p[0], c0, p[1]), at(q[0], c0, q[1]), at(q[0], c1, q[1]), at(p[0], c1, p[1])]); }); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = shadowStyle(c, T.a*1.2, [T.e, T.f]); c.fillRect(0, 0, W, H);
    if (sh.soft > 0) { const f = 1+sh.soft*3, t = C.tmp || (C.tmp = document.createElement('canvas')), tc = t.getContext('2d'); t.width = Math.max(1, Math.round(W/f)); t.height = Math.max(1, Math.round(H/f));   // 縁をぼかす:小さく写してから、元の大きさに戻す
      tc.drawImage(cv, 0, 0, t.width, t.height); c.globalCompositeOperation = 'copy'; c.drawImage(t, 0, 0, W, H); }
    C.sh = { cv, sig }; }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = sh.alpha; g.drawImage(C.sh.cv, 0, 0); g.restore(); }
export function paint(ctx, scale, items, view) { g = ctx; s = scale; V = view; const T = g.getTransform(); V.key = JSON.stringify([V.det || 0, V.shadow || 0, V.byTex || 0, V.noise || 0, SUN]);
  let C = caches.get(ctx); if (!C) caches.set(ctx, C = { sprites:new WeakMap() });
  GR = new Map(); for (const it of items) if (it.kind === 'box' && it.part !== 'water' && it.grp) { if (!GR.has(it.grp)) GR.set(it.grp, []); GR.get(it.grp).push(it.b); }
  const shadow = V.shadow && V.shadow.on !== 'none' && V.shadow.alpha > 0, list = order(items.filter(it => !it.ghost)), hasWater = list.some(it => it.part === 'water');
  if (shadow && !hasWater) groundShadow(items, T, C);
  for (const it of list) { const o = it.off || ZERO;
    if (it.kind === 'fn' || view.cache === false) drawItem(it, o);
    else { const sp = sprite(it, T, C.sprites), now = P(...o); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); if (it.alpha !== undefined) g.globalAlpha = it.alpha; g.drawImage(sp.cv, sp.ox+T.a*(now[0]-sp.at[0]), sp.oy+T.d*(now[1]-sp.at[1])); g.restore(); }
    if (shadow && it.part === 'water') groundShadow(items, T, C); } }
export function project(x, y, z, scale) { return [(x-y)*K*scale, ((x+y)*.5-z)*scale]; }

// 監視カメラ(仮の形):下から伸びる柱、黄色い札、腕、ひさしの付いた箱、コード。at は柱の足元、look は映す先。部品の一覧を返す
export function cameraItems(at, look, Hp) { const pw = .035, pole = { kind:'box', part:'pole', b:{ x0:at[0]-pw, x1:at[0]+pw, y0:at[1]-pw, y1:at[1]+pw, z0:0, z1:Hp }, col:['#5b6064','#4a4f53','#33373a'] };
  const sign = { kind:'box', part:'sign', b:{ x0:at[0]-.13, x1:at[0]+.13, y0:at[1]+pw, y1:at[1]+pw+.02, z0:Hp-.62, z1:Hp-.36 }, col:['#f4c21f','#f4c21f','#caa013'] };
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], nm = a => { const l = Math.hypot(...a); return a.map(v => v/l); };
  const top = [at[0], at[1], Hp], f0 = nm([look[0]-at[0], look[1]-at[1], 0]), pos = [at[0]+f0[0]*.16, at[1]+f0[1]*.16, Hp+.24], f = nm(sub(look, pos)), r = nm(cr([0,0,1], f)); let u = cr(f, r); if (u[2] < 0) u = u.map(v => -v);
  const pt = (a, b, c) => [0,1,2].map(i => pos[i]+f[i]*a+r[i]*b+u[i]*c);
  const solid = (g2, P2, a0, a1, w, c0, c1, cols) => { const v = [pt(a1,-w,c0), pt(a1,w,c0), pt(a1,w,c1), pt(a1,-w,c1), pt(a0,-w,c0), pt(a0,w,c0), pt(a0,w,c1), pt(a0,-w,c1)], mid = pt((a0+a1)/2, 0, (c0+c1)/2);
    for (const [fc, ci] of [[[0,1,2,3],0],[[4,5,6,7],1],[[0,1,5,4],2],[[2,3,7,6],3],[[1,2,6,5],4],[[3,0,4,7],4]]) { const cen = [0,1,2].map(i => fc.reduce((t, k) => t+v[k][i], 0)/4), n = sub(cen, mid); if (n[0]+n[1]+n[2] <= 0) continue;
      const q = fc.map(k => P2(...v[k])); g2.beginPath(); q.forEach((p, i) => i ? g2.lineTo(p[0], p[1]) : g2.moveTo(p[0], p[1])); g2.closePath(); g2.fillStyle = cols[ci] === 'side' ? (n[0] > n[1] ? cols[5] : cols[4]) : cols[ci]; g2.fill(); g2.strokeStyle = g2.fillStyle; g2.lineWidth = .6; g2.stroke(); } };
  const head = { kind:'fn', part:'camera', b:{ x0:pos[0]-.38, x1:pos[0]+.38, y0:pos[1]-.38, y1:pos[1]+.38, z0:Hp, z1:Hp+.6 }, draw(g2, sc, P2) {
    const ln = (a, b, w, c) => { g2.strokeStyle = c; g2.lineWidth = w; g2.lineCap = 'round'; g2.beginPath(); g2.moveTo(...P2(...a)); g2.lineTo(...P2(...b)); g2.stroke(); };
    ln(top, pt(-.04, 0, -.08), Math.max(2, sc*.05), '#4a4f53');                                                   // 腕
    const c0 = P2(...pt(-.27, 0, -.03)), c1 = P2(top[0], top[1], Hp-.16), cm = P2(...pt(-.46, 0, -.36));             // コード
    g2.strokeStyle = '#2b2a27'; g2.lineWidth = Math.max(1, sc*.018); g2.beginPath(); g2.moveTo(...c0); g2.quadraticCurveTo(cm[0], cm[1], c1[0], c1[1]); g2.stroke();
    solid(g2, P2, -.27, .21, .1, -.095, .095, ['#3a3e42','#d9d6cc','#c9c5ba','#fbf9f3','#eeebe2','#d7d3c8']);   // 箱(前・後ろ・下・上・横)
    solid(g2, P2, -.3, .31, .125, .095, .12, ['#e4e0d6','#e4e0d6','#cfcabf','#ffffff','#f1eee6','#dedad0']);     // ひさし
    const n = f[0]+f[1]+f[2], lp = P2(...pt(n > 0 ? .212 : -.272, 0, 0));                                          // レンズ(前が見えるとき)、または後ろの赤い灯
    g2.fillStyle = n > 0 ? '#101112' : '#ff5a46'; g2.beginPath(); g2.arc(lp[0], lp[1], Math.max(1.5, sc*(n > 0 ? .06 : .03)), 0, 7); g2.fill(); } };
  return [pole, sign, head]; }
