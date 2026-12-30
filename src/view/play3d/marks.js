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
const offOf = () => (S.open ? spaceOf(S.open).at : [0, 0]); // 回す画面は、空間を原点に置いて描く
const posOf = ({ p }) => cur.view.pr([p[0] - offOf()[0], p[1] - offOf()[1], p[2]]);
export function leads() {
  const m = main.getBoundingClientRect(),
    line = (d, cv, color, high, k) => {
      const b = cv.parentElement.getBoundingClientRect(),
        [x, y0] = posOf(d),
        y = y0 + 8,
        [left, right, top] = [b.left - m.left, b.right - m.left, b.top - m.top],
        straight = S.open && x > left + 14 && x < right - 14; // 寄った画面では、枠の真上にいるので、まっすぐ下ろす
      if (y > top - 4) return;
      g.strokeStyle = color;
      g.globalAlpha = 0.38 * k;
      g.lineWidth = 1.2;
      g.lineJoin = 'miter';
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(x, y);
      if (straight) g.lineTo(x, top);
      else for (const p of [[x, top - high], [(left + right) / 2, top - high], [(left + right) / 2, top]]) g.lineTo(...p);
      g.stroke();
      g.globalAlpha = 1;
    };
  if (S.end || (S.fx && S.fx.g === 'b')) return;
  if (!S.open) line(S.now, cvL, INK, 37, 1);
  if (S.focus) line(S.dr, cvR, NEXT, 51, 1);
  else if (S.mode === 'whole') line(S.dr, cvR, NEXT, 51, S.sig);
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
