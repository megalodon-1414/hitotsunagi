// 面の細部(模型のウェザリングにならったもの)と、影の質感。どれも「面の上の座標」で描く(u は面に沿った横、v は高さ。単位はマス)。
// 描く場所は、面の場所から決めた乱数で決まる。だから、同じ面はいつも同じ細部になり、マスごとには違う細部になる(単純な繰り返しにならない)。
//   shade 面の陰(上の物の下、水の近く)   tide 水際の汚れ      streak 雨だれ(上から下へ)   patch 石の色むら
//   crack ひび(インクの線)                mold モールド(帯の線、小さな板、アーチの石の輪、継ぎ目)
//   edge 縁の明るい線(ドライブラシ)と、付け根の暗い線(ウォッシュ)   speck 縁の小さなはがれ   niche 小さな穴
//   chip 欠け(角や縁が小さな立方体の形に欠ける。paint.js が箱ごとに描く)
import { U } from './rule.js';
export function rng(seed) { let a = seed >>> 0; return () => { a = (a+0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function seedOf(...n) { let h = 2166136261; for (const v of n) { h ^= Math.round(v*64) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } return h >>> 0; }
const DARK = (a) => `rgba(32,26,22,${a})`, COOL = (a) => `rgba(26,32,50,${a})`, LIGHT = (a) => `rgba(255,252,244,${a})`;

// I:{ part, rect [u0,u1,v0,v1], at 面の場所, tones { self, other, top }, prof(アーチの下の線), solid(u,v)(アーチ:そこが石か), inner(トンネルの中) }  D:{ それぞれ true/false, amount 量 }
export function decorate(g, s, plane, I, D) { if (plane === 'z') return;   // 上の面(歩く面)は飾らない
  const [u0, u1, v0, v1] = I.rect, w = u1-u0, h = v1-v0, r = rng(seedOf(I.at, u0, v0, plane.charCodeAt(0))), px = 1/s, amt = D.amount || 1;
  if (I.inner) { if (D.shade) { g.fillStyle = COOL(.2); g.fillRect(u0, v0, w, h); } return; }
  const big = ['pier','arch','girder','deck'].includes(I.part), body = big && I.part !== 'deck', line = (pts, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
  if (D.patch && big) { const n = Math.round(w*h*5*amt), b0 = Math.ceil(v0/U)*U;
    for (let i = 0; i < n; i++) { const hh = r() < .5 ? U : U/2, v = b0+Math.floor(r()*Math.max(1, (h-hh)/(U/2)))*(U/2), u = u0+Math.floor(r()*w/(U/2))*(U/2), bw = U*(1+Math.floor(r()*3)*.5);
      g.fillStyle = r() < .5 ? LIGHT(.14) : DARK(.1); g.fillRect(u, v, Math.min(bw, u1-u), Math.min(hh, v1-v)); } }
  if (D.shade && body) { let gr = g.createLinearGradient(0, v1, 0, v1-.32); gr.addColorStop(0, COOL(.28)); gr.addColorStop(1, COOL(0)); g.fillStyle = gr; g.fillRect(u0, v1-.32, w, .32);
    if (v0 <= .01) { gr = g.createLinearGradient(0, v0, 0, v0+.55); gr.addColorStop(0, COOL(.16)); gr.addColorStop(1, COOL(0)); g.fillStyle = gr; g.fillRect(u0, v0, w, .55); } }
  if (D.tide && body && v0 <= .01) for (const [top, a] of [[.2, .13], [.09, .3]]) { g.beginPath(); g.moveTo(u0, v0); for (let u = u0; u <= u1+.001; u += .035) g.lineTo(u, v0+top*(.65+.5*r())); g.lineTo(u1, v0); g.closePath(); g.fillStyle = `rgba(36,60,54,${a})`; g.fill(); }
  if (D.streak && (big || I.part === 'rail')) { const n = Math.round(w*4*amt*(.4+r()));
    for (let i = 0; i < n; i++) { const u = u0+r()*w, L = Math.min(h*.92, .1+r()*r()*.75), ww = .012+r()*.03, lite = r() < .25, gr = g.createLinearGradient(0, v1, 0, v1-L);
      gr.addColorStop(0, lite ? LIGHT(.22) : DARK(.26)); gr.addColorStop(1, lite ? LIGHT(0) : DARK(0)); g.fillStyle = gr; g.fillRect(u-ww/2, v1-L, ww, L); } }
  if (D.mold && big) {
    if (I.part === 'deck') { for (let u = Math.ceil(u0/(2*U)+.01)*2*U; u < u1-.01; u += 2*U) line([[u, v0], [u, v1]], DARK(.28), px); }   // 床の継ぎ目
    else { if (h > .5 && !I.prof) { const v = v1-U*.75; line([[u0, v], [u1, v]], DARK(.42), px); line([[u0, v-1.3*px], [u1, v-1.3*px]], LIGHT(.4), px); }   // 帯の線(彫った線:暗い線の下に明るい線)
      const n = Math.floor(w*h*.9*amt+r()*.7);
      for (let i = 0; i < n; i++) { const pw = r() < .5 ? .1 : .06, ph = pw > .08 ? .07 : .1, u = u0+.04+r()*Math.max(0, w-pw-.08), v = v0+.06+r()*Math.max(0, h-ph-.3); if (I.solid && !(I.solid(u, v) && I.solid(u+pw, v) && I.solid(u, v+ph) && I.solid(u+pw, v+ph))) continue;
        g.strokeStyle = DARK(.4); g.lineWidth = px; g.strokeRect(u, v, pw, ph); line([[u+px, v+px], [u+pw-px, v+px]], LIGHT(.35), px); g.fillStyle = DARK(.5); for (const k of [.2, .8]) g.fillRect(u+pw*k-px*.6, v+ph*.5-px*.6, px*1.2, px*1.2); }
      if (I.prof) { const ring = [], T = .075;   // アーチの石の輪:下の線に沿った帯と、石の割り目
        for (let i = 1; i < I.prof.length-1; i++) { const a = I.prof[i-1], p = I.prof[i], b = I.prof[i+1]; if (p[1] <= .001 || a[1] <= .001 || b[1] <= .001) { if (ring.length) { line(ring, DARK(.38), px); ring.length = 0; } continue; }
          let nx = -(b[1]-a[1]), ny = b[0]-a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (ny < 0) { nx = -nx; ny = -ny; } const q = [p[0]+nx*T, p[1]+ny*T]; ring.push(q); if (i % 2 === 0) line([p, q], DARK(.34), px); }
        if (ring.length) line(ring, DARK(.38), px); } } }
  if (D.niche && body && w >= .24 && h >= .3) { const n = Math.floor(w*h*1.1*amt+r()*.8), snap = v => Math.round(v/(U/4))*(U/4), d = U/3;
    for (let i = 0; i < n; i++) { const nw = r() < .5 ? U/2 : U*.75, nh = r() < .5 ? U/2 : U, u = snap(u0+.05+r()*Math.max(0, w-.1-nw)), v = snap(v0+.1+r()*Math.max(0, h-.3-nh)); if (u < u0+.03 || u+nw > u1-.03 || v+nh > v1-.1) continue;
      if (I.solid && !(I.solid(u-.02, v-.02) && I.solid(u+nw+.02, v-.02) && I.solid(u-.02, v+nh) && I.solid(u+nw+.02, v+nh))) continue;
      g.save(); g.beginPath(); g.rect(u, v, nw, nh); g.clip(); g.fillStyle = I.tones.self; g.fillRect(u, v, nw, nh); g.fillStyle = COOL(.5); g.fillRect(u, v, nw, nh);   // 奥の壁(陰)
      const quad = (pts, col, sh) => { g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = col; g.fill(); if (sh) { g.fillStyle = COOL(sh); g.fill(); } };
      quad([[u, v], [u+nw, v], [u+nw+d, v+d], [u+d, v+d]], I.tones.top, .12); quad([[u, v], [u, v+nh], [u+d, v+nh+d], [u+d, v+d]], I.tones.other, .18); g.restore(); } }
  if (D.crack && big) { const n = Math.floor(w*h*1.1*amt+r()*.6);
    for (let i = 0; i < n; i++) { let p = [u0+r()*w, v0+h*(.3+r()*.7)], a = -Math.PI/2+(r()-.5)*1.2; const pts = [p], k = 4+Math.floor(r()*4);
      for (let j = 0; j < k; j++) { a += (r()-.5)*1.2; const l = .03+r()*.05; p = [p[0]+Math.cos(a)*l, p[1]+Math.sin(a)*l]; pts.push(p); if (j === 1 && r() < .4) line([p, [p[0]+.05*(r()-.5), p[1]-.04-r()*.04]], DARK(.5), px*.8); }
      line(pts, DARK(.55), px*.9); } }
  if (D.edge) { let u = u0; const pts = []; while (u < u1) { const l = .05+r()*.22, e = Math.min(u1, u+l); pts.push([u, e]); u = e+(r() < .6 ? .01+r()*.05 : 0); }
    for (const [a, b] of pts) line([[a, v1-px], [b, v1-px]], LIGHT(.55), px*1.1);
    if (I.part === 'rail' || I.part === 'post') line([[u0, v0+px*.5], [u1, v0+px*.5]], DARK(.3), px); }
  if (D.speck) { const n = Math.round(w*14*amt), n2 = Math.round(h*5*amt), dot = (u, v) => { const z = .008+r()*.014; g.fillStyle = r() < .55 ? LIGHT(.6) : DARK(.4); g.fillRect(u, v, z, z*(.6+r()*.8)); };
    for (let i = 0; i < n; i++) dot(u0+r()*w, v1-.004-r()*r()*.07); for (let i = 0; i < n2; i++) dot(r() < .5 ? u0+r()*r()*.04 : u1-.01-r()*r()*.04, v0+r()*h); }
}

// 影の質感の模様(色つき・透ける所あり)。solid は模様なし
const tiles = new Map();
export function shadowTile(style, cool) { const key = style+cool; if (tiles.has(key)) return tiles.get(key); const n = 48, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), col = cool ? '#1c2642' : '#1e1812'; g.fillStyle = col; g.strokeStyle = col;
  if (style === 'hatch') { g.lineWidth = 2.2; for (let i = -n; i < n*2; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i+n, n); g.stroke(); } }
  else if (style === 'dots') { for (let y = 0; y < n; y += 6) for (let x = (y/6)%2 ? 3 : 0; x < n; x += 6) { g.beginPath(); g.arc(x+1.5, y+1.5, 1.9, 0, 7); g.fill(); } }
  else if (style === 'grain') { const r = rng(5), im = g.createImageData(n, n), rgb = cool ? [28,38,66] : [30,24,18]; for (let i = 0; i < n*n; i++) { im.data.set(rgb, i*4); im.data[i*4+3] = r() < .22 ? 60 : 255; } g.putImageData(im, 0, 0); }
  else g.fillRect(0, 0, n, n);
  tiles.set(key, c); return c; }
export function hull(pts) { const p = pts.slice().sort((a, b) => a[0]-b[0] || a[1]-b[1]), cr = (o, a, b) => (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length-2], lo[lo.length-1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length-2], up[up.length-1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1)); }
