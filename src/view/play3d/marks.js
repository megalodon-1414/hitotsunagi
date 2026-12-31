// 目印:カメラ空間の点とピン、撮る範囲の光、映像への引出し線、壁とぶつかった印
import { INK, NEXT } from './config.js';
import { camNow, lookPoint, spotOf } from './people.js';
import { D, toWorld, videoVP } from './space.js';
import { S, Z, clamp, cur, cvL, cvR, g, idle, main, out, spaceOf } from './state.js';

const WHITE = '#fdfdff',
  RED = '224,65,47';

// ---- カメラ空間の点とピン ----(いつもは小さい点。動かせるドローンが近づくと、地図のピンになる)
// 後ろの白:点・ピンと同じ形を、まわりへ狭くぼかす。blur 広がり(画素)、pin・dot 重ねる回数(濃さ。点は小さくて薄まるので多い)
export const GLOW = { blur: 9, pin: 2, dot: 6 };
// ピンの中の印。?pin=名前 で見比べられる。(x, y) が真ん中
const PINS = {
  video(x, y) {
    g.beginPath();
    g.roundRect(x - 7.6, y - 4.4, 9.8, 8.8, 2);
    g.fill();
    g.lineJoin = 'round';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x + 3.7, y);
    g.lineTo(x + 7.6, y - 3.6);
    g.lineTo(x + 7.6, y + 3.6);
    g.closePath();
    g.fill();
    g.stroke();
  },
  rec(x, y) {
    g.lineWidth = 1.7;
    g.beginPath();
    g.arc(x, y, 6.9, 0, 7);
    g.stroke();
    g.beginPath();
    g.arc(x, y, 3.6, 0, 7);
    g.fill();
  },
  dot(x, y) {
    g.beginPath();
    g.arc(x, y, 4.4, 0, 7);
    g.fill();
  },
};
const PIN = PINS[new URLSearchParams(location.search).get('pin')] || PINS.video,
  HEAD = 27, // ピンの頭の高さと、半径(画素)
  R = 12;
// 形 shape を、白くぼかした後ろと一緒に塗る。times 重ねる回数
function stamp(shape, times) {
  g.save();
  g.shadowColor = WHITE;
  g.shadowBlur = GLOW.blur * Z.dpr;
  g.fillStyle = WHITE;
  for (let i = 0; i < times; i++) {
    shape();
    g.fill();
  }
  g.restore();
  g.fillStyle = NEXT;
  shape();
  g.fill();
}
export const pinAt = s => cur.view.pr(spotOf(s)); // ピンの足もと。画面の上
export function spots() {
  const hint = S.stage.hint.find(id => !S.st.used.includes(id));
  for (const s of idle()) {
    if (s.id === S.hidden || S.rise) continue;
    const [x, y] = pinAt(s),
      k = s.id === S.close ? clamp((S.sig - 0.25) / 0.5) : 0, // 点からピンへ
      e = out(k);
    if (k < 1) {
      // 押してほしい所は、いつも1か所だけ光る。ここか、右の映像の枠
      if (s.id === hint && !S.aim && !S.fx) {
        const t = (S.time % 2.6) / 1.5;
        for (const d of [0, 0.22]) {
          const q = t - d;
          if (q <= 0 || q >= 1) continue;
          g.strokeStyle = `rgba(${RED},${0.75 * (1 - q)})`;
          g.lineWidth = 1.6;
          g.beginPath();
          g.arc(x, y - 6, 6 + 15 * out(q), 0, 7);
          g.stroke();
        }
      }
      if (!k) stamp(() => {
        g.beginPath();
        g.arc(x, y - 6, 5.5, 0, 7);
      }, GLOW.dot);
    }
    if (!k) continue;
    const a = Math.asin(R / HEAD);
    g.save();
    g.translate(x, y);
    g.scale(0.45 + 0.55 * e, 0.45 + 0.55 * e);
    stamp(() => {
      g.beginPath();
      g.arc(0, -HEAD, R, Math.PI - a, a);
      g.lineTo(0, 0);
      g.closePath();
    }, GLOW.pin);
    g.fillStyle = g.strokeStyle = WHITE;
    PIN(0, -HEAD);
    g.restore();
  }
}

// ---- 撮っている向きの光 ----(箱庭の画面。左の映像は黒、動かせるドローンは、カメラ空間に近いときだけ赤)
export function fans() {
  const one = (d, target, color, len, k = 1) => {
    const [x, y] = cur.view.pr(d.p),
      to = cur.view.pr(target),
      a = Math.atan2(to[1] - y, to[0] - x),
      h = 0.36,
      gr = g.createRadialGradient(x, y, 6, x, y, len);
    gr.addColorStop(0, `rgba(${color},${0.5 * k})`);
    gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
    g.lineTo(x + Math.cos(a - h) * len, y + Math.sin(a - h) * len);
    g.lineTo(x + Math.cos(a + h) * len, y + Math.sin(a + h) * len);
    g.closePath();
    g.fill();
  };
  if (!S.end) one(S.now, lookPoint(S.shots[S.see]), '43,42,39', 62);
  if (S.close && S.mode === 'whole') {
    const [x, y, z] = spotOf(spaceOf(S.close));
    one(S.dr, [x, y, z - 0.9], RED, 66, S.sig);
  }
}

// ---- ドローンから映像の枠への、引出し線 ----(曲がる高さは、枠の上の決まった所。ドローンが動いても、縦の線が横へずれるだけ)
//   ドローンがカメラ空間に近いと、線の上を信号が流れ、届くと右の枠が光る(押すと近づける合図)
export const CALL = { every: 2.6, run: 0.75, glow: 1.25, tail: 64 }; // 秒:くり返し、流れる長さ、光る長さ/尾の長さ(画素)。仮
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const offOf = () => (S.open ? spaceOf(S.open).at : [0, 0]); // 回す画面は、空間を原点に置いて描く
const posOf = ({ p }) => cur.view.pr([p[0] - offOf()[0], p[1] - offOf()[1], p[2]]);
const frameOf = cv => {
  const m = main.getBoundingClientRect(),
    b = cv.parentElement.getBoundingClientRect();
  return { left: b.left - m.left, right: b.right - m.left, top: b.top - m.top, bottom: b.bottom - m.top };
};
// 線の道筋。画面の点の並び
function leadOf(d, cv, high) {
  const { left, right, top } = frameOf(cv),
    [x, y0] = posOf(d),
    y = y0 + 8,
    mid = (left + right) / 2;
  if (y > top - 4) return null;
  if (S.open && x > left + 14 && x < right - 14) return [[x, y], [x, top]]; // 寄った画面では、枠の真上にいるので、まっすぐ下ろす
  return [[x, y], [x, top - high], [mid, top - high], [mid, top]];
}
export function leads() {
  const line = (d, cv, color, high, k) => {
    const pts = leadOf(d, cv, high);
    if (!pts) return;
    g.strokeStyle = color;
    g.globalAlpha = 0.38 * k;
    g.lineWidth = 1.2;
    g.lineJoin = 'miter';
    g.lineCap = 'butt';
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.stroke();
    g.globalAlpha = 1;
  };
  if (S.end || (S.fx && S.fx.g === 'b')) return;
  if (!S.open) line(S.now, cvL, INK, 37, 1);
  if (S.focus) line(S.dr, cvR, NEXT, 51, 1);
  else if (S.mode === 'whole') {
    line(S.dr, cvR, NEXT, 51, S.sig);
    if (S.aim) call(leadOf(S.dr, cvR, 51));
  }
}
function call(pts) {
  const t = (S.time - S.aimAt) % CALL.every;
  if (quiet.matches) return glow(0.4, 0); // 動きを減らす設定では、光ったまま
  if (t < CALL.run + 0.15 && pts) signal(pts, t / CALL.run);
  if (t > CALL.run) glow((t - CALL.run) / CALL.glow, 1);
}
// 線の上を流れる信号。頭が明るく、尾へ薄くなる。k は 0 ドローン 〜 1 枠
function signal(pts, k) {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])),
    all = seg.reduce((a, b) => a + b, 0),
    head = all * k * (2 - Math.min(1, k)),
    at = d => {
      for (let i = 0; i < seg.length; i++) {
        if (d <= seg[i] || i === seg.length - 1) return pts[i].map((v, j) => v + (pts[i + 1][j] - v) * Math.min(1, d / Math.max(0.01, seg[i])));
        d -= seg[i];
      }
    },
    n = 16;
  g.lineCap = 'butt';
  for (let i = 0; i < n; i++) {
    const a = head - (CALL.tail * (i + 1)) / n,
      b = head - (CALL.tail * i) / n;
    if (b <= 0 || a >= all) continue;
    const q = 1 - i / n;
    g.strokeStyle = `rgba(${RED},${q ** 1.6})`;
    g.lineWidth = 1.2 + 2.2 * q;
    g.beginPath();
    g.moveTo(...at(Math.max(0, a)));
    g.lineTo(...at(Math.min(all, b)));
    g.stroke();
  }
  if (head < all) {
    const [x, y] = at(head);
    g.fillStyle = `rgba(${RED},.22)`;
    g.beginPath();
    g.arc(x, y, 7, 0, 7);
    g.fill();
    g.fillStyle = NEXT;
    g.beginPath();
    g.arc(x, y, 3.2, 0, 7);
    g.fill();
  }
}
// 右の枠が光る。枠から外へ、にじんだ光が広がって消える。輪の線は使わない(枠や影の線と重なって、太い線がちらついて見えるため)
function glow(k, move) {
  if (k >= 1) return;
  const { left, right, top, bottom } = frameOf(cvR),
    up = Math.min(1, k / 0.14), // 急に現れず、すっと点く
    a = up * (1 - k) ** 1.4,
    wide = 9 + 13 * (move ? out(k) : 0.5),
    n = 9;
  g.fillStyle = `rgba(${RED},${0.13 * a})`;
  for (let i = 1; i <= n; i++) {
    const w = (wide * i) / n;
    g.beginPath();
    g.roundRect(left - w, top - w, right - left + 2 * w, bottom - top + 2 * w, 18 + w);
    g.fill();
  }
}

// 箱庭の壁(当たった所だけ、波のように見える)と、ぶつかった印
export function impacts() {
  if (S.wall) {
    const { p, dir, t } = S.wall,
      e = dir === 'x' ? [0, 1] : [1, 0],
      at = ([a, b]) => cur.view.pr([p[0] + e[0] * a, p[1] + e[1] * a, p[2] + 0.4 + b]),
      n = 5,
      st = 0.45;
    g.strokeStyle = NEXT;
    g.lineWidth = 2;
    for (let i = -n; i <= n; i++)
      for (let j = -n; j < n; j++) {
        const r = Math.hypot(i, j + 0.5) / n,
          w = clamp(1 - Math.abs(r - out(t) * 1.1) * 2.4) * (1 - t);
        if (w < 0.03 || r > 1) continue;
        g.globalAlpha = w;
        for (const f of [v => v, ([a, b]) => [b, a]]) {
          g.beginPath();
          g.moveTo(...at(f([i * st, j * st])));
          g.lineTo(...at(f([i * st, (j + 1) * st])));
          g.stroke();
        }
      }
    g.globalAlpha = 1;
  }
  if (S.beam) {
    const [a, b] = [S.beam.a, S.beam.b].map(p => cur.view.pr(p)),
      { t } = S.beam;
    g.strokeStyle = NEXT;
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    g.setLineDash([1, 7]);
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    g.stroke();
    g.setLineDash([]);
  }
  if (S.spark) {
    const [x, y] = cur.view.pr([S.spark.p[0], S.spark.p[1], S.spark.p[2] + 0.45]),
      { t } = S.spark;
    g.strokeStyle = NEXT;
    g.lineWidth = 3.5 * (1 - t) + 0.5;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      g.moveTo(x + Math.cos(a) * (8 + 16 * t), y + Math.sin(a) * (8 + 16 * t));
      g.lineTo(x + Math.cos(a) * (14 + 24 * t), y + Math.sin(a) * (14 + 24 * t));
    }
    g.stroke();
  }
}

// ---- 寄った画面の、撮る範囲 ----(光の当たる所だけ、色が残る)
// カメラに映る範囲の、見る点の所での四隅
function screenOf(eye, tar, fov) {
  const f = tar.map((v, i) => v - eye[i]),
    l = Math.hypot(...f),
    n = f.map(v => v / l),
    r0 = Math.hypot(n[0], n[1]),
    r = [-n[1] / r0, n[0] / r0, 0],
    u = [r[1] * n[2], -r[0] * n[2], r[0] * n[1] - r[1] * n[0]],
    h = Math.tan((fov * D) / 2) * l;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => tar.map((v, i) => v + r[i] * a * h + u[i] * b * h));
}
let light = null; // { from ドローンの場所, to 見る点の所の四隅 }
export function framing(s, q, dr) {
  light = null;
  if (S.zoom < 0.6) return null;
  const c = camNow(s),
    eye = toWorld(c.eye, q),
    target = toWorld(c.target, q);
  light = { from: dr.p, to: screenOf(eye, target, c.fov) };
  return videoVP({ eye, target, fov: c.fov });
}
export function beam() {
  if (!light || !S.open) return;
  const k = clamp((S.zoom - 0.6) / 0.4),
    d = cur.view.pr(light.from),
    P = light.to.map(p => cur.view.pr(p));
  for (let i = 0; i < 4; i++) {
    const a = P[i],
      b = P[(i + 1) % 4],
      gr = g.createLinearGradient(...d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    gr.addColorStop(0, `rgba(${RED},${0.3 * k})`);
    gr.addColorStop(1, `rgba(${RED},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(...d);
    g.lineTo(...a);
    g.lineTo(...b);
    g.closePath();
    g.fill();
  }
}
