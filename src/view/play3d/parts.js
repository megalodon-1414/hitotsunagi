// 立体の部品:道、崩れた端とかけら、階段、塔、窓と門、スタートとゴール、人物、ドローン
//   どれも、原点のマスに、歩く面を高さ 0 にして作り、向きと場所は描くときに付ける(pose)
import { meshOf, bushMesh, droneMesh, isTop, STRIDE } from '../../bridge/mesh.js';
import { SUN } from '../../bridge/paint.js';
import { build, THEMES } from '../../bridge/rule.js';
import { heroParts, heroPose, heroBake, heroWalkFrames, walkFrame, walkPhase, climbPhase } from '../../character/hero.js';
import { clamp } from './state.js';
import { V, LG, HH, DRONE, OTHER, FRAME, S2, RT, RH, X0, CUT, TONE, PIER, rgb, mixHex } from './config.js';
import { lookEdge, toWorld, turnOf } from './space.js';
import { R1, plaza, ruinWall } from './circle.js';

const TOWER = 1.6, // 塔の高さ(床から)。低いと階段がはみ出す
  WCOL = ['#c9cfe6', '#aeb6d3', '#8d95b5'], // 塔の色
  LEG = [1.2, 2.6, 0.95], // 足が地の色へ溶け始める深さ、長さ、強さ
  RUN = 1 / 8, // 階段1段の幅
  NONE = [0, 0, 0];

// 描き方の値(色の調子、影、汚れなど)。video は白黒の映像
export const lookOf = (video, hex = 6, time = 0) => ({
  tone: video ? [0, TONE[1], TONE[2]] : TONE,
  strength: [V.strength, V.strength],
  texScale: [V.texScale, V.texScale],
  bump: V.bump,
  shadow: video ? 0 : V.shadow.alpha, // 影の地図は箱庭の物なので、映像では使わない
  shadowCol: rgb(V.shadow.color),
  shadowWalk: video ? 0 : V.shadow.walk,
  soft: V.shadow.soft,
  grain: V.grain,
  grainSize: 2,
  grainDark: V.grainDark,
  veg: { color: rgb(V.veg.color), amount: V.veg.amount, size: V.veg.size, alpha: V.veg.alpha },
  bush: { alpha: V.bush.alpha, time: time * V.bush.speed, amp: V.bush.amp },
  cell: { mode: V.cell.mode, strength: V.cell.strength, color: rgb(V.cell.color), len: V.cell.len },
  grid: { stage: [-6, 6, -6, 6], hex, fade: [1.3, 0.3], mode: 1, len: V.grid.len, color: rgb(V.grid.color), w: V.grid.w },
  bg: video ? [1, 1, 1] : rgb(V.bg),
  leg: LEG,
  lamp: 1,
  stain: { color: rgb(V.stain.color), low: V.stain.low, lowH: V.stain.lowH, top: V.stain.top, topH: V.stain.topH, step: V.stain.step, topZ: -0.16 },
});

export function createParts(R) {
  // 色と光
  const dark = mixHex(V.side, V.shade, V.shadeAmount),
    an = ((-45 + V.shadow.angle) * Math.PI) / 180;
  Object.assign(THEMES.arch.col, { walk: V.walk, cap: V.side, side: V.side, sideD: dark, rail: V.side, railD: dark });
  THEMES.arch.ins = V.legIn;
  THEMES.arch.rh = V.rail.h;
  THEMES.arch.rt = V.rail.t;
  SUN[0] = V.shadow.len * Math.cos(an);
  SUN[1] = V.shadow.len * Math.sin(an);
  R.setSun();
  R.setLight([0, 0, -2], 12);

  // 部品の一覧から立体を作り、取っておく。at は、作ったマス(アーチの継ぎ目の番号に使う)。立体は原点へ戻す
  const cache = new Map();
  function solid(key, make, at = [0, 0]) {
    if (!cache.has(key)) {
      const items = make(),
        o = { chips: V.chip },
        down = a => {
          for (let i = 0; i < a.length; i += STRIDE) {
            a[i] -= at[0];
            a[i + 1] -= at[1];
            a[i + 2] -= LG;
          }
          return a;
        };
      cache.set(
        key,
        [meshOf(items.filter(isTop), o), meshOf(items.filter(i => !isTop(i)), o), bushMesh(items, V.bushAmount, V.bush.size, V.bush.color)].map(a => R.mesh(down(new Float32Array(a)))),
      );
    }
    return cache.get(key).map(mesh => ({ mesh }));
  }
  const cube = (part, x0, x1, y0, y1, z0, z1, more) => ({ kind: 'box', part, theme: 'arch', seed: 4, b: { x0, x1, y0, y1, z0: LG + z0, z1: LG + z1 }, ...more }),
    roadItems = (cells, more, period = 2) => build({ theme: 'arch', H: LG, cells: cells.map(([x, y]) => ({ x, y })), ...more }, { period }).map(it => ({ ...it, theme: 'arch', seed: 0 }));
  // 上り階段1マス(8段、高さ1)。-x へ上る。下の端が高さ 0
  const stairItems = () =>
    Array.from({ length: 8 }, (_, i) => {
      const x1 = 1 - i / 8,
        x0 = x1 - RUN,
        t = (i + 1) / 8;
      return [cube('deck', x0, x1, 0, 1, t - 0.35, t), cube('rail', x0, x1, 0, RT, t, t + RH), cube('rail', x0, x1, 1 - RT, 1, t, t + RH)];
    }).flat();
  // 浮いている道の、下に付く不ぞろいな岩。[x0, x1, y0, y1, 深さの始まり, 終わり]
  const rock = (list, [i, j] = [0, 0]) => list.map(([x0, x1, y0, y1, a, b]) => cube('pier', i + x0, i + x1, j + y0, j + y1, -0.16 - b, -0.16 - a, { seed: 3 }));

  // スタートとゴールのマス(0059)。階段は、マスの角を包む踊り場から、画面の真下・真上へ延びる。スタートだけ、階段の始まりに門が立つ
  function endItems(up, dir) {
    const link = up ? (dir === 'x' ? 'px' : 'py') : dir === 'x' ? 'nx' : 'ny',
      corner = up ? ['nx', 'ny'] : ['px', 'py'],
      base = roadItems([[0, 0]], { links: [...new Set([link, ...corner])] }, 1).filter(it => {
        const b = it.b;
        if (up && !isTop(it)) return false;
        return !(it.part === 'post' && b && (up ? b.x1 <= RT + 1e-6 && b.y1 <= RT + 1e-6 : b.x0 >= 1 - RT - 1e-6 && b.y0 >= 1 - RT - 1e-6)); // 踊り場の真ん中に残る柱は外す
      });
    const side = (x0, x1, y0, y1) => cube('rail', x0, x1, y0, y1, 0, RH);
    if (up) base.push(side(0, RT, S2, 1), side(S2, 1, 0, RT));
    else base.push(side(1 - RT, 1, 0, CUT), side(0, CUT, 1 - RT, 1));
    if (up) base.push(...rock([[0.02, 0.98, 0.02, 0.98, 0, 0.2], [0.08, 0.56, 0.1, 0.62, 0.2, 0.72], [0.5, 0.94, 0.36, 0.92, 0.2, 0.48], [0.3, 0.72, 0.56, 0.95, 0.2, 0.6], [0.36, 0.6, 0.28, 0.56, 0.72, 1.12], [0.62, 0.86, 0.08, 0.4, 0.2, 0.4], [0.14, 0.34, 0.66, 0.9, 0.2, 0.36]]));
    return base;
  }
  // その階段。マスの真ん中を原点に、+x へ延びる
  function endStair(up) {
    const it = [cube('deck', 0.2, X0, -0.5, 0.5, -0.3, 0.002)],
      add = (part, x0, x1, y0, y1, z0, z1) => it.push(cube(part, x0, x1, y0, y1, z0, z1));
    for (const y0 of [-0.5, 0.5 - RT]) add('rail', 0.5 - S2, X0, y0, y0 + RT, 0, RH);
    for (let i = 0; i < 24; i++) {
      const x0 = X0 + i / 8,
        x1 = x0 + RUN,
        top = ((up ? 1 : -1) * (i + 1)) / 8,
        face = up ? x0 : x1 - 0.016;
      add('deck', x0, x1, -0.5, 0.5, top - 0.3, top);
      add('rail', face - 0.004, face + 0.02, -0.5 + RT, 0.5 - RT, top - RUN, top - 0.004); // 段の立ち上がり
      for (const y0 of [-0.5, 0.5 - RT]) add('rail', x0, x1, y0, y0 + RT, top - (up ? RUN : 0), top + RH);
    }
    if (up) return it;
    const a = X0 - 0.14;
    add('post', a, a + 0.14, -0.5, -0.4, 0, 1.05);
    add('post', a, a + 0.14, 0.4, 0.5, 0, 1.05);
    add('post', a - 0.01, a + 0.15, -0.52, 0.52, 1.05, 1.17);
    add('post', a, a + 0.14, -0.2, 0.2, 1.17, 1.24);
    return it;
  }

  // 窓と門。原点のマスの辺 edge に立つ。窓だけ、腰壁がある(通れない)
  function frameItems(type, edge) {
    const c = FRAME[type],
      col = [c, mixHex(c, '#101418', 0.17), mixHex(c, '#101418', 0.32)],
      at = edge === 'py' ? 1 : 0,
      b = (u0, u1, d, z0, z1) => (edge === 'nx' ? cube('door', -d, d, u0, u1, z0, z1, { col }) : cube('door', u0, u1, at - d, at + d, z0, z1, { col })),
      it = [b(0.08, 0.17, 0.05, 0, 1), b(0.83, 0.92, 0.05, 0, 1), b(0.08, 0.92, 0.05, 1, 1.09)]; // 柱2本と、上の梁
    it.push(b(0.06, 0.19, 0.06, 1.09, 1.17), b(0.81, 0.94, 0.06, 1.09, 1.17), b(0.36, 0.64, 0.04, 1.09, 1.18)); // 上の飾り
    if (type === 'window') it.push(b(0.17, 0.83, 0.04, 0, 0.27), b(0.13, 0.87, 0.07, 0.27, 0.32)); // 腰壁
    return it;
  }

  // 崩れた道の端。-x の側へ伸びて途切れる(up なら、+x の側へ)。奥(y=0)ほど長く残る
  function brokenItems(up) {
    const long = up ? [0.2, 0.42, 0.1, 0.36, 0.06, 0.44, 0.16, 0.3] : [0.5, 0.64, 0.32, 0.56, 0.14, 0.38, 0.02, 0.2],
      it = [],
      put = (part, l0, l1, y0, y1, z0, z1) => l1 > l0 && it.push(up ? cube(part, l0, l1, y0, y1, z0, z1) : cube(part, 1 - l1, 1 - l0, y0, y1, z0, z1));
    long.forEach((l, i) => {
      const y0 = i / 8,
        y1 = y0 + 1 / 8;
      put('deck', 0, l, y0, y1, -0.16, 0);
      put('pier', 0, l * [0.75, 0.55, 0.8, 0.5][i % 4], y0, y1, -0.34, -0.16);
      put('pier', 0, l * [0.35, 0.5, 0.2, 0.4][i % 4], y0, y1, -0.56, -0.34);
    });
    put('rail', 0, long[0] - 0.02, 0, RT, 0, RH);
    put('rail', 0, long[7] - 0.05, 1 - RT, 1, 0, RH);
    const bits = up // 宙に残ったかけら [離れ, y, 高さ, 大きさ]
      ? [[0.52, 0.55, -0.5, 0.15], [0.7, 0.3, -0.8, 0.12], [0.42, 0.8, -0.95, 0.1], [0.62, 0.62, -1.3, 0.08]]
      : [[0.78, 0.2, -0.12, 0.16], [0.62, 0.62, -0.2, 0.14], [1.02, 0.5, -0.4, 0.12], [0.86, 0.86, -0.62, 0.1], [1.2, 0.3, -0.75, 0.08]];
    for (const [l, y, z, n] of bits) put('pier', l, l + n, y, y + n, z, z + n);
    return it;
  }
  // 支柱(0065)。待っている間は、背が低く、白っぽい石。透けさせない(薄い道は「この先も続く」の印)。橋を支えると、橋と同じ色になる
  const FOOT = [0.14, 0.86, 0.14, 0.86],
    shades = Array.from({ length: 5 }, (_, i) => {
      const name = 'pier' + i;
      THEMES[name] = { ...THEMES.arch, col: Object.fromEntries(Object.entries(THEMES.arch.col).map(([k, c]) => [k, mixHex(c, PIER.pale, PIER.amount * (1 - i / 4))])) };
      return name;
    }),
    // 上が崩れている。かけらは、道の崩れた端と同じように、上に浮く
    pierItems = () => {
      const base = -PIER.low,
        look = { theme: shades[0] },
        top = [[0.14, 0.4, 0.14, 0.5, 0.34], [0.4, 0.66, 0.14, 0.42, 0.2], [0.66, 0.86, 0.14, 0.36, 0.1], [0.14, 0.36, 0.5, 0.86, 0.16], [0.5, 0.86, 0.6, 0.86, 0.12]], // [x0, x1, y0, y1, 高さ]
        bits = [[0.5, 0.5, 0.5, 0.13], [0.74, 0.3, 0.36, 0.1], [0.3, 0.72, 0.42, 0.1], [0.95, 0.8, 0.12, 0.09]]; // [x, y, 高さ, 大きさ]
      return [cube('pier', ...FOOT, -LG, base, look), ...top.map(([x0, x1, y0, y1, h]) => cube('pier', x0, x1, y0, y1, base, base + h, look)), ...bits.map(([x, y, z, n]) => cube('pier', x, x + n, y, y + n, base + z, base + z + n, look))];
    },
    // 支柱から橋の下へ伸びる、曲がった支え。これまでの橋の足と同じ、4分の1の丸み。u は、支柱のマスの真ん中からの離れ
    under = u => {
      const t = clamp((u - 0.36) / 0.9);
      return -0.46 - PIER.arm * (1 - Math.sqrt(1 - (1 - t) ** 2));
    },
    arch = (x, z, theme) => {
      const zb = LG + z - 0.16,
        prof = Array.from({ length: 33 }, (_, i) => [x + i / 32, LG + z + under(Math.abs(x + i / 32 - 0.5))]);
      return { kind: 'arch', part: 'arch', theme, seed: 4, axis: 'x', x, y: 0, ins: 0.2, zb, prof, b: { x0: x, x1: x + 1, y0: 0.2, y1: 0.8, z0: Math.min(...prof.map(p => p[1])), z1: zb } };
    };
  // 崩れて落ちるかけら。マスの真ん中に置く
  const CHUNKS = [['deck', 0.3, 0.2, 0.12], ['deck', 0.18, 0.18, 0.12], ['pier', 0.2, 0.2, 0.2], ['pier', 0.12, 0.12, 0.12], ['pier', 0.28, 0.2, 0.24], ['rail', 0.4, RT, RH]],
    chunkItems = ([part, x, y, z]) => [cube(part, 0.5 - x / 2, 0.5 + x / 2, 0.5 - y / 2, 0.5 + y / 2, -z, 0)];

  const spanItems = i => [...roadItems([[i, 0]], { axis: 'x' }).filter(isTop), cube('pier', i, i + 1, 0.06, 0.94, -0.34, -0.16), cube('pier', i, i + 1, 0.2, 0.8, -0.46, -0.34)];
  const towerBox = (side, z0, more) => cube('pier', 0.04, 0.96, side === 'L' ? 1.04 : -0.96, side === 'L' ? 1.96 : -0.04, z0, TOWER, more);
  const once = (key, make) => cache.get(key) || cache.set(key, make()).get(key),
    noRail = it => !['rail', 'post'].includes(it.part);
  const P = {
    // 丸くくり抜かれた壁の、残り。near は道の手前側、でなければ奥側
    ruin: near => {
      const { stones, bricks } = once('ruinItems' + near, () => ruinWall(near));
      return [{ mesh: once('ruinStones' + near, () => R.mesh(stones)) }, ...solid('ruin' + near, () => bricks)];
    },
    // 円形の広場。legs が無ければ、足が無い(伸びた橋)
    plaza: (legs = true) => [{ mesh: once('plaza', () => R.mesh(plaza())) }, ...(legs ? solid('plazaLeg', () => roadItems([[0, 0]], { axis: 'x' }).filter(noRail)) : [])],
    // 広場の隣の道1マス。丸にかかる手すりを切る。side は、広場のある側(1 なら +x)
    beside: (n, side, legs = true) =>
      solid('beside' + (n & 1) + side + legs, () => {
        const i = n & 1,
          cut = R1 - 0.6; // 手すりが、丸の縁に触れる所
        return (legs ? roadItems([[i, 0]], { axis: 'x' }) : spanItems(i)).flatMap(it => {
          if (noRail(it) || !it.b) return [it];
          const b = { ...it.b, ...(side > 0 ? { x1: Math.min(it.b.x1, i + 1 - cut) } : { x0: Math.max(it.b.x0, i + cut) }) };
          return b.x1 - b.x0 > 0.01 ? [{ ...it, b }] : [];
        });
      }, [n & 1, 0]),
    broken: up => solid('broken' + up, () => brokenItems(up)),
    // 使う前の支柱。上が崩れている
    pier: () => solid('pier', pierItems),
    // 橋を支える柱。z は、上の道の高さ
    column: z => solid('column' + z, () => [cube('pier', ...FOOT, -LG, z - 0.16)]),
    // 橋を支えた支柱。tone は 0(待っていた時の薄い色)から 4(橋と同じ色)
    prop: (z, tone) => solid('prop' + z + tone, () => [cube('pier', ...FOOT, -LG, z - 0.16, { theme: shades[tone] }), arch(0, z, shades[tone])]),
    // 支柱の隣のマスの、曲がった支え。支柱のマスを原点に、side が 1 なら来た側、-1 なら次の橋の側
    arm: side => solid('arm' + side, () => [arch(side, 0, 'arch')]),
    chunk: i => solid('chunk' + (i % CHUNKS.length), () => chunkItems(CHUNKS[i % CHUNKS.length])),
    // 道1マス(-x へ歩く向き)。n は、アーチの継ぎ目を続けるための番号
    road: n => solid('road' + (n & 1), () => roadItems([[n & 1, 0]], { axis: 'x' }), [n & 1, 0]),
    stair: () => solid('stair', stairItems),
    // 伸びた橋の1マス。足は無く、桁だけ。支えるのは、受け皿か支柱(0065)
    span(n) {
      const i = n & 1;
      return solid('span' + i, () => spanItems(i), [i, 0]);
    },
    tower: side => solid('tower' + side, () => [towerBox(side, -LG, { seed: 9, col: WCOL })]),
    // 盤面の道の1マス。links は繋がる辺。float は、足が無く、浮いている(下を道が通れる)
    cell(links, [x, y], float, bare) {
      const i = x & 1,
        j = y & 1,
        road = () => roadItems([[i, j]], { links });
      if (!float) return solid('cell' + links + i + j, road, [i, j]);
      if (bare) return solid('bare' + links + i + j, () => road().filter(isTop), [i, j]);
      return solid('float' + links + i + j, () => [...road().filter(isTop), ...rock([[0.04, 0.96, 0.04, 0.96, 0, 0.2], [0.1, 0.6, 0.12, 0.66, 0.2, 0.62], [0.46, 0.92, 0.4, 0.9, 0.2, 0.44]], [i, j])], [i, j]);
    },
    // 隣のマスに立つ窓の足(道とは離れて、下から生える)
    foot: edge => solid('foot' + edge, () => [cube('pier', ...(edge === 'nx' ? [-0.17, 0.17, 0, 1] : [0, 1, -0.17, 0.17]), -LG, 0, { seed: 9, col: WCOL })]),
    frame: (type, edge) => solid('frame' + type + edge, () => frameItems(type, edge)),
    // スタートかゴールのマス。dir は、道の向き。edge は、階段の先が溶ける向き
    end: (up, dir, [x, y], z, edge) => {
      const k = up ? -S2 : S2;
      return [
        ...solid('end' + up + dir, () => endItems(up, dir)).map(it => ({ ...it, off: [x, y, z], texO: NONE })),
        ...solid('endstair' + up, () => endStair(up)).map(it => ({ ...it, rot: [k, k], off: [x + 0.5, y + 0.5, z], texO: NONE, edge })),
      ];
    },
    // ドローン(原点に浮き、-x を見る)。t はレンズの上下の傾き。羽根は別の立体で、少しずつ回した6枚
    drone(color, t) {
      const key = 'drone' + color + t.toFixed(2);
      if (!cache.has(key)) {
        const [, mid, , band] = DRONE[color],
          d = droneMesh({ color: mid, line: band, eye: '#dbe6e6', size: 1.25, base: [0, 0], z: 0, target: [-1, 0, t], prop: 'up' });
        cache.set(key, { body: R.mesh(d.data), props: d.props.map(p => R.mesh(p)) });
      }
      return cache.get(key);
    },
  };

  // 部品を、置き方 q の空間の中のマス l=[x, y, z] へ移す
  function pose(items, l, q, more) {
    const rot = turnOf(q.ang),
      off = toWorld([l[0], l[1], l[2] || 0], q);
    return items.map(it => ({ ...it, rot, off, texO: NONE, tip: q.tip, ...more }));
  }

  // ---- 人物 ----
  const colors = { hero: {}, other: OTHER },
    frames = Object.fromEntries(Object.entries(colors).map(([k, o]) => [k, heroWalkFrames(o, HH, 16).map(a => R.mesh(a))])),
    body = Object.fromEntries(Object.entries(colors).map(([k, o]) => [k, heroParts(o)])),
    stand = Object.fromEntries(Object.entries(body).map(([k, b]) => [k, R.mesh(heroBake(b, heroPose({ amp: 0, t: 1 }), HH))])),
    climber = {}; // 階段の上と、横を向いているときの姿勢は、毎コマ作る。slot ごとに1つ
  // p 場所、dir 向き、dist 歩いた距離(null は立ち止まり)、stair 階段の上なら { u, len }、look 顔を横へ向ける角度、tip 立っている面の起こし方。slot は、毎コマ姿勢を作る人物どうしを分ける名前
  function person(who, { p, dir, stair, look = 0, tip }, dist, edge, slot = who) {
    const put = (mesh, z = 0) => ({ mesh, off: [p[0], p[1], p[2] + z], rot: dir, texO: NONE, edge, tip });
    if (Math.abs(look) > 0.02 && !stair) {
      const ps = heroPose(dist == null ? { amp: 0, t: 1, look } : { phase: walkPhase(dist, HH), t: 1, look });
      climber[slot] = R.mesh(heroBake(body[who], ps, HH), climber[slot]);
      return put(climber[slot]);
    }
    if (dist == null) return put(stand[who]);
    if (!stair) return put(frames[who][walkFrame(dist, HH, 16)]);
    const { u, len } = stair,
      near = Math.max(0, Math.min(1, u / 0.2, (len - u) / 0.2)), // 階段の始まりと終わりで、歩きから滑らかに移る
      z = (RUN / 2) * near,
      step = x => Math.max(0, Math.min(len, (Math.floor(x / RUN + 1e-6) + 1) * RUN)) * (x < 0 ? 0 : 1),
      ps = heroPose({ phase: near > 0.5 ? climbPhase(u, RUN) : walkPhase(dist, HH), amp: 1, t: 1, climb: near, run: RUN / HH, ground: dx => (step(u + dx * HH) - u - z) / HH });
    climber[slot] = R.mesh(heroBake(body[who], ps, HH), climber[slot]);
    return put(climber[slot], z);
  }
  return Object.assign(P, { pose, person });
}

// 伸びて生える橋の部品。待っている空間と違って、足が無い
export const bridgeOf = P => ({ ...P, road: P.span, plaza: () => P.plaza(false), beside: (n, side) => P.beside(n, side, false), cell: (links, at) => P.cell(links, at, true) });
// 撮る場所の型ごとの、立体の並び。[部品, 空間の中のマス, 目印]
//   目印 up は、続きが階段のときだけ、bend は、曲がる道のときだけ残る物
const flat = P => [[P.road(0), [0, 0]], [P.road(1), [-1, 0]]];
export const SHAPES = {
  plain: P => flat(P),
  tower: (P, s) => [[P.road(0), [0, 0]], [P.stair(), [-1, 0], 'up'], [P.tower(s.side), [-1, 0]]],
  bend: (P, s) => [[P.road(0), [0, 0]], [P.cell(['px', s.side === 'L' ? 'ny' : 'py'], [0, 0]), [-1, 0], 'bend'], [P.tower(s.side), [-1, 0]]],
  gate: P => [...flat(P), [P.frame('gate', 'nx'), [0, 0]]],
  plaza: P => [[P.plaza(), [0, 0]], [P.beside(1, 1), [-1, 0]]],
  look: (P, s) => [...flat(P), [P.frame('window', lookEdge(s)), [0, 0]]],
};
