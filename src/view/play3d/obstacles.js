// 道の先を隠す障害物:洗濯物、植物、給水タンク。橋から離れ、隣のマスに下から立つ(0068)
//   原点のマスを -x へ歩く道の、左どなり(+y)に立つ。道の縁は y=1。side が R なら y を裏返す
import { meshOf, STRIDE } from '../../bridge/mesh.js';
import { LG, OB, mixHex, rgb } from './config.js';
import { rng } from '../../bridge/detail.js';
const tri3 = (c, d = 0.2, e = 0.4) => [mixHex(c, '#ffffff', 0.22), mixHex(c, '#16202c', d * 0.4), mixHex(c, '#16202c', e)];
export function makeObstacle(R, cube, kind, side) {
  const items = [],
    raw = [];
  const box = (x0, x1, y0, y1, z0, z1, col, part = 'pier') => items.push(cube(part, x0, x1, y0, y1, z0, z1, col ? { col: tri3(col) } : { seed: 5 }));
  const put = (p, n, c, m) => raw.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], m[0], m[1], m[2]);
  const shade = (hex, n) => {
    const [a, b, c] = tri3(hex).map(rgb),
      k = n.map(v => v * v);
    if (n[2] < 0) ((k[0] += k[2]), (k[2] = 0));
    return a.map((v, i) => v * k[2] + b[i] * k[1] + c[i] * k[0]);
  };
  const quad = (a, b, c, d, n, hex, m = [0, 0, 0]) => {
    const col = shade(hex, n);
    for (const p of [a, b, c, a, c, d]) put(p, n, col, m);
  };
  const nm = v => {
    const l = Math.hypot(...v) || 1;
    return v.map(x => x / l);
  };
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // 楕円の筒・樽。rad(t) 高さごとの太さ
  const barrel = (cx, cy, rx, ry, z0, z1, hex, { bulge = 0, bands = [], band = '#4d545c', N = 28, lid = hex, stave = 0.1, M = 8, mat = [0, 0, 0] } = {}) => {
    const r = t => 1 + bulge * (1 - (2 * t - 1) ** 2),
      pt = (i, t) => {
        const a = (i / N) * 2 * Math.PI;
        return [cx + Math.cos(a) * rx * r(t), cy + Math.sin(a) * ry * r(t), z0 + (z1 - z0) * t];
      };
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * 2 * Math.PI,
        n = nm([Math.cos(a) / rx, Math.sin(a) / ry, 0]);
      for (let j = 0; j < M; j++)
        quad(
          pt(i, j / M),
          pt(i + 1, j / M),
          pt(i + 1, (j + 1) / M),
          pt(i, (j + 1) / M),
          n,
          bands.includes(j) ? band : i % 2 ? mixHex(hex, '#2a1c10', stave) : hex,
          bands.includes(j) ? [0, 0, 0] : mat,
        );
      quad([cx, cy, z1], pt(i, 1), pt(i + 1, 1), [cx, cy, z1], [0, 0, 1], lid);
      quad([cx, cy, z0], pt(i, 0), pt(i + 1, 0), [cx, cy, z0], [0, 0, -1], hex);
    }
  };
  const cone = (cx, cy, rx, ry, z0, z1, hex, N = 28) => {
    for (let i = 0; i < N; i++) {
      const p = k => {
          const a = (k / N) * 2 * Math.PI;
          return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z0];
        },
        a = ((i + 0.5) / N) * 2 * Math.PI;
      quad(p(i), p(i + 1), [cx, cy, z1], [cx, cy, z1], nm([Math.cos(a) * 0.5, Math.sin(a) * 0.7, 0.8]), i % 2 ? hex : mixHex(hex, '#10202a', 0.07));
      quad([cx, cy, z0], p(i), p(i + 1), [cx, cy, z0], [0, 0, -1], hex);
    }
  };
  const r = rng(kind.length * 77 + 5),
    O = OB;
  // 2点をつなぐ丸い棒
  const seg = (a, b, w0, w1, hex, N = 8, tex = 0) => {
    const d = nm(b.map((v, i) => v - a[i])),
      s = nm(cr(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])),
      u = cr(d, s),
      p = (o, w, i) => {
        const t = (i / N) * 2 * Math.PI;
        return o.map((v, k) => v + (s[k] * Math.cos(t) + u[k] * Math.sin(t)) * w);
      };
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * 2 * Math.PI;
      quad(
        p(a, w0, i),
        p(a, w0, i + 1),
        p(b, w1, i + 1),
        p(b, w1, i),
        nm(s.map((v, k) => v * Math.cos(t) + u[k] * Math.sin(t))),
        hex,
        tex ? [2, tex, 2] : [0, 0, 0],
      );
    }
  };
  const blob = (c, q, hex, n) => {
    const col = rgb(hex);
    const N = 12,
      M = 7,
      pt = (i, j) => {
        const a = (i / N) * 2 * Math.PI,
          b = (j / M) * Math.PI;
        return [c[0] + q[0] * 0.93 * Math.sin(b) * Math.cos(a), c[1] + q[1] * 0.93 * Math.sin(b) * Math.sin(a), c[2] + q[2] * 0.93 * Math.cos(b)];
      };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const m = pt(i + 0.5, j + 0.5).map((v, k) => (v - c[k]) / q[k] ** 2);
        quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), nm(m), mixHex(hex, '#0d2414', 0.12));
      }
    for (let i = 0; i < n; i++) {
      const z = 2 * r() - 1,
        a = r() * 6.283,
        s = Math.sqrt(1 - z * z),
        d = [s * Math.cos(a), s * Math.sin(a), z],
        nn = nm(d.map((v, k) => v / q[k])),
        o = c.map((v, k) => v + d[k] * q[k] * (0.96 + r() * r() * 0.3)),
        h = 0.034 + r() * 0.034,
        u = nm(cr(nn, [0.2, 0.1, 1])),
        w = cr(nn, u),
        l = (0.86 + 0.42 * Math.max(-0.4, nn[2] * 0.7 + nn[1] * 0.35)) * (0.85 + r() * 0.35),
        sd = r();
      const e = (i1, j1) => o.map((v, k) => v + (u[k] * i1 + w[k] * j1) * h);
      for (const p of [e(-1, -1), e(1, -1), e(1, 1), e(-1, -1), e(1, 1), e(-1, 1)])
        put(p, nn, [col[0] * l * (0.9 + sd * 0.25), col[1] * l, col[2] * l * (0.8 + sd * 0.4)], [0, sd, 4]);
    }
  };

  if (kind === 'cloth') {
    // 下から伸びる2本の竿と、そこに渡した綱。大きな布が階段を隠し、下の綱には小さな洗濯物
    const Y = 1.34,
      W = O.wood,
      x0 = -1.0,
      x1 = 0.0;
    seg([x0, Y, -LG], [x0, Y, 1.86], 0.042, 0.032, W);
    seg([x1, Y, -LG], [x1, Y, 1.36], 0.042, 0.032, W);
    for (let z = -1.75; z > -LG; z -= 1.9) {
      seg([x0, Y, z], [x1, Y, z], 0.022, 0.022, W, 6);
      seg([x0, Y, z], [x1, Y, z - 0.95], 0.016, 0.016, W, 5);
    }
    for (const [x, zs] of [
      [x0, [1.8, -0.55, -1.75]],
      [x1, [1.28, -0.62, -1.75]],
    ])
      for (const z of zs) seg([x, Y, z - 0.035], [x, Y, z + 0.035], 0.056, 0.056, O.iron);
    const sheet = (u0, u1, top, bot, cols, wave = 0.05, seed = 0) => {
        const n = Math.round((u1 - u0) * 40),
          m = 14,
          at = (i, j) => {
            const u = u0 + ((u1 - u0) * i) / n,
              v = j / m,
              t = top(u),
              z = t + (bot(u) - t) * v;
            return [x0 + (x1 - x0) * u, Y + wave * Math.sin(u * 17 + v * 1.7 + seed) * (0.3 + 0.7 * v) + 0.05 * Math.sin(v * 3.1 + seed), z];
          };
        for (let i = 0; i < n; i++)
          for (let j = 0; j < m; j++) {
            const a = at(i, j),
              b = at(i + 1, j),
              c = at(i + 1, j + 1),
              d = at(i, j + 1);
            let nn = nm(
              cr(
                b.map((v, k) => v - a[k]),
                d.map((v, k) => v - a[k]),
              ),
            );
            if (nn[1] < 0) nn = nn.map(v => -v);
            const k = 0.5 + 0.5 * Math.max(-1, Math.min(1, nn[0] * 1.5)),
              col = rgb(mixHex(cols(i / n, j / m), '#4a4a66', 0.03 + 0.32 * k));
            for (const p of [a, b, c, a, c, d]) put(p, nn, col, [0, 0, 0]);
          }
      },
      rope = (f, a = 0, b = 1) => {
        for (let i = 0; i < 20; i++) {
          const u = a + ((b - a) * i) / 20,
            w = a + ((b - a) * (i + 1)) / 20;
          seg([x0 + u, Y, f(u)], [x0 + w, Y, f(w)], 0.011, 0.011, '#5c5560', 4);
        }
      },
      peg = (u, f) => box(x0 + u - 0.012, x0 + u + 0.012, Y - 0.025, Y + 0.025, f(u) - 0.05, f(u) + 0.04, O.iron);
    const T = u => 1.78 - 0.5 * u - 0.09 * Math.sin(Math.PI * u),
      L = u => -0.55 - 0.07 * u - 0.07 * Math.sin(Math.PI * u);
    rope(T);
    rope(L);
    sheet(
      0.0,
      1.0,
      u => T(u) - 0.02,
      u => -0.36 + 0.03 * Math.sin(u * 8),
      u => (Math.floor(u * 6) % 2 ? O.cloth[0] : O.cloth[1]),
      0.05,
    );
    for (const u of [0.04, 0.25, 0.5, 0.75, 0.96]) peg(u, T);
    sheet(
      0.1,
      0.34,
      u => L(u) - 0.01,
      () => -1.02,
      () => O.cloth[2],
      0.025,
      2,
    );
    sheet(
      0.42,
      0.56,
      u => L(u) - 0.01,
      () => -0.88,
      () => O.cloth[1],
      0.02,
      1,
    );
    sheet(
      0.64,
      0.92,
      u => L(u) - 0.01,
      () => -1.16,
      (u, v) => (v > 0.78 && v < 0.9 ? O.cloth[1] : O.cloth[0]),
      0.025,
      4,
    );
    for (const u of [0.13, 0.31, 0.49, 0.67, 0.89]) peg(u, L);
  }
  if (kind === 'tree') {
    // 下から伸びる細い幹。橋の高さで葉が茂る
    const B = O.bark,
      at = z => [-0.5 + 0.1 * Math.sin(z * 0.9 + 0.4), 1.52 + 0.06 * Math.sin(z * 1.3), z],
      w = z => 0.075 + Math.max(0, -z) * 0.011;
    for (let z = -LG; z < 0.6; z += 0.35) seg(at(z), at(z + 0.36), w(z), w(z + 0.36), B);
    for (const [z, dx, dy, dz] of [
      [-1.0, 0.36, 0.05, 0.42],
      [-1.75, -0.36, 0.08, 0.45],
      [0.1, -0.28, -0.1, 0.7],
      [0.1, 0.24, -0.08, 0.5],
    ]) {
      const p = at(z);
      seg(p, [p[0] + dx, p[1] + dy, z + dz], 0.045, 0.022, B, 6);
    }
    const [G, G2, G3] = O.leaf,
      c = at(-1),
      e = at(-1.75);
    blob([-0.64, 1.45, 1.17], [0.42, 0.33, 0.47], G2, 1100);
    blob([-0.27, 1.45, 0.76], [0.31, 0.29, 0.38], G, 700);
    blob([-0.52, 1.47, 0.2], [0.47, 0.31, 0.5], G3, 950);
    blob([c[0] + 0.36, c[1] + 0.05, -0.56], [0.16, 0.15, 0.13], G, 200);
    blob([e[0] - 0.36, e[1] + 0.08, -1.26], [0.18, 0.16, 0.14], G2, 220);
  }
  if (kind === 'tank') {
    // 4本の細い脚の上に、木の桶。1マスより少し小さい
    const cx = -0.5,
      cy = 1.52,
      R1 = 0.435,
      I = O.iron,
      q = 0.29,
      z0 = -0.34;
    barrel(cx, cy, R1, 0.41, z0, 1.5, O.wood, { bands: [1, 6, 11, 16], M: 18, band: I, stave: 0.18, N: 26 });
    cone(cx, cy, 0.49, 0.46, 1.5, 1.78, O.roof, 26);
    barrel(cx, cy, 0.045, 0.045, 1.75, 1.85, O.roof, { N: 8, M: 1 });
    box(cx - 0.4, cx + 0.4, cy - 0.4, cy + 0.4, z0 - 0.08, z0, I);
    const leg = (sx, sy) => z => [cx + sx * (q + (z0 - z) * 0.02), cy + sy * (q + (z0 - z) * 0.02), z];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) seg(leg(sx, sy)(z0 - 0.08), leg(sx, sy)(-LG), 0.034, 0.034, I, 6);
    for (let z = z0 - 0.08; z > -LG + 1; z -= 0.85)
      for (const [a, b] of [
        [
          [-1, 1],
          [1, 1],
        ],
        [
          [1, -1],
          [1, 1],
        ],
        [
          [-1, -1],
          [1, -1],
        ],
        [
          [-1, -1],
          [-1, 1],
        ],
      ]) {
        seg(leg(...a)(z - 0.85), leg(...b)(z - 0.85), 0.02, 0.02, I, 5);
        seg(leg(...a)(z), leg(...b)(z - 0.85), 0.012, 0.012, I, 4);
        seg(leg(...b)(z), leg(...a)(z - 0.85), 0.012, 0.012, I, 4);
      }
    seg([cx + 0.05, cy, z0], [cx + 0.05, cy, -LG], 0.035, 0.035, O.roof, 7); // 水の管
    for (const s of [-0.07, 0.07]) seg([cx + 0.12 + s, cy + 0.44, -0.4], [cx + 0.12 + s, cy + 0.44, 1.5], 0.011, 0.011, I, 4);
    for (let z = -0.3; z < 1.5; z += 0.13) seg([cx + 0.05, cy + 0.44, z], [cx + 0.19, cy + 0.44, z], 0.009, 0.009, I, 4); // はしご
  }
  const flip = a => {
      if (side === 'R')
        for (let i = 0; i < a.length; i += STRIDE) {
          a[i + 1] = 1 - a[i + 1];
          a[i + 4] = -a[i + 4];
        }
      return a;
    },
    down = a => {
      for (let i = 0; i < a.length; i += STRIDE) a[i + 2] -= LG;
      return a;
    },
    shift = a => {
      for (let i = 0; i < a.length; i += STRIDE) a[i] += 1;
      return a;
    }; // 作りは x -1〜0。原点のマスへ移す
  return [R.mesh(new Float32Array(shift(flip(down(Array.from(meshOf(items, { chips: 0 }))))))), R.mesh(new Float32Array(shift(flip(raw))))]
    .filter(m => m.n)
    .map(mesh => ({ mesh }));
}
