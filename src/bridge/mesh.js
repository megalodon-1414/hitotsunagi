// 橋の部品(rule.js)から、3D で描くための三角形を作る(画面なし)。
//   1つの頂点 = 位置3 + 面の向き3 + 色3 + 素材3(模様の種類 0 なし・1 石・2 金属 / 模様の強さ / 塗り方 0 面ごとの決まった色・1 光で丸く塗る)。合わせて 12 個の数。
//   面の色は 2D の描き方(paint.js)と同じ決まり:上の面・左下の面・右下の面で、テーマの色を使い分ける。
import { THEMES } from './rule.js';
export const STRIDE = 12;
const TONE = { lamp:['cap','cap','cap',0], deck:['walk','side','sideD',0], rail:['cap','rail','railD',.6], post:['cap','rail','railD',.6], pier:['cap','side','sideD',.6], girder:['cap','side','sideD',.6] };
const KIND = { stone:1, concrete:2 };
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16)/255);
export const isTop = it => ['deck','rail','post','lamp'].includes(it.part);   // 道と手すり(映像に映る部分)。それ以外(足、桁)は下の付属物

export function meshOf(items) { const out = [], push = (p, n, c, m) => out.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], m[0], m[1], m[2]);
  const quad = (a, b, c, d, n, col, m) => { for (const p of [a, b, c, a, c, d]) push(p, n, col, m); };
  for (const it of items) { if (it.kind === 'fn') continue;
    const th = it.theme && THEMES[it.theme], t = TONE[it.part] || TONE.pier, kind = th ? (KIND[th.tex] || 1) : 0;
    const cz = it.col ? rgb(it.col[0]) : rgb(th.col[t[0]]), cy = it.col ? rgb(it.col[1]) : rgb(th.col[t[1]]), cx = it.col ? rgb(it.col[2]) : rgb(th.col[t[2]]), kz = it.col ? 0 : t[3], ks = it.col ? 0 : 1;
    if (it.kind === 'box') { const { x0, x1, y0, y1, z0, z1 } = it.b;
      quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1], cz, [kind,kz,0]); quad([x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[0,0,-1], cx, [kind,ks,0]);
      quad([x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1],[1,0,0], cx, [kind,ks,0]); quad([x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1],[-1,0,0], cy, [kind,ks,0]);
      quad([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0], cy, [kind,ks,0]); quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0], cx, [kind,ks,0]); continue; }
    // アーチ:u は橋に沿った向き、c はそれと直角の向き。手前と奥の面(アーチの形)、下の面(曲面と足の面)、両端の切り口
    const ax = it.axis === 'x', at = (u, c, z) => ax ? [u, c, z] : [c, u, z], c0 = ax ? it.y : it.x, u0 = ax ? it.x : it.y, P = it.prof, zb = it.zb, m = [kind,1,0];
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

// 人物(仮の形):胴・頭・手・目。前は +x。足元が原点。光で丸く塗る
export function heroMesh(ps = .6) { const out = [], body = rgb('#e8702a'), eye = [.1,.1,.1], k = ps/.6;
  const ball = (cx, cy, cz, rx, ry, rz, col, nu = 12, nv = 8) => { const pt = (i, j) => { const a = i/nu*Math.PI*2, b = j/nv*Math.PI, n = [Math.sin(b)*Math.cos(a), Math.sin(b)*Math.sin(a), Math.cos(b)]; return [[cx+n[0]*rx, cy+n[1]*ry, cz+n[2]*rz], n]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [a, b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) { const [p, n] = pt(a, b); out.push(p[0]*k, p[1]*k, p[2]*k, n[0], n[1], n[2], col[0], col[1], col[2], 0, 0, 1); } };
  ball(0, 0, .2, .125, .125, .18, body); ball(0, 0, .49, .11, .11, .11, body); ball(.02, .15, .24, .04, .04, .04, body, 8, 6); ball(.02, -.15, .24, .04, .04, .04, body, 8, 6); ball(.085, .035, .51, .032, .032, .032, eye, 8, 6);
  return new Float32Array(out); }
