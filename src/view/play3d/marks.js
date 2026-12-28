// 目印:撮れる場所、ドローンの番号札と引出し線、撮る範囲の枠、壁とぶつかった印
import { isStair } from '../../rules/find.js';
import { INK, NEXT, V } from './config.js';
import { lookOf, PLATES } from './parts.js';
import { aimCam, camNow } from './people.js';
import { D, camOf, toWorld, viewOf } from './space.js';
import { $, S, Z, blit, box, clamp, copy, cur, cvL, cvR, g, idle, main, out, poseOf, rectOf, roadOf, spaceOf } from './state.js';

const WHITE = '#ffffff';

// ---- 撮れる場所の見せ方 ---- (仮。初めは DRONE:次を撮るドローンが飛んで行って、撮る範囲の枠で示すだけ。A・B は、いつも見えている目印。ユーザーと相談し直す。案を足すときは、MARKS に [名前, 絵を返す関数(空間, 次に押す所か)] を足す)
export const MARKS = [
  ['DRONE', () => copy()],
  ['A', outline], // 形のまわりを、太い線で囲む
  ['B', corners], // カメラの画面の四隅の印を、空間に立てる
];
let layers = [],
  layerKey = '';
export function highlights() {
  const hint = S.stage.hint.find(id => !S.st.used.includes(id)),
    key = [S.name, Z.W, Z.H, Z.dpr, S.mark, S.st.used].join();
  if (key !== layerKey) {
    layerKey = key;
    layers = idle().map(s => ({ on: s.id === hint, cv: MARKS[S.mark][1](s, s.id === hint) }));
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const l of layers) {
    g.globalAlpha = l.on ? 0.6 + 0.4 * Math.sin(S.time * 4) ** 2 : 0.9;
    g.drawImage(l.cv, 0, 0);
  }
  g.restore();
}
// 影の無い立体だけを描いた絵
function bare(list) {
  const cv = copy();
  S.R.draw(list, { vp: viewOf(S.view, Z.W, Z.H).vp, viewport: [0, 0, box.width, box.height], look: { ...lookOf(false), shadow: 0, shadowWalk: 0 }, clear: [0, 0, 0, 0] });
  blit(cv.getContext('2d'));
  return cv;
}
function outline(s, on) {
  const mask = bare(PLATES[s.set](S.P, s).flatMap(([items, l]) => S.P.pose(items, l, poseOf(s)))),
    cv = copy(),
    c = cv.getContext('2d'),
    ring = (r, color) => {
      const t = copy(),
        x = t.getContext('2d');
      for (let i = 0; i < 24; i++) x.drawImage(mask, Math.cos((i / 12) * Math.PI) * r * Z.dpr, Math.sin((i / 12) * Math.PI) * r * Z.dpr);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = color;
      x.fillRect(0, 0, t.width, t.height);
      c.drawImage(t, 0, 0);
    };
  ring(on ? 5 : 4, on ? NEXT : INK);
  ring(on ? 2 : 2.4, WHITE);
  c.globalCompositeOperation = 'destination-out';
  c.drawImage(mask, 0, 0);
  return cv;
}
function corners(s, on) {
  const list = [],
    q = poseOf(s),
    [x0, x1, z0, z1] = [-1.5, 1.35, -0.6, isStair(s) ? 2.05 : 1.45],
    w = on ? 0.045 : 0.032,
    color = on ? NEXT : INK;
  for (const [x, dx] of [[x0, 1], [x1, -1]])
    for (const [z, dz] of [[z0, 1], [z1, -1]]) {
      const p = (a, b) => toWorld([x + dx * a, 0.5, z + dz * b], q);
      list.push([p(0, 0), p(0.6, 0), w, color], [p(0, 0), p(0, 0.6), w, color]);
    }
  const mesh = S.P.beams(list),
    cv = bare([{ mesh }]);
  S.R.gl.deleteBuffer(mesh.buf);
  S.R.gl.deleteVertexArray(mesh.vao);
  return cv;
}

// ---- 全体の画面での、撮る範囲の枠 ----(左の映像は黒、次に撮れる所は赤。立体の上に、線だけを重ねる)
export function views() {
  const draw = (corners, eye, color, w) => {
    const P4 = corners.map(p => cur.view.pr(p)),
      e = cur.view.pr(eye);
    g.lineJoin = 'round';
    for (const [width, c] of [[w + 3, WHITE], [w, color]]) {
      g.strokeStyle = c;
      g.lineWidth = width;
      g.beginPath();
      P4.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
      g.closePath();
      g.stroke();
    }
    g.lineWidth = 0.9;
    g.beginPath();
    for (const p of P4) {
      g.moveTo(...e);
      g.lineTo(...p);
    }
    g.stroke();
  };
  if (S.see === S.shots.length - 1 || !S.fx) {
    const { road, space, stop, m } = S.shots[S.see],
      r = road && roadOf(road),
      cam = r ? r.cam : camOf(spaceOf(space), stop),
      at = r ? p => [p[0], p[1], p[2] + r.z] : p => toWorld(p, m);
    if (!S.gone) draw(screenOf(at(cam.eye), at(cam.target), cam.fov), S.now.p, INK, 2);
  }
  if (S.aim && S.mode === 'whole') {
    const s = spaceOf(S.aim),
      c = aimCam(s),
      q = poseOf(s);
    draw(screenOf(toWorld(c.eye, q), toWorld(c.target, q), c.fov), S.dr.p, NEXT, 2.6 + 0.6 * Math.sin(S.time * 4));
  }
}

// ---- ドローンの番号札 ----(色と番号が、映像の枠と同じ)
const offOf = () => (S.open ? S.stage.spaces.find(s => s.id === S.open).at : [0, 0]); // 回す画面は、空間を原点に置いて描く
const posOf = ({ p }, up = 0) => cur.view.pr([p[0] - offOf()[0], p[1] - offOf()[1], p[2] + up]);
export function tags() {
  const put = (d, n, color) => {
    const [x, y] = posOf(d, 0.42),
      w = n > 9 ? 22 : 17;
    g.fillStyle = WHITE;
    g.beginPath();
    g.roundRect(x - w / 2 - 1.5, y - 17.5, w + 3, 18, 7);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x - w / 2, y - 16, w, 15, 5.5);
    g.fill();
    g.fillStyle = WHITE;
    g.font = '600 11px "Plex Mono",ui-monospace,monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, x, y - 8);
  };
  if (!S.open && !S.gone) put(S.now, S.see, INK);
  if (!S.end && !S.ghost) put(S.dr, S.shots.length, NEXT);
}

// ---- ドローンから映像の枠への、引出し線 ----(縦と横だけで折れる。待つ空間と順番の印を、できるだけ避ける)
export function leadPath(d, cv) {
  const b = cv.parentElement.getBoundingClientRect(),
    m = main.getBoundingClientRect(),
    p = posOf(d),
    a = [p[0], p[1] + 8],
    e = [b.left - m.left + b.width / 2, b.top - m.top],
    r = $('prog').getBoundingClientRect(),
    obs = [[r.left - m.left - 6, r.top - m.top - 4, r.right - m.left + 6, r.bottom - m.top + 4], ...(S.open ? [] : idle().map(s => rectOf(s, poseOf(s), cur.view)))],
    hit = (u, v, o) => Math.max(u[0], v[0]) > o[0] && Math.min(u[0], v[0]) < o[2] && Math.max(u[1], v[1]) > o[1] && Math.min(u[1], v[1]) < o[3],
    cands = [];
  for (let y = a[1] + 8; y < e[1] - 6; y += 8) cands.push([a, [a[0], y], [e[0], y], e]); // 縦 → 横 → 縦
  for (const x of [12, Z.W - 12]) for (let y = Math.max(a[1], e[1] - 60); y < e[1] - 6; y += 10) cands.push([a, [x, a[1]], [x, y], [e[0], y], e]); // 画面の端を回る
  let best = [a, [a[0], e[1] - 8], [e[0], e[1] - 8], e],
    score = 1e9;
  for (const c of cands) {
    let n = 0;
    for (let i = 1; i < c.length; i++) {
      n += (Math.abs(c[i][0] - c[i - 1][0]) + Math.abs(c[i][1] - c[i - 1][1])) * 0.01;
      for (const o of obs) if (hit(c[i - 1], c[i], o)) n += 10;
    }
    if (n < score) [score, best] = [n, c];
  }
  return best;
}
export function leads() {
  const line = (d, cv, color) => {
    g.strokeStyle = color;
    g.lineWidth = V.frame.w * 1.2;
    g.lineJoin = 'miter';
    g.lineCap = 'butt';
    g.beginPath();
    leadPath(d, cv).forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.stroke();
  };
  const fx = S.fx && S.fx.g;
  if (fx === 'sig') return line(S.dr, cvL, INK);
  if ((fx && fx !== 'back') || S.end || S.ghost) return;
  if (!S.open) line(S.now, cvL, INK);
  if (S.recv ? S.follow : S.mode === 'turn' && S.touched) line(S.dr, cvR, NEXT);
}

// 繋いで伸びていく道を囲む四角(ほかを薄くするときに、穴を開ける所)
export function fanRects(m) {
  const pts = m.parts.flatMap(o => [[0, 0, 0], [1, 1, 0], [0, 1, 1], [1, 0, 1]].map(([x, y, z]) => cur.view.pr(toWorld([o.l[0] + x, o.l[1] + y, (o.l[2] || 0) + z * 1.4 - 0.4], m)))),
    x = pts.map(p => p[0]),
    y = pts.map(p => p[1]);
  return [[Math.min(...x) - 6, Math.min(...y) - 6, Math.max(...x) + 6, Math.max(...y) + 6]];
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

// カメラに映る範囲の、見る点の所での四隅。k は開き具合
function screenOf(eye, tar, fov, k = 1) {
  const f = tar.map((v, i) => v - eye[i]),
    l = Math.hypot(...f),
    n = f.map(v => v / l),
    r0 = Math.hypot(n[0], n[1]),
    r = [-n[1] / r0, n[0] / r0, 0],
    u = [r[1] * n[2], -r[0] * n[2], r[0] * n[1] - r[1] * n[0]],
    h = Math.tan((fov * D) / 2) * l * k;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => tar.map((v, i) => v + r[i] * a * h + u[i] * b * h));
}
// 回す画面の、撮る範囲。ドローンから出る4本の線と、見る点の所に立つ枠。映像に映るのは、この枠の中
let frameMesh;
export function frustum(s, q, dr) {
  if (S.zoom < 0.6) return [];
  const c = camNow(s),
    color = S.stop ? NEXT : '#8a857a',
    w = S.stop ? 0.035 : 0.024,
    P4 = screenOf(toWorld(c.eye, q), toWorld(c.target, q), c.fov, clamp((S.zoom - 0.6) / 0.4));
  frameMesh = S.P.beams(P4.flatMap((p, i) => [[p, P4[(i + 1) % 4], w, color], [dr.p, p, 0.011, color]]), frameMesh);
  return [{ mesh: frameMesh }];
}
