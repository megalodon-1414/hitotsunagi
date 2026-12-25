// 砂嵐(映像が切り替わる一瞬の乱れ)。見え方を選べる。画面なしでは使わない、描くだけの部品
//   snow(ctx, x, y, w, h, kind, now):今の座標のまま、四角の中に描く
//   kind 0 粗い粒 / 1 細かい粒 / 2 横に流れる粒と明るい帯 / 3 ビデオの乱れ(控えめ):下の絵を半分残して、やわらかい粒を重ね、横の乱れの線を少しと、薄い帯を流す
export const SNOW_NAMES = ['A 粗い粒', 'B 細かい粒', 'C 横に流れる', 'D ビデオの乱れ(控えめ)'];
const S = 128, tiles = {};
function tile(name) { if (tiles[name]) return tiles[name]; const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), im = c.createImageData(S, S), d = im.data;
  for (let y = 0; y < S; y++) { let run = 0, v = 0; for (let x = 0; x < S; x++) { if (name === 'streak') { if (run-- <= 0) { run = 1+Math.random()*7 | 0; v = Math.random() < .5 ? 20+Math.random()*90 : 150+Math.random()*105; } } else if (name === 'soft') v = 150+(Math.random()+Math.random()-1)*110; else v = name === 'coarse' ? (Math.random() < .5 ? 40+Math.random()*60 : 170+Math.random()*80) : 128+(Math.random()+Math.random()+Math.random()-1.5)*150;
      const i = (y*S+x)*4; d[i] = d[i+1] = d[i+2] = Math.max(0, Math.min(255, v)); d[i+3] = 255; } }
  c.putImageData(im, 0, 0); return tiles[name] = cv; }
export function snow(ctx, x, y, w, h, kind = 3, now = 0) { const t = tile(kind === 0 ? 'coarse' : kind === 2 ? 'streak' : kind === 3 ? 'soft' : 'fine'), k = kind === 0 ? 3 : kind === 2 ? 2 : 1.5, r = Math.random;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.imageSmoothingEnabled = false;
  if (kind === 3) ctx.globalAlpha = .5;   // 下の絵(止まった映像や箱庭)が、半分透けて見える
  const ox = r()*S*k, oy = r()*S*k; for (let yy = y-oy; yy < y+h; yy += S*k) for (let xx = x-ox; xx < x+w; xx += S*k) ctx.drawImage(t, xx, yy, S*k, S*k);
  if (kind === 2) for (let i = 0; i < 3; i++) { const y0 = (now*.5+i*h/3) % h; ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x, y+y0, w, h*.05); }
  if (kind === 3) { ctx.globalAlpha = 1; for (let i = 0; i < 5; i++) { const ly = y+r()*h, lw = w*(.15+r()*.5); ctx.fillStyle = r() < .6 ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.3)'; ctx.fillRect(x+r()*(w-lw), ly, lw, Math.max(1, h*.008)); }
    const by = (now*.9) % (h*1.3)-h*.2; ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(x, y+by, w, h*.2); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x, y+by+h*.2, w, Math.max(1, h*.012)); }
  ctx.restore(); }
