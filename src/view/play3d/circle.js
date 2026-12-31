// 2つの映像で、同じ丸に見える物(0066)。どちらも、-x へ歩く道の原点のマスの真ん中を、丸の真ん中にして作る
//   崩れた壁:道の手前と奥に、丸くくり抜かれた壁の残りが1つずつ。EYE から見たときだけ、2つの残りが1つの丸に合わさる
//   円形の広場:橋の途中が、両側へ丸く膨らむ。外の輪は、壁の丸と同じ大きさ・同じ形の石
import { V, LG, rgb } from './config.js';

export const R1 = 0.97, // 丸の外の半径(輪の石の外側)
  EYE = [0.5, 9.5, 0.5]; // 真横から撮るカメラ。面のデータの cam も、この離れに揃える
const R0 = 0.8, // 丸の内の半径
  N = 30, // 輪の石の数
  FULL = 2 * Math.PI;

const random = seed => {
    let n = seed * 7919;
    return () => (n = (n * 16807) % 2147483647) / 2147483647;
  },
  tone = (hex, k) => rgb(hex).map(v => Math.min(1, v * k)),
  STONE = r => tone(V.side, 0.56 + r() * 0.16); // 輪の石は、まわりのレンガより濃い。白黒の映像で、丸がはっきり出る

// くさび形の石を並べる立体。place は、[面の中の横, 面の中の縦, 面からの高さ] を、空間の中の点に変える
function mason(place) {
  const out = [];
  function quad(pts, col) {
    const p = pts.map(place),
      [a, b] = [1, 2].map(i => p[i].map((v, j) => v - p[0][j])),
      n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      l = Math.hypot(...n) || 1;
    for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p[i], ...n.map(v => v / l), ...col, 1, 1, 0);
  }
  // 角度 a0〜a1、半径 r0〜r1、高さ h0〜h1 の石
  function wedge([a0, a1], [r0, r1], [h0, h1], col) {
    const n = Math.max(1, Math.ceil((a1 - a0) / 0.12)),
      side = col.map(v => v * 0.74),
      at = (a, r, h) => [Math.cos(a) * r, Math.sin(a) * r, h];
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n,
        b = a0 + ((a1 - a0) * (i + 1)) / n;
      quad([at(a, r0, h1), at(a, r1, h1), at(b, r1, h1), at(b, r0, h1)], col);
      quad([at(b, r0, h0), at(b, r1, h0), at(a, r1, h0), at(a, r0, h0)], side);
      quad([at(a, r1, h0), at(b, r1, h0), at(b, r1, h1), at(a, r1, h1)], side);
      quad([at(b, r0, h0), at(a, r0, h0), at(a, r0, h1), at(b, r0, h1)], side);
    }
    quad([at(a0, r0, h0), at(a0, r1, h0), at(a0, r1, h1), at(a0, r0, h1)], side);
    quad([at(a1, r1, h0), at(a1, r0, h0), at(a1, r0, h1), at(a1, r1, h1)], side);
  }
  return { out, wedge };
}

// 崩れた壁の片方。near は道の手前側(+y)で、丸の左下が残る。でなければ奥側(-y)で、右上が残る
//   返すのは、輪の石 stones(頂点)と、まわりに残ったレンガ bricks(箱の部品)
export function ruinWall(near) {
  const [y0, y1] = near ? [1.04, 1.24] : [-0.24, -0.04], // 壁の厚み
    k = (EYE[1] - y1) / (EYE[1] - 0.5), // カメラに近い壁ほど、小さく作る。映像では、2つが同じ大きさになる
    [i0, i1] = near ? [12, 28] : [-3, 13], // 残っている輪の石の番号(右が 0、上へ数える)
    top = near ? 0.62 : 1.2, // レンガの残る高さ(丸の真ん中から)
    slope = near ? 0.75 : 0.34, // 上へ行くほど、内へ欠ける度合い
    r = random(near ? 5 : 3),
    m = mason(([u, v, h]) => [0.5 + u, h, 0.5 + v]),
    ring = [R0 * k, R1 * k];
  for (let i = i0; i < i1; i++) m.wedge([(i / N) * FULL + 0.006, ((i + 1) / N) * FULL - 0.006], ring, [y0, y1], STONE(r));
  m.wedge([((i0 + 0.1) / N) * FULL, ((i1 - 0.1) / N) * FULL], [ring[0] + 0.015, ring[1] - 0.015], [y0 + 0.015, y1 - 0.015], tone(V.side, 0.5)); // 石の間の目地

  const bricks = [],
    W = 0.25,
    H = 0.125,
    box = (u0, u1, v0, v1, seed, thin = 0) => bricks.push({ kind: 'box', part: 'pier', theme: 'arch', seed, b: { x0: 0.5 + u0, x1: 0.5 + u1, y0: y0 + 0.02, y1: y1 - 0.02 - thin, z0: LG + 0.5 + v0, z1: LG + 0.5 + v1 } });
  // レンガ1つ。輪にかかるなら、小さく割って、輪に沿わせる
  function brick(u, v, w, h) {
    const d = Math.min(...[[u, v], [u + w, v], [u, v + h], [u + w, v + h]].map(p => Math.hypot(...p)));
    if (d >= ring[1] - 0.03) return box(u, u + w, v, v + h, 3 + Math.floor(r() * 4), r() * 0.02);
    if (w > 0.04) for (const [a, b] of [[0, 0], [w / 2, 0], [0, h / 2], [w / 2, h / 2]]) brick(u + a, v + b, w / 2, h / 2);
  }
  for (let row = -9; row < 11; row++)
    for (let c = -7; c < 7; c++) {
      const u = c * W + (row & 1 ? W / 2 : 0),
        v = row * H,
        out = (u + W / 2) * (near ? -1 : 1), // 壁の残った側へ、どれだけ離れているか
        mid = v + H / 2,
        end = 1.42 - Math.max(0, mid) * slope;
      if (out < (mid < -0.7 ? -0.2 : -0.1) || out > end + (r() - 0.5) * 0.22 || mid > top + (r() - 0.5) * 0.2) continue;
      brick(u, v, W, H);
    }
  const foot = near ? [-1.37, 0.1] : [-0.1, 1.37]; // 地面から立つ、壁の足
  box(...foot, -LG - 0.5, -9 * H, 9, 0.01);
  return { stones: new Float32Array(m.out), bricks };
}

// 円形の広場。レンガを同心円に敷く
export function plaza() {
  const m = mason(([u, v, h]) => [0.5 + u, 0.5 + v, h]),
    r = random(11),
    turn = (i, n, from = 0, gap = 0) => [from + (i / n) * FULL + gap, from + ((i + 1) / n) * FULL - gap];
  for (let i = 0; i < N; i++) m.wedge(turn(i, N, 0, 0.012), [R0, R1], [-0.2, 0.035], STONE(r));
  for (const [a, b, n] of [[0, 0.13, 6], [0.14, 0.29, 10], [0.3, 0.45, 15], [0.46, 0.61, 20], [0.62, 0.79, 26]]) {
    const from = r() * FULL;
    for (let i = 0; i < n; i++) m.wedge(turn(i, n, from, Math.min(0.03, 0.008 / b)), [a, b], [-0.1, 0.022], r() < 0.16 ? tone(V.side, 1.1) : tone('#ffffff', 0.9 + r() * 0.1));
  }
  m.wedge([0, FULL], [0, R0], [-0.16, 0.008], tone(V.side, 0.78)); // 目地
  // 下へすぼまる石積み
  for (const [q, lo, hi] of [[0.9, -0.36, -0.2], [0.76, -0.52, -0.36], [0.62, -0.7, -0.52]]) for (let i = 0; i < 24; i++) m.wedge(turn(i, 24), [0, q], [lo, hi], tone(V.side, 0.62 + r() * 0.14));
  return new Float32Array(m.out);
}
