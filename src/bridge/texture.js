// 面に重ねる模様(仮の素材を計算で作る。写真を読み込んで、継ぎ目なしの模様に直すこともできる)。
// どの模様も、明るさだけの絵を2通り持つ:mid(真ん中が灰色。オーバーレイ用)、light(いちばん明るい所が白。乗算用)
const T = 256;
function rnd(seed) { let a = seed >>> 0; return () => { a = (a+0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise(n, seed) { const r = rnd(seed), L = Float32Array.from({ length:n*n }, () => r()*2-1), sm = t => t*t*(3-2*t);   // 繋がる、なめらかな乱れ(n×n の格子)
  return (x, y) => { const fx = x*n/T, fy = y*n/T, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx-x0), ty = sm(fy-y0), at = (i, j) => L[(j%n)*n+(i%n)];
    return (at(x0,y0)*(1-tx)+at(x0+1,y0)*tx)*(1-ty) + (at(x0,y0+1)*(1-tx)+at(x0+1,y0+1)*tx)*ty; }; }
function fbm(seed, ns, ws) { const fs = ns.map((n, i) => noise(n, seed+i*17)); return (x, y) => fs.reduce((t, f, i) => t+f(x, y)*ws[i], 0); }
function field(fn) { const v = new Float32Array(T*T); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) v[y*T+x] = fn(x, y); return v; }
function toTex(v, w = T, h = T, amp = 70) { let mx = -1e9, mean = 0; for (const a of v) { mean += a; if (a > mx) mx = a; } mean /= v.length;
  const mk = f => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
    for (let i = 0; i < v.length; i++) { const k = Math.max(0, Math.min(255, f(v[i]))); im.data[i*4] = im.data[i*4+1] = im.data[i*4+2] = k; im.data[i*4+3] = 255; } g.putImageData(im, 0, 0); return c; };
  return { mid:mk(a => 128+(a-mean)*amp), light:mk(a => 255+(a-mx)*amp*.8), size:w }; }

export function makeTextures() { const r = rnd(7), grainR = rnd(3), fine = Float32Array.from({ length:T*T }, () => grainR()*2-1);
  const f1 = fbm(11, [4,8,16,32], [.5,.3,.2,.12]), f2 = fbm(29, [2,4,8], [.6,.3,.15]);
  // 石積み:8段。段ごとに石の幅をばらつかせる。目地は暗い
  const rows = 8, rh = T/rows, cuts = [], tone = [];
  for (let j = 0; j < rows; j++) { const cs = []; let x = Math.floor(r()*40); while (x < T-28) { cs.push(x); x += 44+Math.floor(r()*52); } cuts.push(cs); tone.push(cs.map(() => r()*2-1)); }
  const stone = field((x, y) => { const j = Math.floor(y/rh), cs = cuts[j]; let k = cs.length-1; for (let i = 0; i < cs.length; i++) if (x >= cs[i]) k = i; if (x < cs[0]) k = cs.length-1;
    const dy = Math.min(y-j*rh, (j+1)*rh-y), dx = Math.min(...cs.map(c => Math.min(Math.abs(x-c), T-Math.abs(x-c)))), d = Math.min(dx, dy), joint = d < 1.6 ? -1.5*(1-d/1.6) : 0;
    return tone[j][k]*.42 + f1(x, y)*.55 + fine[y*T+x]*.22 + joint; });
  // コンクリート:縦に流れる汚れと、型枠の横の線
  const col = noise(32, 41), col2 = noise(64, 43);
  const concrete = field((x, y) => (col(x, 0)*.5+col2(x, 0)*.3)*(.55+.45*f2(x, y)) + f1(x, y)*.35 + fine[y*T+x]*.2 + (y%64 < 1.5 ? -1 : 0));
  const grain = field((x, y) => f1(x, y)*.5 + fine[y*T+x]*.55);
  const blotch = field((x, y) => f2(x, y));
  const wn = noise(8, 53), water = field((x, y) => { const v = Math.sin((y+wn(x, y)*18)/T*Math.PI*2*10); return (v > .82 ? .9 : 0) + f2(x, y)*.25; });
  const paper = field((x, y) => fine[y*T+x]*.7 + f1(x, y)*.35);
  // 印刷やペン画ふうのノイズ
  const hn = noise(4, 61), halftone = field((x, y) => { const row = Math.floor(y/8), cx = (Math.floor((x-(row%2)*4)/8)+.5)*8+(row%2)*4, cy = (row+.5)*8, d = Math.hypot(x-cx, y-cy), rad = 2.1+1.5*hn(x, y); return d < rad ? -1 : d < rad+1 ? -(rad+1-d) : 0; });
  const hw = noise(8, 67), hg = noise(16, 71), hatch = field((x, y) => { const d = ((x+y+hw(x, y)*5) % 8+8) % 8, on = hg(x*1.0, y*1.0) < .35; return on && d < 1.5 ? -1+(d > .8 ? (d-.8)/.7 : 0) : 0; });
  const laid = field((x, y) => (y%4 < 1 ? -.55 : 0) + (x%64 < 1 ? -.3 : 0) + f1(x, y)*.3 + fine[y*T+x]*.3);
  const sp = new Float32Array(T*T), sr = rnd(83); for (let i = 0; i < 520; i++) { const cx = Math.floor(sr()*T), cy = Math.floor(sr()*T), rad = sr() < .8 ? 1 : 2, v = sr() < .75 ? -1 : .9;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (dx*dx+dy*dy <= rad*rad && sr() < .8) sp[((cy+dy+T)%T)*T+(cx+dx+T)%T] = v; }
  const speckle = field((x, y) => sp[y*T+x] + f2(x, y)*.15);
  return { halftone:toTex(halftone, T, T, 60), hatch:toTex(hatch, T, T, 60), laid:toTex(laid, T, T, 55), speckle:toTex(speckle, T, T, 75), stone:toTex(stone), concrete:toTex(concrete), grain:toTex(grain), blotch:toTex(blotch, T, T, 90), water:toTex(water, T, T, 26), paper:toTex(paper, T, T, 46) }; }

// 写真 → 模様。明るさだけにして、端を反対側となじませ、継ぎ目なしで並ぶようにする
export function fromImage(img) { const m0 = 512/Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height), W = Math.max(64, Math.round((img.naturalWidth || img.width)*Math.min(1, m0))), H = Math.max(64, Math.round((img.naturalHeight || img.height)*Math.min(1, m0)));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
  let v = new Float32Array(W*H); for (let i = 0; i < W*H; i++) v[i] = (d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114)/255;
  const mx = Math.floor(W/6), my = Math.floor(H/6), w = W-mx, h = H-my, a = new Float32Array(w*H), o = new Float32Array(w*h);
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const t = x < mx ? x/mx : 1; a[y*w+x] = v[y*W+x]*t + (x < mx ? v[y*W+x+w]*(1-t) : 0); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = y < my ? y/my : 1; o[y*w+x] = a[y*w+x]*t + (y < my ? a[(y+h)*w+x]*(1-t) : 0); }
  let mean = 0; for (const k of o) mean += k; mean /= o.length; let sd = 0; for (const k of o) sd += (k-mean)**2; sd = Math.sqrt(sd/o.length) || 1;
  return toTex(o.map(k => (k-mean)/sd*.5), w, h); }

// 継ぎ目なしの素材 → 模様。明るさをそのまま使う(乗算で重ねると、3D の描き方 gl.js と同じ結果になる)。size は1辺の画素数
export function rawTex(img, size = 512) { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.drawImage(img, 0, 0, size, size); return { mid:c, light:c, size }; }
