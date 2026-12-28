// カメラ空間の描き方で共通に使う、数・色・小さな道具。
export const FLOOR = 0.16, WALL = 0.12, K = Math.sqrt(3)/2;
export const C = { bg:'#e9e4d8', ink:'#2b2a27', top:'#f6f2e8', top2:'#e9e2d0', side:'#c7826f', sideD:'#a96756', cap:'#fbf8f0', hero:'#e8702a', cam:'#2b2a27', jamb:'#7a4c40', jambBox:'#8a5546' };
export const WCOL = { R:'#a9705f', L:'#8f5c4d', r:'#c7826f', l:'#b87563', c:'#9c6655' };   // 映像の壁の色(辺ごと)
export const DIRS = { R:[0,-1], L:[-1,0], r:[1,0], l:[0,1] }, OPP = { R:'l', L:'r', r:'L', l:'R' }, ARW = { R:'↗', L:'↖', r:'↘', l:'↙' };
export const ACTS = [['move','歩く・曲がる'],['stairs','階段'],['ladder','梯子'],['fall','落ちる'],['land','着地'],['jump','跳ぶ'],['jland','跳んで着地'],['elin','昇降機に入る'],['elup','昇降機の中(上へ)'],['eldn','昇降機の中(下へ)'],['elout','昇降機から出る'],['start','スタート(扉から入る)'],['goal','ゴール(扉から出る)']];
export const sub = (a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], dot = (a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm = a=>{const l=Math.hypot(...a);return a.map(v=>v/l);};
export const hex2 = h => [1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
export const mix = (a, b, t) => { const A=hex2(a), B=hex2(b); return 'rgb('+A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(',')+')'; };

// ---- 出入口の形:[横(中心から), 高さ(床から)]。どれも左右対称で、高さ・床の幅・いちばん広い幅が同じ ----
export const DOOR = { h:.70, bottom:.40, wide:.60 };
export const LEAF = { w:.46, h:.74, swing:.45, wait:.75, ang:1.75, col:'#33312d', line:'#8d887c', knob:'#f6f2e8' };   // 扉(スタートとゴール):幅、高さ、開け閉めの秒、開く前に待つ秒、開く角度、色(仮)
export function doorShape(m) {
  const { h, bottom:b, wide:w } = DOOR, r = w/2;
  if (m === 'leaf') return [[-LEAF.w/2,0],[-LEAF.w/2,LEAF.h],[LEAF.w/2,LEAF.h],[LEAF.w/2,0]];   // 扉の付く出入口は、長方形
  if (m === 'sq') return [[-b/2,0],[-w/2,h],[w/2,h],[b/2,0]];
  if (m === 'dia') return [[-b/2,0],[-w/2,h-r],[0,h],[w/2,h-r],[b/2,0]];
  const cy = h-r, d = Math.hypot(b/2, cy), tl = Math.atan2(-cy, -b/2) - Math.acos(r/d) + 2*Math.PI, tr = Math.PI - tl, pts = [[-b/2,0]];
  for (let i = 0; i <= 48; i++) { const t = tl + (tr-tl)*i/48; pts.push([r*Math.cos(t), cy + r*Math.sin(t)]); }
  return pts.concat([[b/2,0]]);
}
// 出入口の形を、真ん中の線で左と右に分ける
export function splitShape(shape) { const L = [], R = [];
  shape.forEach((p, i) => { const nx = shape[i+1];
    if (Math.abs(p[0]) < 1e-9) { L.push(p); R.push(p); } else (p[0] < 0 ? L : R).push(p);
    if (nx && p[0] < -1e-9 && nx[0] > 1e-9) { const t = -p[0]/(nx[0]-p[0]), m = [0, p[1]+(nx[1]-p[1])*t]; L.push(m); R.push(m); } });
  return [L, R]; }
export const up3 = (pts, z) => pts.map(q => [q[0], q[1], z]);
export const surf = (pts, z0, z1) => up3(pts, z0).concat(up3(pts.slice().reverse(), z1));   // 線に沿って立つ面
// 2D の描画の小さな道具(c は描く先)
export function poly(c, pts, fill, stroke, lw){ c.lineJoin='round'; c.beginPath(); pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); if(fill){c.fillStyle=fill;c.fill();} if(stroke){c.strokeStyle=stroke;c.lineWidth=lw||1;c.stroke();} }
export function rings(c, list, fill){ c.beginPath(); for(const pts of list){ pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.closePath(); } c.fillStyle=fill; c.fill('evenodd'); }
export function open(c, pts, col, lw){ c.lineJoin='round'; c.lineCap='round'; c.strokeStyle=col; c.lineWidth=lw; c.beginPath(); pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.stroke(); }
// 扉の板の形(立体の点)。open:0 閉じている 〜 1 開いている。外側の面の蝶番を軸に、外へ回る
export function leafQuad(L, open) { const a = open*LEAF.ang, dir = [L.dv[0]*Math.cos(a)-L.n[0]*Math.sin(a), L.dv[1]*Math.cos(a)-L.n[1]*Math.sin(a)];
  const at = (k, z) => [L.hinge[0]+dir[0]*L.w*k, L.hinge[1]+dir[1]*L.w*k, z], h = L.z1-L.z0, m = .06;
  return { quad:[at(0,L.z0), at(1,L.z0), at(1,L.z1), at(0,L.z1)], panel:[at(m/L.w,L.z0+m), at(1-m/L.w,L.z0+m), at(1-m/L.w,L.z1-m), at(m/L.w,L.z1-m)], knob:at(.82, L.z0+h*.46),
    frame:[[L.c[0]-L.dv[0]*L.w/2, L.c[1]-L.dv[1]*L.w/2], [L.c[0]+L.dv[0]*L.w/2, L.c[1]+L.dv[1]*L.w/2]] }; }
