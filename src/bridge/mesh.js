// 橋の部品(rule.js)から、3D で描くための三角形を作る(画面なし)。
//   1つの頂点 = 位置3 + 面の向き3 + 色3 + 素材3(模様の種類 0 なし・1 石・2 金属 / 模様の強さ / 塗り方)。合わせて 12 個の数。
//   塗り方:0 面ごとの決まった色(道・手すり)、2 同じく決まった色で、汚しが付く(足・桁)、1 光で丸く塗る(人物・カメラ)、3 自分で光る(ランプ)、4 茂みの四角(素材の2つ目は、揺れの種)、5 影も光も付けない平らな色(標識)、6 格子の面(線の所だけ描く)
//   面の色は 2D の描き方(paint.js)と同じ決まり:上の面・左下の面・右下の面で、テーマの色を使い分ける。
import { THEMES, U } from './rule.js';
import { rng, seedOf } from './detail.js';
export const STRIDE = 12;
const TONE = { lamp:['cap','cap','cap',0], deck:['walk','side','sideD',0], rail:['cap','rail','railD',.6], post:['cap','rail','railD',.6], pier:['cap','side','sideD',.6], girder:['cap','side','sideD',.6] };
const KIND = { stone:1, concrete:2 }, E = 1e-7;
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16)/255);
export const isTop = it => ['deck','rail','post','lamp'].includes(it.part);   // 道と手すり(映像に映る部分)。それ以外(足、桁)は下の付属物

// 欠け:箱の角・縁・面を、小さな直方体の形に欠けさせる。場所は箱の位置から決めた乱数で決まる(同じ箱はいつも同じ欠け)。amount は量
export function chipsFor(it, amount = 1) { if (it.kind !== 'box' || amount <= 0) return []; const b = it.b, dx = b.x1-b.x0, dy = b.y1-b.y0, dz = b.z1-b.z0, r = rng(seedOf(b.x0, b.y0, b.z0, 7)), out = [], q = U/8, snap = v => Math.round(v/q)*q;
  const add = c => { for (const k of ['x','y','z']) if (c[k+'1']-c[k+'0'] < E) return; if (out.some(o => c.x0 < o.x1+q && o.x0 < c.x1+q && c.y0 < o.y1+q && o.y0 < c.y1+q && c.z0 < o.z1+q && o.z0 < c.z1+q)) return; out.push(c); };
  const pick = lim => { const c = [U/2, U/4, U/4, U/8][Math.floor(r()*4)]; return c <= lim+E ? c : (U/8 <= lim+E ? U/8 : 0); };
  if (it.part === 'pier' || it.part === 'girder') { const lim = Math.min(dx, dy)/2, k = it.part === 'pier' ? 1 : .4;
    for (const [sx, sy, w] of [[1,1,1.3],[1,0,.7],[0,1,.7],[0,0,.3]]) for (let i = 0, n = Math.floor(dz*w*k*amount+r()*.9); i < n; i++) { const c = pick(lim), h = c*(1+Math.floor(r()*2)); if (!c || dz < h*3) continue;   // 縦の角
      const z = snap(b.z0+q+r()*(dz-h-2*q)); add({ x0:sx ? b.x1-c : b.x0, x1:sx ? b.x1 : b.x0+c, y0:sy ? b.y1-c : b.y0, y1:sy ? b.y1 : b.y0+c, z0:z, z1:z+h }); }
    for (const [ax, side, w] of [['x',1,1],['y',1,1],['x',0,.4],['y',0,.4]]) { const len = ax === 'x' ? dy : dx, th = ax === 'x' ? dx : dy;   // 面の小さなくぼみ
      for (let i = 0, n = Math.floor(len*dz*.7*w*k*amount+r()*.7); i < n; i++) { const cw = [U/4, U/2, U/4][Math.floor(r()*3)], ch = [U/4, U/2, U/8][Math.floor(r()*3)], d = Math.min(U/4, th/2); if (len < cw+4*q || dz < ch+4*q) continue;
        const u = snap((ax === 'x' ? b.y0 : b.x0)+2*q+r()*(len-cw-4*q)), z = snap(b.z0+2*q+r()*(dz-ch-4*q)), a0 = ax === 'x' ? b.x0 : b.y0, a1 = ax === 'x' ? b.x1 : b.y1, lo = side ? a1-d : a0, hi = side ? a1 : a0+d;
        add(ax === 'x' ? { x0:lo, x1:hi, y0:u, y1:u+cw, z0:z, z1:z+ch } : { x0:u, x1:u+cw, y0:lo, y1:hi, z0:z, z1:z+ch }); } } }
  if (it.part === 'rail' && dz > U*.9) { const along = dx > dy ? 'x' : 'y', len = Math.max(dx, dy);   // 手すりの上の縁:厚みいっぱいの切り欠き
    for (let i = 0, n = Math.floor(len*2.2*amount+r()*.6); i < n; i++) { const cw = [U/4, U/8, U/8][Math.floor(r()*3)], ch = [U/4, U/8][Math.floor(r()*2)]; if (len < cw+2*q) continue; const u = snap((along === 'x' ? b.x0 : b.y0)+q+r()*(len-cw-2*q));
      add(along === 'x' ? { x0:u, x1:u+cw, y0:b.y0, y1:b.y1, z0:b.z1-ch, z1:b.z1 } : { x0:b.x0, x1:b.x1, y0:u, y1:u+cw, z0:b.z1-ch, z1:b.z1 }); } }
  return out; }

export function meshOf(items, opt = {}) { const out = [], push = (p, n, c, m) => out.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], m[0], m[1], m[2]);
  const quad = (a, b, c, d, n, col, m) => { for (const p of [a, b, c, a, c, d]) push(p, n, col, m); };
  for (const it of items) { if (it.kind === 'fn') continue;
    const th = it.theme && THEMES[it.theme], t = TONE[it.part] || TONE.pier, kind = th ? (KIND[th.tex] || 1) : 0, leg = th && !isTop(it) ? 2 : 0;
    const cz = it.col ? rgb(it.col[0]) : rgb(th.col[t[0]]), cy = it.col ? rgb(it.col[1]) : rgb(th.col[t[1]]), cx = it.col ? rgb(it.col[2]) : rgb(th.col[t[2]]), kz = it.col ? 0 : t[3], ks = it.col ? 0 : 1;
    if (it.kind === 'box') { const b = it.b, chips = th ? chipsFor(it, opt.chips || 0) : [], pt = (A, at, u, v) => A === 'x' ? [at, u, v] : A === 'y' ? [u, at, v] : [u, v, at];
      const FACES = [['z',1,'x','y',cz,kz],['z',0,'x','y',cx,ks],['x',1,'y','z',cx,ks],['x',0,'y','z',cy,ks],['y',1,'x','z',cy,ks],['y',0,'x','z',cx,ks]];
      for (const [A, hi, Ua, Va, col, k] of FACES) { const at = b[A+hi], n = [0,0,0]; n['xyz'.indexOf(A)] = hi ? 1 : -1; const m = [kind, k, leg];
        const holes = chips.filter(c => Math.abs(c[A+hi]-at) < E); if (!holes.length) { quad(pt(A, at, b[Ua+0], b[Va+0]), pt(A, at, b[Ua+1], b[Va+0]), pt(A, at, b[Ua+1], b[Va+1]), pt(A, at, b[Ua+0], b[Va+1]), n, col, m); continue; }
        const cut = ax => [...new Set([b[ax+0], b[ax+1], ...holes.flatMap(c => [c[ax+0], c[ax+1]])].map(v => Math.round(v*1e6)/1e6))].sort((p, q2) => p-q2), us = cut(Ua), vs = cut(Va);   // 面を、欠けの縁で格子に切って、欠けの所だけ抜く
        for (let i = 0; i < us.length-1; i++) for (let j = 0; j < vs.length-1; j++) { const mu = (us[i]+us[i+1])/2, mv = (vs[j]+vs[j+1])/2; if (holes.some(c => mu > c[Ua+0] && mu < c[Ua+1] && mv > c[Va+0] && mv < c[Va+1])) continue;
          quad(pt(A, at, us[i], vs[j]), pt(A, at, us[i+1], vs[j]), pt(A, at, us[i+1], vs[j+1]), pt(A, at, us[i], vs[j+1]), n, col, m); } }
      for (const c of chips) for (const [A, hi, Ua, Va] of FACES) { if (Math.abs(c[A+hi]-b[A+hi]) < E) continue;   // 欠けの中に見える面(向きは、欠けの内側へ)。少し暗くする
        const n = [0,0,0]; n['xyz'.indexOf(A)] = hi ? -1 : 1; const base = A === 'z' ? (hi ? cx : cz) : A === 'x' ? (hi ? cy : cx) : (hi ? cx : cy), col = base.map(v => v*.86), at = c[A+hi];
        quad(pt(A, at, c[Ua+0], c[Va+0]), pt(A, at, c[Ua+1], c[Va+0]), pt(A, at, c[Ua+1], c[Va+1]), pt(A, at, c[Ua+0], c[Va+1]), n, col, [kind, A === 'z' && !hi ? kz : ks, leg]); }
      continue; }
    // アーチ:u は橋に沿った向き、c はそれと直角の向き。手前と奥の面(アーチの形)、下の面(曲面)、両端の切り口
    const ax = it.axis === 'x', ins = it.ins || 0, at = (u, c, z) => { const cc = c0+ins+(c-c0)*(1-2*ins); return ax ? [u, cc, z] : [cc, u, z]; }, c0 = ax ? it.y : it.x, u0 = ax ? it.x : it.y, P = it.prof, zb = it.zb, m = [kind, 1, leg];
    const nA = ax ? [0,1,0] : [1,0,0], nB = ax ? [0,-1,0] : [-1,0,0], colA = ax ? cy : cx, colB = ax ? cx : cy;
    for (let i = 0; i < P.length-1; i++) { const a = P[i], b = P[i+1], du = b[0]-a[0], dz = b[1]-a[1];
      if (du > 1e-9) { quad(at(a[0],c0+1,a[1]), at(b[0],c0+1,b[1]), at(b[0],c0+1,zb), at(a[0],c0+1,zb), nA, colA, m); quad(at(a[0],c0,a[1]), at(b[0],c0,b[1]), at(b[0],c0,zb), at(a[0],c0,zb), nB, colB, m); }
      const l = Math.hypot(du, dz); if (l < 1e-9) continue; const nu = dz/l, nz = -du/l, n = ax ? [nu,0,nz] : [0,nu,nz];   // 下の面の向き(石のある側の反対)
      const col = Math.abs(nu) > .7 ? (nu > 0 ? (ax ? cx : cy) : (ax ? cy : cx)) : cx;
      quad(at(a[0],c0,a[1]), at(b[0],c0,b[1]), at(b[0],c0+1,b[1]), at(a[0],c0+1,a[1]), n, col, m); }
    const zS = P[0][1], zE = P[P.length-1][1];
    quad(at(u0+1,c0,zE), at(u0+1,c0+1,zE), at(u0+1,c0+1,zb), at(u0+1,c0,zb), ax ? [1,0,0] : [0,1,0], ax ? cx : cy, m);
    quad(at(u0,c0,zS), at(u0,c0+1,zS), at(u0,c0+1,zb), at(u0,c0,zb), ax ? [-1,0,0] : [0,-1,0], ax ? cy : cx, m); }
  return new Float32Array(out); }

// 格子の面:高さ z の水平な面。線の所だけ描かれる(gl.js)。bounds は [x0, x1, y0, y1]
export function gridPlane(z, [x0, x1, y0, y1]) { const out = []; for (const [x, y] of [[x0,y0],[x1,y0],[x1,y1],[x0,y0],[x1,y1],[x0,y1]]) out.push(x, y, z, 0, 0, 1, 0, 0, 0, 0, 0, 6); return new Float32Array(out); }

// 茂み:面から少し浮いた、緑の小さな四角の集まり。足・桁・床の側面に、かたまりで付く(手すりには付けない)。場所は部品の位置から決めた乱数で決まる
//   amount 量, size 四角の大きさ, hex 色。四角は面と平行で、面の縁からはみ出してよい
export function bushMesh(items, amount, size, hex) { const out = [], base = rgb(hex); if (amount <= 0) return new Float32Array(0);
  const blob = (r, at, n, u0, u1, v0, v1, ok) => { const cnt = Math.floor((u1-u0)*(v1-v0)*.55*amount+r()*.8);
    for (let k = 0; k < cnt; k++) { const cu = u0+r()*(u1-u0), cv = v1-r()*r()*(v1-v0), R = .07+r()*.14, m = 10+Math.floor(r()*14); if (ok && !ok(cu, cv)) continue;
      for (let i = 0; i < m; i++) { const a = r()*6.283, d = Math.sqrt(r())*R, u = cu+Math.cos(a)*d*1.3, v = cv+Math.sin(a)*d, h = size*(.55+r()*.9)/2, lift = .012+r()*.075, sh = .45+r()*.85, col = [base[0]*sh*(.85+r()*.3), base[1]*sh, base[2]*sh*(.8+r()*.4)], seed = r();
        const P = [at(u-h, v-h, lift), at(u+h, v-h, lift), at(u+h, v+h, lift), at(u-h, v+h, lift)], nrm = n; for (const j of [0,1,2,0,2,3]) out.push(P[j][0], P[j][1], P[j][2], nrm[0], nrm[1], nrm[2], col[0], col[1], col[2], 0, seed, 4); } } };
  for (const it of items) { if (it.kind === 'fn' || !it.theme || ['rail','post','lamp'].includes(it.part)) continue; const b = it.b, r = rng(seedOf(b.x0, b.y0, b.z0, 23));
    if (it.kind === 'box') { if (it.part === 'deck') { blob(r, (u, v, l) => [u, b.y1+l, v], [0,1,0], b.x0, b.x1, b.z0-.1, b.z1); blob(r, (u, v, l) => [b.x1+l, u, v], [1,0,0], b.y0, b.y1, b.z0-.1, b.z1); continue; }
      blob(r, (u, v, l) => [u, b.y1+l, v], [0,1,0], b.x0, b.x1, b.z0, b.z1); blob(r, (u, v, l) => [b.x1+l, u, v], [1,0,0], b.y0, b.y1, b.z0, b.z1); blob(r, (u, v, l) => [u, b.y0-l, v], [0,-1,0], b.x0, b.x1, b.z0, b.z1); blob(r, (u, v, l) => [b.x0-l, u, v], [-1,0,0], b.y0, b.y1, b.z0, b.z1); continue; }
    const ax = it.axis === 'x', ins = it.ins || 0, c0 = (ax ? it.y : it.x)+ins, c1 = c0+1-2*ins, u0 = ax ? it.x : it.y, P = it.prof, sof = u => { for (let i = 0; i < P.length-1; i++) if (u <= P[i+1][0]+1e-9) return Math.max(P[i][1], P[i+1][1]); return P[P.length-1][1]; }, ok = (u, v) => u > u0 && u < u0+1 && v > sof(u)+.04;
    blob(r, (u, v, l) => ax ? [u, c1+l, v] : [c1+l, u, v], ax ? [0,1,0] : [1,0,0], u0, u0+1, b.z0, it.zb, ok); blob(r, (u, v, l) => ax ? [u, c0-l, v] : [c0-l, u, v], ax ? [0,-1,0] : [-1,0,0], u0, u0+1, b.z0, it.zb, ok); }
  return new Float32Array(out); }

// 人物(仮の形):胴・頭・手・目。前は +x。足元が原点。光で丸く塗る
export function heroMesh(ps = .6, color = '#e8702a') { const out = [], body = rgb(color), eye = [.1,.1,.1], k = ps/.6;
  const ball = (cx, cy, cz, rx, ry, rz, col, nu = 12, nv = 8) => { const pt = (i, j) => { const a = i/nu*Math.PI*2, b = j/nv*Math.PI, n = [Math.sin(b)*Math.cos(a), Math.sin(b)*Math.sin(a), Math.cos(b)]; return [[cx+n[0]*rx, cy+n[1]*ry, cz+n[2]*rz], n]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) { const [p, n] = pt(a, b); out.push(p[0]*k, p[1]*k, p[2]*k, n[0], n[1], n[2], col[0], col[1], col[2], 0, 0, 1); } };
  ball(0, 0, .2, .125, .125, .18, body); ball(0, 0, .49, .11, .11, .11, body); ball(.02, .15, .24, .04, .04, .04, body, 8, 6); ball(.02, -.15, .24, .04, .04, .04, body, 8, 6); ball(.085, .035, .51, .032, .032, .032, eye, 8, 6);
  return new Float32Array(out); }

// 監視カメラ(仮の形):多角形の柱 → 横に張り出した腕 → 首(左右と上下の2つの軸)→ ひさしの付いた箱。コード、どこからでも見えるランプ。
//   c:{ color 箱の色, size 大きさの倍率(頭は size 倍、柱と腕の太さはその半分の割合で太る), base [x,y] 柱の足元, top 腕の高さ, armYaw 腕の向き(度。+x から +y へ回る), armLen 腕の長さ, target [x,y,z] 映したい所, pan・tilt 向きの手直し(度) }
//   返すもの:{ data 頂点, eye レンズの位置, dir 向き, lamp ランプの位置 }
export function cameraMesh(c) { const out = [], S = 1, LIT = [0,0,1], GLOW = [0,0,3];
  const add = (v, s, k) => [v[0]+s[0]*k, v[1]+s[1]*k, v[2]+s[2]*k], cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], nm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v/l); };
  const tri = (pts, n, col, m) => { for (const p of pts) out.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], m[0], m[1], m[2]); }, quad = (a, b, cc, d, n, col, m = LIT) => tri([a, b, cc, a, cc, d], n, col, m);
  const obox = (ct, f, r, u, hf, hr, hu, hex, m = LIT) => { const col = rgb(hex), P = (i, j, k) => add(add(add(ct, f, i*hf), r, j*hr), u, k*hu), neg = v => v.map(x => -x);
    quad(P(1,-1,-1), P(1,1,-1), P(1,1,1), P(1,-1,1), f, col, m); quad(P(-1,-1,-1), P(-1,1,-1), P(-1,1,1), P(-1,-1,1), neg(f), col, m); quad(P(-1,1,-1), P(1,1,-1), P(1,1,1), P(-1,1,1), r, col, m);
    quad(P(-1,-1,-1), P(1,-1,-1), P(1,-1,1), P(-1,-1,1), neg(r), col, m); quad(P(-1,-1,1), P(1,-1,1), P(1,1,1), P(-1,1,1), u, col, m); quad(P(-1,-1,-1), P(1,-1,-1), P(1,1,-1), P(-1,1,-1), neg(u), col, m); };
  const prism = (x, y, z0, z1, rad, n, hex) => { const col = rgb(hex), pt = (i, z) => { const a = (i+.5)/n*Math.PI*2; return [x+Math.cos(a)*rad, y+Math.sin(a)*rad, z]; };
    for (let i = 0; i < n; i++) { const a = (i+1)/n*Math.PI*2; quad(pt(i, z0), pt(i+1, z0), pt(i+1, z1), pt(i, z1), [Math.cos(a), Math.sin(a), 0], col, [0,0,1]); tri([[x, y, z1], pt(i, z1), pt(i+1, z1)], [0,0,1], col, LIT); } };
  const tube = (pts, rad, hex) => { const col = rgb(hex); for (let i = 0; i < pts.length-1; i++) { const a = pts[i], b = pts[i+1], d = nm([b[0]-a[0], b[1]-a[1], b[2]-a[2]]), s1 = nm(cr(d, Math.abs(d[2]) > .9 ? [1,0,0] : [0,0,1])), s2 = cr(d, s1);
      for (const [n, t] of [[s1, s2], [s2, s1.map(v => -v)], [s1.map(v => -v), s2.map(v => -v)], [s2.map(v => -v), s1]]) { const o = v => add(add(v, n, rad), t, rad), o2 = v => add(add(v, n, rad), t, -rad); quad(o2(a), o(a), o(b), o2(b), n, col); } } };
  const ball = (ct, rad, hex, m) => { const col = rgb(hex), nu = 10, nv = 6, pt = (i, j) => { const a = i/nu*Math.PI*2, b = j/nv*Math.PI, n = [Math.sin(b)*Math.cos(a), Math.sin(b)*Math.sin(a), Math.cos(b)]; return [add(ct, n, rad), n]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) { const [p, n] = pt(a, b); tri([p], n, col, m); } };
  const k = c.size || 1, pk = 1+(k-1)*.5, PR = (c.pole || .05)*pk, X = [1,0,0], Y = [0,1,0], Z = [0,0,1], [bx, by] = c.base, zt = c.top, ya = c.armYaw*Math.PI/180, a = [Math.cos(ya), Math.sin(ya), 0], side = [-a[1], a[0], 0];
  // 柱(八角形)、根元の輪、腕の付け根の輪、頭の輪、黄色い札
  prism(bx, by, 0, zt+.16, PR, 8, '#50565a'); prism(bx, by, 0, .1, PR*1.5, 8, '#3d4245'); prism(bx, by, zt-.06, zt+.06, PR*1.28, 8, '#3d4245'); prism(bx, by, zt+.16, zt+.2, PR*1.2, 8, '#3d4245');
  // 丸い標識(目の印)。手前(見る人の側)を向く。影も光も付けない平らな色
  { const n = [Math.SQRT1_2, Math.SQRT1_2, 0], rt = [Math.SQRT1_2, -Math.SQRT1_2, 0], R0 = .15*pk, ct = add([bx, by, zt-.52], n, PR+.014), FLAT = [0,0,5];
    const fan = (pts, lift, hex) => { const col = rgb(hex), c0 = add(ct, n, lift), P2 = p => add(add(c0, rt, p[0]), Z, p[1]); for (let i = 0; i < pts.length; i++) tri([c0, P2(pts[i]), P2(pts[(i+1)%pts.length])], n, col, FLAT); };
    const circ = (r, cx = 0, cy = 0, m = 20) => Array.from({ length:m }, (_, i) => [cx+Math.cos(i/m*6.2832)*r, cy+Math.sin(i/m*6.2832)*r]), lens = (a2, h) => [...Array.from({ length:11 }, (_, i) => { const x = -a2+2*a2*i/10; return [x, h*(1-(x/a2)**2)]; }), ...Array.from({ length:9 }, (_, i) => { const x = a2-2*a2*(i+1)/10; return [x, -h*(1-(x/a2)**2)]; })];
    obox(add([bx, by, zt-.52], n, PR+.005), n, rt, Z, .008, .03*pk, .03*pk, '#3d4245');
    fan(circ(R0), 0, '#f4c21f'); fan(lens(R0*.8, R0*.46), .003, '#ffffff'); fan(lens(R0*.56, R0*.25), .006, '#f4c21f'); fan(circ(R0*.2), .009, '#ffffff'); }   // 黄色地に、白い太い線の目
  // 腕(横に張り出す)と、斜めの支え
  const E0 = add([bx, by, zt], a, c.armLen); obox(add([bx, by, zt], a, c.armLen/2), a, side, Z, c.armLen/2+.02, .024*pk, .024*pk, '#5b6064');
  const br0 = [bx, by, zt-.22], br1 = add([bx, by, zt-.02], a, c.armLen*.55), bd = nm([br1[0]-br0[0], br1[1]-br0[1], br1[2]-br0[2]]), bl = Math.hypot(br1[0]-br0[0], br1[1]-br0[1], br1[2]-br0[2]); obox(add(br0, bd, bl/2), bd, side, nm(cr(bd, side)), bl/2, .012*pk, .012*pk, '#5b6064');
  // 首:腕の先の小さな台と、細い首だけ(左右に見える回転の軸は付けない)
  const h0 = out.length, piv = [E0[0], E0[1], zt+.024*pk];   // ここから頭:後で、腕の先を中心に size 倍する
  prism(E0[0], E0[1], zt+.024, zt+.06, .034, 8, '#3d4245'); const J = [E0[0], E0[1], zt+.115];
  const f0 = nm([c.target[0]-J[0], c.target[1]-J[1], c.target[2]-J[2]]), yaw = Math.atan2(f0[1], f0[0])+(c.pan || 0)*Math.PI/180, pit = Math.asin(f0[2])+(c.tilt || 0)*Math.PI/180;
  const f = [Math.cos(pit)*Math.cos(yaw), Math.cos(pit)*Math.sin(yaw), Math.sin(pit)], r = nm(cr(f, Z)), u = cr(r, f);
  obox([E0[0], E0[1], zt+.075], f, r, u, .016, .016, .02, '#50565a');
  // 箱、フード(箱に沿わせて小さく。上の板の両端を少し下へ折る)、前の枠とレンズ。後ろは平らで、下寄りの小さな口からコードが出る
  const Hc = add(J, f, .03), BODY = c.color || '#ece8dd', tint = (hex, k2) => '#'+[1,3,5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i+2), 16)*k2+(k2 > 1 ? 255*(k2-1)*.6 : 0)))).toString(16).padStart(2, '0')).join(''), HOOD = tint(BODY, 1.06);
  const lip = sgn => { const d = nm([0,1,2].map(i => r[i]*sgn*.5-u[i]*.87)), n = nm(cr(f, d)); obox(add(add(add(Hc, u, .054), r, sgn*.054), d, .011), f, d, n, .188, .012, .004, HOOD); };
  obox(Hc, f, r, u, .17, .05, .05, BODY); obox(add(add(Hc, u, .054), f, .018), f, r, u, .188, .054, .004, HOOD); lip(1); lip(-1);
  obox(add(Hc, f, .172), f, r, u, .006, .05, .05, tint(BODY, .9)); obox(add(Hc, f, .18), f, r, u, .003, .038, .036, '#17191c'); obox(add(add(add(Hc, f, .184), r, .012), u, .01), f, r, u, .001, .011, .009, '#5d8196');
  const port = add(add(Hc, f, -.171), u, -.022); obox(port, f, r, u, .002, .018, .012, '#2b2d30');
  // ランプ(フードの上の後ろ寄り。どの向きからも見える)と台
  const lamp = add(add(Hc, u, .078), f, -.1); obox(add(lamp, u, -.014), f, r, u, .022, .022, .006, '#50565a'); ball(lamp, .022, '#ff4a36', GLOW);
  const grow = v => [0,1,2].map(i => piv[i]+(v[i]-[E0[0], E0[1], zt+.024][i])*k); for (let i = h0; i < out.length; i += STRIDE) { const v = grow([out[i], out[i+1], out[i+2]]); out[i] = v[0]; out[i+1] = v[1]; out[i+2] = v[2]; }
  const lampK = grow(lamp), eyeK = grow(add(Hc, f, .185));
  // コード:箱の後ろ → たるんで腕の下 → 柱へ
  const p0 = grow(add(port, f, -.004)), p1 = add([E0[0], E0[1], zt-.03*pk], a, -.06), p2 = add([bx, by, zt-.3], a, PR), bez = (A, B, Cc, n) => Array.from({ length:n+1 }, (_, i) => { const t = i/n; return [0,1,2].map(k => A[k]*(1-t)*(1-t)+2*B[k]*t*(1-t)+Cc[k]*t*t); });
  tube(bez(p0, [(p0[0]+p1[0])/2-f[0]*.1, (p0[1]+p1[1])/2-f[1]*.1, Math.min(p0[2], p1[2])-.13*pk], p1, 8), .006*pk, '#26282b'); tube(bez(p1, [(p1[0]+p2[0])/2, (p1[1]+p2[1])/2, p2[2]-.1], p2, 8), .006*pk, '#26282b'); tube([p2, [bx+a[0]*PR, by+a[1]*PR, zt-.62]], .006*pk, '#26282b');
  return { data:new Float32Array(out), eye:eyeK, dir:f, lamp:lampK, lampR:.024*k }; }

// 浮かぶ球のカメラ(仮の形):球の本体、レンズ(白い輪と黒い筒)、ランプ、プロペラ(上か下)。柱はない
//   c:{ color 本体の色, size 大きさの倍率, base [x,y] 浮かぶ場所(マスの交点), z 球の中心の高さ, target [x,y,z] 映したい所, prop 'up'|'down' プロペラの側, pan・tilt 向きの手直し(度), line 球を一周する線の色(あれば、球は3色に塗り分け、レンズの輪とランプは無く、羽根も一緒に傾く), eye 目の色 }
//   返すもの:{ props 傾いた羽根の頂点6枚(line のとき), data 本体の頂点, prop プロペラの頂点(原点が軸。回して描く), hub プロペラの軸の位置, eye レンズの位置, dir 向き }
export function droneMesh(c) { const out = [], pr = [], k = c.size || 1, r = .13*k, C0 = [c.base[0], c.base[1], c.z], LIT = [0,0,1], FLAT = [0,0,5], GLOW = [0,0,3];
  const add = (v, s, t) => [v[0]+s[0]*t, v[1]+s[1]*t, v[2]+s[2]*t], cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], nm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v/l); };
  const V = (o, p, n, col, m) => o.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], m[0], m[1], m[2]);
  const ball = (o, ct, rad, hex, m = LIT, nu = 14, nv = 9) => { const col = rgb(hex), pt = (i, j) => { const a = i/nu*Math.PI*2, b = j/nv*Math.PI, n = [Math.sin(b)*Math.cos(a), Math.sin(b)*Math.sin(a), Math.cos(b)]; return [add(ct, n, rad), n]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) { const [p, n] = pt(a, b); V(o, p, n, col, m); } };
  const cyl = (o, p0, p1, r0, r1, hex, m = LIT, n = 12) => { const col = rgb(hex), d = nm([p1[0]-p0[0], p1[1]-p0[1], p1[2]-p0[2]]), s1 = nm(cr(d, Math.abs(d[2]) > .9 ? [1,0,0] : [0,0,1])), s2 = cr(d, s1);
    const ring = (p, rad, i) => { const a = i/n*Math.PI*2, nn = add([s1[0]*Math.cos(a), s1[1]*Math.cos(a), s1[2]*Math.cos(a)], s2, Math.sin(a)); return [add(p, nn, rad), nn]; };
    for (let i = 0; i < n; i++) { const [a0, n0] = ring(p0, r0, i), [a1, n1] = ring(p0, r0, i+1), [b0] = ring(p1, r1, i), [b1] = ring(p1, r1, i+1);
      for (const [p, nn] of [[a0,n0],[a1,n1],[b1,n1],[a0,n0],[b1,n1],[b0,n0]]) V(o, p, nn, col, m); for (const p of [p1, b0, b1]) V(o, p, d, col, m); } };   // 側面と、先の蓋
  let f = nm([c.target[0]-C0[0], c.target[1]-C0[1], c.target[2]-C0[2]]); const yaw = Math.atan2(f[1], f[0])+(c.pan || 0)*Math.PI/180, pit = Math.asin(f[2])+(c.tilt || 0)*Math.PI/180; f = [Math.cos(pit)*Math.cos(yaw), Math.cos(pit)*Math.sin(yaw), Math.sin(pit)];
  const sd = nm(cr(f, [0,0,1])), up = cr(sd, f), at = t => add(C0, f, r*t);
  if (!c.line) cyl(out, at(.58), at(.76), r*.83, r*.68, '#f7f4ec');                                       // 白い輪
  ball(out, C0, r, c.color || '#ffc21a', c.line ? [0,1,1] : LIT, c.line ? 40 : 14, c.line ? 26 : 9);   // line があれば、光の向きで3色に塗り分ける(色は描くときに渡す hi・lo)
  if (c.line) { const col = rgb(c.line), n = 40, R = r*1.045, w = r*.15, P = (i, k) => { const q = i/n*Math.PI*2; return add([C0[0]+(f[0]*Math.cos(q)+sd[0]*Math.sin(q))*R, C0[1]+(f[1]*Math.cos(q)+sd[1]*Math.sin(q))*R, C0[2]+(f[2]*Math.cos(q)+sd[2]*Math.sin(q))*R], up, k*w); };
    for (let i = 0; i < n; i++) for (const [j, k] of [[i,-1],[i+1,-1],[i+1,1],[i,-1],[i+1,1],[i,1]]) { const p = P(j, k); V(out, p, nm([p[0]-C0[0], p[1]-C0[1], p[2]-C0[2]]), col, LIT); } }   // レンズの横から出て、球を一周する線。本体と一緒に傾く
  cyl(out, at(.7), at(1.1), r*.6, r*.54, '#1f2226');                                                      // レンズの筒
  cyl(out, at(1.1), at(1.115), r*(c.eye ? .44 : .4), r*(c.eye ? .44 : .4), c.eye || '#07090c', FLAT, c.eye ? 20 : 12); if (c.eye) cyl(out, at(1.115), at(1.12), r*.2, r*.2, '#7fa9b8', FLAT, 16); cyl(out, add(add(at(1.115), sd, r*.13), up, r*.13), add(add(at(1.13), sd, r*.13), up, r*.13), r*.1, r*.1, '#ffffff', FLAT, 8);   // ガラスと、白い点
  if (!c.line) ball(out, add(C0, nm([f[0]*.5, f[1]*.5, f[2]*.5+1]), r*.98), r*.15, '#ff2a12', GLOW, 8, 6);             // ランプ
  const sg = c.prop === 'down' ? -1 : 1, hub = [C0[0], C0[1], C0[2]+sg*(r+.1*k)];
  if (!c.line) cyl(out, [C0[0], C0[1], C0[2]+sg*r*.95], [hub[0], hub[1], hub[2]], .018*k, .018*k, '#2b2e33');
  cyl(pr, [0, 0, -.018*k], [0, 0, .018*k], .034*k, .034*k, '#2b2e33'); cyl(pr, [0, 0, .018*k], [0, 0, -.018*k], .034*k, .034*k, '#2b2e33');
  const bc = rgb('#2b2e33'); for (let b = 0; b < 4; b++) { const a = b*Math.PI/2, ca = Math.cos(a), sa = Math.sin(a), P = (u, v) => [ca*u-sa*v, sa*u+ca*v, 0], m = 12, pts = Array.from({ length:m }, (_, i) => P(.14*k+Math.cos(i/m*Math.PI*2)*.11*k, Math.sin(i/m*Math.PI*2)*.045*k)), ct = P(.14*k, 0);
    for (let i = 0; i < m; i++) for (const p of [ct, pts[i], pts[(i+1)%m]]) V(pr, p, [0,0,1], bc, FLAT); }   // 羽根4枚(平らな楕円)
  let props = null;   // line があれば、羽根も本体と一緒に傾く。羽根の角度を少しずつ変えた6枚(4枚羽根なので、90度ぶんで一回り)
  if (c.line) { const H = add(C0, up, r+.1*k); cyl(out, add(C0, up, r*.95), H, .018*k, .018*k, '#2b2e33');
    props = Array.from({ length:6 }, (_, j) => { const cw = Math.cos(j*Math.PI/12), sw = Math.sin(j*Math.PI/12), o = []; for (let i = 0; i < pr.length; i += 12) { const x = pr[i]*cw-pr[i+1]*sw, y = pr[i]*sw+pr[i+1]*cw; o.push(...[0, 1, 2].map(n => H[n]+f[n]*x+sd[n]*y+up[n]*pr[i+2]), ...up, ...pr.slice(i+6, i+12)); } return new Float32Array(o); }); }
  return { data:new Float32Array(out), prop:new Float32Array(pr), props, hub, eye:at(1.12), dir:f }; }

// 扉(スタートとゴール。仮の形):マスの奥の辺(side:'nx' か 'ny')に立つ、石の枠と2枚の戸。crown は上の飾り
//   返すもの:meshOf に渡す箱の一覧
//   window:true は窓(戸なし。腰壁と窓台が付く。視線のカメラ空間の試し)。gate:true は門(道の幅いっぱい。くぐれる。穴の縦横の比は窓と同じ)。frame は枠の色(3面)。無ければ石
export function doorItems({ x, y, side, H, leaf = ['#4f8f86', '#3f7f78', '#2f615c'], crown = true, window = false, gate = false, frame = null }) { const it = [], ny = side === 'ny', d0 = .02;
  const B = (u0, u1, n0, n1, z0, z1, extra) => it.push({ kind:'box', b:ny ? { x0:x+.5+u0, x1:x+.5+u1, y0:y+d0+n0, y1:y+d0+n1, z0:H+z0, z1:H+z1 } : { x0:x+d0+n0, x1:x+d0+n1, y0:y+.5+u0, y1:y+.5+u1, z0:H+z0, z1:H+z1 }, ...extra });
  const st = frame ? { part:'door', col:frame } : { part:'post', theme:'arch' }, lf = { part:'door', col:leaf }, kn = { part:'door', col:['#f3d98a', '#f3d98a', '#c9a94e'] };
  if (gate) { B(-.5, -.42, 0, .13, 0, 1, st); B(.42, .5, 0, .13, 0, 1, st); B(-.5, .5, 0, .13, 1, 1.1, st); if (crown) { B(-.52, -.38, -.01, .14, 1.1, 1.19, st); B(.38, .52, -.01, .14, 1.1, 1.19, st); B(-.38, .38, .01, .12, 1.1, 1.16, st); B(-.2, .2, .01, .12, 1.16, 1.23, st); } return it; }
  B(-.38, -.27, 0, .13, 0, 1, st); B(.27, .38, 0, .13, 0, 1, st); B(-.38, .38, 0, .13, 1, 1.1, st);
  if (crown) { B(-.4, -.25, -.01, .14, 1.1, 1.19, st); B(.25, .4, -.01, .14, 1.1, 1.19, st); B(-.25, .25, .01, .12, 1.1, 1.16, st); B(-.14, .14, .01, .12, 1.16, 1.23, st); }
  if (window) { B(-.27, .27, .01, .12, 0, .3, st); B(-.31, .31, -.02, .15, .3, .36, st); return it; }
  B(-.27, -.008, .04, .09, 0, 1, lf); B(.008, .27, .04, .09, 0, 1, lf); B(-.075, -.04, .09, .105, .47, .505, kn); B(.04, .075, .09, .105, .47, .505, kn);
  return it; }
