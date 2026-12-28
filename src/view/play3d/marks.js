// 目印:空間を囲む枠、レンズの光、引出し線
import { snow } from '../snow.js';
import { V, SNOWK, HOLD } from './config.js';
import { $, S, main, P2, rectOf, eyeOf, cvL, cvR, ent, lastEnt, connected } from './state.js';

// ドローンから、映像の枠までの引出し線の道すじ
export function leadPath(e, cv, W) {
  const b = cv.parentElement.getBoundingClientRect(),
    m = main.getBoundingClientRect(),
    eye = P2(...eyeOf(e)),
    end = [b.left - m.left + b.width / 2 - S.geo.tx, b.top - m.top - S.geo.ty];
  const obs = S.ents
    .filter(o => o !== e)
    .flatMap(o => {
      const r = rectOf(o),
        q = P2(...eyeOf(o));
      return [
        { X0: r.X0 - 4, X1: r.X1 + 4, Y0: r.Y0 - 4, Y1: r.Y1 + 4 },
        { X0: q[0] - 12, X1: q[0] + 12, Y0: q[1] - 12, Y1: q[1] + 16 },
      ];
    });
  if ($('prog')) {
    const r = $('prog').getBoundingClientRect();
    obs.push({
      X0: r.left - m.left - S.geo.tx - 6,
      X1: r.right - m.left - S.geo.tx + 6,
      Y0: r.top - m.top - S.geo.ty - 6,
      Y1: r.bottom - m.top - S.geo.ty + 6,
    });
  } // 順番の表示(見本のページには無い)をよける
  return route([eye[0], eye[1] + 10], end, obs, W, S.geo.tx);
}

// 引出し線の道すじ:縦と横だけで折れる。ほかのカメラ空間の枠とドローンを、できるだけ避ける
function route(a, b, obs, W, tx) {
  const hit = (p, q, r) =>
      Math.max(p[0], q[0]) > r.X0 && Math.min(p[0], q[0]) < r.X1 && Math.max(p[1], q[1]) > r.Y0 && Math.min(p[1], q[1]) < r.Y1,
    cands = [];
  for (let y = a[1] + 8; y < b[1] - 6; y += 8) cands.push([a, [a[0], y], [b[0], y], b]); // 縦 → 横 → 縦
  for (const x of [-tx + 12, W - tx - 12])
    for (let y = Math.max(a[1], b[1] - 60); y < b[1] - 6; y += 10) cands.push([a, [x, a[1]], [x, y], [b[0], y], b]); // 横(画面の端へ)→ 縦 → 横 → 縦
  let best = null,
    bs = 1e9;
  for (const c of cands) {
    let s = 0;
    for (let i = 1; i < c.length; i++) {
      s += (Math.abs(c[i][0] - c[i - 1][0]) + Math.abs(c[i][1] - c[i - 1][1])) * 0.01;
      for (const r of obs) if (hit(c[i - 1], c[i], r)) s += 10;
    }
    if (s < bs) {
      bs = s;
      best = c;
    }
  }
  return best || [a, [a[0], b[1] - 8], [b[0], b[1] - 8], b];
}

// 枠(上の層に平らに描く):左の映像の空間は太い線と角の印、選択中は太い線と映像の枠への引出し線、まだ繋いでいない空間は細い線。レンズから出る光が、枠の幅まで開く
export function marks(c, now, W) {
  const F = V.frame,
    INK = '#2b2a27',
    rv = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',');
  if (S.phase === 'done') return;
  // クリアの通しで、窓が門に切り替わる所:空間の枠の中が、一瞬砂嵐になって、薄れる
  if (S.phase === 'clear' && S.cutN && now - S.cutAt < HOLD.snow * 1000) {
    const r = rectOf(S.cutE);
    c.save();
    c.globalAlpha = 1 - (now - S.cutAt) / (HOLD.snow * 1000);
    snow(c, r.X0, r.Y0, r.X1 - r.X0, r.Y1 - r.Y0, SNOWK, now);
    c.restore();
  }
  const last = lastEnt(),
    right = S.cand != null ? ent(S.cand) : null,
    rects = new Map(S.ents.map(e => [e, rectOf(e)]));
  for (const e of S.ents) {
    const on = e === last || e === right;
    if ((!on && connected(e)) || (S.fx && e === S.fx.e && S.fx.hide)) continue;
    const { X0, X1, Y0, Y1 } = rects.get(e),
      eye = P2(...eyeOf(e));
    const colr = e === last ? INK : F.color,
      rgbv = rv(colr);
    c.save();
    c.globalAlpha = on ? 1 : 0.5; // 左の映像の組(空間の枠・引出し線・映像の枠)は黒、選択中の組は赤
    {
      const out = eye[0] < X0 || eye[0] > X1 || eye[1] < Y0 || eye[1] > Y1,
        cx = (X0 + X1) / 2 - eye[0],
        cy = (Y0 + Y1) / 2 - eye[1];
      let pa, pb;
      if (out) {
        const cs = [
          [X0, Y0],
          [X1, Y0],
          [X1, Y1],
          [X0, Y1],
        ]
          .map(p => ({ p, a: Math.atan2(cx * (p[1] - eye[1]) - cy * (p[0] - eye[0]), cx * (p[0] - eye[0]) + cy * (p[1] - eye[1])) }))
          .sort((u, v) => u.a - v.a);
        pa = cs[0].p;
        pb = cs[3].p;
      } else {
        pa = [X0, Y0];
        pb = [X1, Y0];
      }
      const gr = c.createLinearGradient(eye[0], eye[1], (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2);
      gr.addColorStop(0, `rgba(${rgbv},${F.fan})`);
      gr.addColorStop(1, `rgba(${rgbv},${F.fan * 0.15})`);
      c.fillStyle = gr;
      c.beginPath();
      c.moveTo(...eye);
      c.lineTo(...pa);
      c.lineTo(...pb);
      c.closePath();
      c.fill();
    }
    if (e === right && S.selSnow) snow(c, X0, Y0, X1 - X0, Y1 - Y0, SNOWK, now); // 選択中:繰り返すたびに、枠の中が一瞬砂嵐になる
    c.strokeStyle = c.fillStyle = colr;
    const lw = F.w * (on ? 1.5 : 0.7);
    c.lineWidth = lw;
    c.strokeRect(X0, Y0, X1 - X0, Y1 - Y0);
    if (e === last) {
      const t = Math.max(3, (X1 - X0) * 0.07),
        L2 = Math.max(6, (X1 - X0) * 0.17);
      for (const [cx, cy, sx, sy] of [
        [X0, Y0, 1, 1],
        [X1, Y1, -1, -1],
      ]) {
        c.lineWidth = lw * 2;
        c.beginPath();
        c.moveTo(cx + sx * L2, cy);
        c.lineTo(cx, cy);
        c.lineTo(cx, cy + sy * L2);
        c.stroke();
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx + sx * t, cy);
        c.lineTo(cx, cy + sy * t);
        c.closePath();
        c.fill();
      }
    }
    if (!on && e.kind === 'space' && S.phase === 'play') {
      const p = ((now / 1000 + e.key * 1.3) % 3.6) / 0.9;
      if (p < 1) {
        const d = p * 14;
        c.globalAlpha = (1 - p) * 0.6;
        c.lineWidth = 1.2;
        c.strokeRect(X0 - d, Y0 - d, X1 - X0 + 2 * d, Y1 - Y0 + 2 * d);
      }
    } // ときどき、枠から外へパルスが出る(押せる、の合図)
    c.restore();
  }
  // ドローンから、映像の枠へ引出し線(左:最後に繋いだ空間 → 左の枠。右:選択中 → 右の枠)
  const lead = (e, cv, colr) => {
    const path = leadPath(e, cv, W);
    c.save();
    c.strokeStyle = c.fillStyle = colr;
    c.lineWidth = F.w * 1.2;
    c.lineJoin = 'miter';
    c.beginPath();
    path.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.stroke();
    c.fillRect(path[0][0] - 3, path[0][1] - 3, 6, 6);
    c.restore();
  };
  if (S.phase !== 'clear' && !S.fx) {
    lead(last, cvL, INK);
    if (right) lead(right, cvR, F.color);
  }
}
