// 箱庭:空間・道・階段の立体を作り、風景として描く
import { meshOf, bushMesh, isTop, droneMesh } from '../../bridge/mesh.js';
import { build } from '../../bridge/rule.js';
import { FX, V, LG, S2, RT, RH, X0, CUT, nameOf, HVEC, rgb, TONE, stairEdge, toneCss, PAT, G } from './config.js';
import { S, ent, bx, g, glc, grain, P2, toBox } from './state.js';

// ---- 立体 ----
export const tag = (items, seed = 0) => items.map(it => ({ ...it, theme: 'arch', seed }));

function part(items, extra = [], old = {}) {
  const o = { chips: V.chip };
  return {
    top: S.R.mesh(meshOf([...items.filter(isTop), ...extra], o), old.top),
    legs: S.R.mesh(
      meshOf(
        items.filter(it => !isTop(it)),
        o,
      ),
      old.legs,
    ),
    bush: S.R.mesh(bushMesh(items, V.bushAmount, V.bush.size, V.bush.color), old.bush),
  };
}

function makeEnt(key, kind, cell, inH, outH, items, extra) {
  const e = { key, kind, ref: cell.slice(), pos: cell.slice(), slide: null, inH, outH, m: part(items, extra) };
  // カメラ(浮かぶ球):空間の手前の角から、もう1つ手前の交点。低く浮き、プロペラは下。(仮。カメラごとの置き場所は、後でステージのデータに持たせる)
  const d = [2, 2, 0.2, 'down']; // 箱庭の枠の外(余白)へ出てもよい
  const info = droneMesh({
    color: V.cam.color,
    size: V.cam.size,
    base: [cell[0] + d[0], cell[1] + d[1]],
    z: LG + d[2],
    target: [cell[0] + 0.5, cell[1] + 0.5, LG + 0.2],
    prop: d[3],
  });
  e.cam = { info, body: S.R.mesh(info.data), prop: S.R.mesh(info.prop) };
  return e;
}

function stairMesh(up, seed) {
  const it = [],
    n = 24,
    B = (part, x0, x1, y0, y1, z0, z1) => it.push({ kind: 'box', part, b: { x0, x1, y0, y1, z0: LG + z0, z1: LG + z1 } });
  B('deck', 0.2, X0, -0.5, 0.5, -0.3, 0.002);
  for (const y0 of [-0.5, 0.5 - RT]) B('rail', 0.5 - S2, X0, y0, y0 + RT, 0, RH); // 踊り場(マスの角を包む)と、その手すり
  for (let i = 0; i < n; i++) {
    const x0 = X0 + i / 8,
      x1 = x0 + 1 / 8,
      top = ((up ? 1 : -1) * (i + 1)) / 8;
    B('deck', x0, x1, -0.5, 0.5, top - 0.3, top);
    if (up) B('rail', x0 - 0.004, x0 + 0.02, -0.5 + RT, 0.5 - RT, top - 1 / 8, top - 0.004);
    else B('rail', x1 - 0.02, x1 + 0.004, -0.5 + RT, 0.5 - RT, top - 1 / 8, top - 0.004);
    for (const y0 of [-0.5, 0.5 - RT]) B('rail', x0, x1, y0, y0 + RT, top - (up ? 1 / 8 : 0), top + RH);
  }
  if (up) return S.R.mesh(meshOf(tag(it, seed), { chips: V.chip })); // ゴールは門なし
  const a = X0 - 0.14;
  B('post', a, a + 0.14, -0.5, -0.5 + 0.1, 0, 1.05);
  B('post', a, a + 0.14, 0.5 - 0.1, 0.5, 0, 1.05);
  B('post', a - 0.01, a + 0.15, -0.52, 0.52, 1.05, 1.17);
  B('post', a, a + 0.14, -0.2, 0.2, 1.17, 1.24); // 門:階段の始まりに立つ
  return S.R.mesh(meshOf(tag(it, seed), { chips: V.chip }));
}

export const noCorner = (items, c, up) =>
  items.filter(
    it =>
      !(
        it.part === 'post' &&
        it.b &&
        (up
          ? it.b.x1 <= c[0] + RT + 1e-6 && it.b.y1 <= c[1] + RT + 1e-6
          : it.b.x0 >= c[0] + 1 - RT - 1e-6 && it.b.y0 >= c[1] + 1 - RT - 1e-6)
      ),
  ); // 階段の側の角に立つ柱は、踊り場の真ん中に残るので外す

function stairOf(c, up) {
  const q = up ? -1 : 1,
    d = [q * S2, q * S2];
  return { mesh: stairMesh(up, up ? 5 : 4), rot: d, at: [c[0] + 0.5, c[1] + 0.5], dir: d };
}

function sideRails(c, up, links) {
  const out = [],
    B = (x0, x1, y0, y1) =>
      out.push({
        kind: 'box',
        part: 'rail',
        theme: 'arch',
        seed: 0,
        b: { x0: c[0] + x0, x1: c[0] + x1, y0: c[1] + y0, y1: c[1] + y1, z0: LG, z1: LG + RH },
      });
  if (up) {
    if (!links.includes('nx')) B(0, RT, S2, 1);
    if (!links.includes('ny')) B(S2, 1, 0, RT);
  } else {
    if (!links.includes('px')) B(1 - RT, 1, 0, CUT);
    if (!links.includes('py')) B(0, CUT, 1 - RT, 1);
  }
  return out;
}

export function makeEnts() {
  const T = S.L.derived,
    cellsOf = c => [{ x: c[0], y: c[1] }],
    out = [];
  const sh = T.start.h || [0, -1],
    sl = nameOf(sh),
    sc = S.L.start.cell;
  out.push(
    makeEnt(
      'start',
      'start',
      sc,
      null,
      sh,
      tag(noCorner(build({ theme: 'arch', H: LG, cells: cellsOf(sc), links: [...new Set([sl, 'px', 'py'])] }, { period: 1 }), sc, false)),
      sideRails(sc, false, [sl]),
    ),
  );
  out[0].stair = stairOf(sc, false);
  for (const sp of S.L.spaces) {
    if (!sp.opt) continue;
    const t = T.types[sp.id],
      links = [nameOf([-t.inH[0], -t.inH[1]]), nameOf(t.outH)];
    out.push(
      makeEnt(
        sp.id,
        'space',
        sp.init,
        t.inH,
        t.outH,
        tag(build({ theme: 'arch', H: LG, cells: cellsOf(sp.init), links }, { period: 1 }), 1.7 + sp.id * 2.1),
        [],
        [sp.home],
      ),
    );
  }
  const gh = HVEC[S.L.goal.opt.din] || [0, -1],
    gl = nameOf([-gh[0], -gh[1]]),
    gc = S.L.goal.cell,
    gz = LG - 0.16; // ゴールは浮かぶ:足の代わりに、下へ不ぞろいに欠けた岩(仮)
  const rock = [
    [0.02, 0.98, 0.02, 0.98, 0, 0.2],
    [0.08, 0.56, 0.1, 0.62, 0.2, 0.72],
    [0.5, 0.94, 0.36, 0.92, 0.2, 0.48],
    [0.3, 0.72, 0.56, 0.95, 0.2, 0.6],
    [0.36, 0.6, 0.28, 0.56, 0.72, 1.12],
    [0.62, 0.86, 0.08, 0.4, 0.2, 0.4],
    [0.14, 0.34, 0.66, 0.9, 0.2, 0.36],
  ].map(([u0, u1, v0, v1, d0, d1]) => ({
    kind: 'box',
    part: 'pier',
    b: { x0: gc[0] + u0, x1: gc[0] + u1, y0: gc[1] + v0, y1: gc[1] + v1, z0: gz - d1, z1: gz - d0 },
  }));
  out.push(
    makeEnt(
      'goal',
      'goal',
      gc,
      gh,
      null,
      [
        ...tag(
          noCorner(build({ theme: 'arch', H: LG, cells: cellsOf(gc), links: [...new Set([gl, 'nx', 'ny'])] }, { period: 1 }), gc, true),
        ).filter(isTop),
        ...tag(rock, 3.3),
      ],
      sideRails(gc, true, [gl]),
    ),
  );
  out[out.length - 1].stair = stairOf(gc, true);
  return out;
}

export function buildRoads() {
  const runs = [];
  let cur = null;
  S.ext = {};
  for (const c of S.st.roads) {
    const p = cur && cur.cells[cur.cells.length - 1];
    if (!cur || cur.own !== c.own || cur.v[0] !== c.v[0] || cur.v[1] !== c.v[1] || Math.abs(p.x - c.x) + Math.abs(p.y - c.y) !== 1) {
      cur = { own: c.own, v: c.v, cells: [], fade: false };
      runs.push(cur);
    }
    cur.cells.push(c);
    if (c.fade) cur.fade = true;
  }
  S.roads = runs.map((r, i) => {
    const cells = r.cells.map(c => ({ x: c.x, y: c.y })),
      last = cells[cells.length - 1],
      mine = r.own === 'hero';
    let edge = null;
    if (r.fade && mine)
      edge = [r.v[0] > 0 ? last.x : r.v[0] < 0 ? last.x + 1 : 0, r.v[1] > 0 ? last.y : r.v[1] < 0 ? last.y + 1 : 0, r.v[0], r.v[1]];
    else if (r.fade) {
      for (let k = 1; k <= 3; k++) cells.push({ x: last.x + r.v[0] * k, y: last.y + r.v[1] * k });
      const e = cells[cells.length - 1];
      edge = [r.v[0] > 0 ? e.x : r.v[0] < 0 ? e.x + 1 : 0, r.v[1] > 0 ? e.y : r.v[1] < 0 ? e.y + 1 : 0, r.v[0], r.v[1]];
    } // 余白へ3マス続き、先が溶ける
    if (!mine) {
      const e = ent(r.own);
      if (e) (S.ext[r.own] = S.ext[r.own] || {})[e.outH && r.v[0] === e.outH[0] && r.v[1] === e.outH[1] ? 'fwd' : 'back'] = { cells, edge };
    }
    S.pool[i] = part(tag(build({ theme: 'arch', H: LG, cells, axis: r.v[0] ? 'x' : 'y' }, { period: V.period })), [], S.pool[i]);
    return { m: S.pool[i], edge, own: r.own, id: r.own + ':' + cells.map(c => c.x + ',' + c.y).join(';'), z: 0 };
  });
  if (S.phase !== 'clear' && S.phase !== 'done') {
    const g = ent('goal'),
      c = { x: g.pos[0] - g.inH[0], y: g.pos[1] - g.inH[1] },
      v = [-g.inH[0], -g.inH[1]]; // ゴールにも、スタートと同じく、1マスだけ薄くなる道(入口の側)。ほかの道がそこに来たら、出さない
    if (!S.st.roads.some(q => q.x === c.x && q.y === c.y)) {
      g.stubM =
        g.stubM || part(tag(build({ theme: 'arch', H: LG, cells: [c], axis: v[0] ? 'x' : 'y' }, { period: V.period })).filter(isTop), []);
      S.roads.push({
        m: g.stubM,
        edge: [v[0] > 0 ? c.x : v[0] < 0 ? c.x + 1 : 0, v[1] > 0 ? c.y : v[1] < 0 ? c.y + 1 : 0, v[0], v[1]],
        own: 'goal',
        id: 'goal:stub',
        z: 0,
      });
    }
  }
}

// 描き方の値(色の調子、影、汚れなど)
export function lookOf(now, dpr) {
  return {
    tone: TONE,
    strength: [V.strength, V.strength],
    texScale: [V.texScale, V.texScale],
    bump: V.bump,
    shadow: V.shadow.alpha,
    shadowCol: rgb(V.shadow.color),
    shadowWalk: V.shadow.walk,
    soft: V.shadow.soft,
    dither: false,
    grain: V.grain,
    grainSize: dpr,
    grainDark: V.grainDark,
    veg: { color: rgb(V.veg.color), amount: V.veg.amount, size: V.veg.size, alpha: V.veg.alpha },
    bush: { alpha: V.bush.alpha, time: (now / 1000) * V.bush.speed, amp: V.bush.amp },
    cell: { mode: V.cell.mode, strength: V.cell.strength, color: rgb(V.cell.color), len: V.cell.len },
    grid: {
      stage: [-S.N, S.N, -S.N, S.N],
      hex: S.N,
      fade: [1.3, 0.3],
      mode: V.grid.mode,
      len: V.grid.len,
      color: rgb(V.grid.color),
      w: V.grid.w,
    },
    bg: rgb(V.bg),
    leg: V.leg,
    lamp: now % 1700 < 1350 ? 1 : 0.3,
    stain: {
      color: rgb(V.stain.color),
      low: V.stain.low,
      lowH: V.stain.lowH,
      top: V.stain.top,
      topH: V.stain.topH,
      step: V.stain.step,
      topZ: LG - 0.16,
    },
  };
}

// いま描く立体の一覧:上の面、足、茂み、カメラ(ドローン)
export function sceneOf(now) {
  const Z = [0, 0, -LG],
    offs = S.ents.map(e => [e.pos[0] - e.ref[0], e.pos[1] - e.ref[1], -LG]);
  const roadParts = k =>
    S.roads.map(r => (r.z <= -3.99 ? { mesh: null } : { mesh: r.m[k], off: r.z ? [0, 0, -LG + r.z] : Z, texO: Z, edge: r.edge }));
  const entParts = k =>
    S.ents.map((e, i) => {
      const f = S.fx && e === S.fx.e; // 繋げる演出の途中の空間は、消えていたり、足だけ沈んでいたりする
      if (f && (S.fx.hide || (k !== 'top' && S.fx.legZ <= -3.99))) return { mesh: null };
      return { mesh: e.m[k], off: f && k !== 'top' ? [offs[i][0], offs[i][1], offs[i][2] + S.fx.legZ] : offs[i], texO: offs[i] };
    });
  const stairs = S.ents
    .filter(e => e.stair)
    .map(({ stair: t }) => ({ mesh: t.mesh, off: [t.at[0], t.at[1], -LG], rot: t.rot, edge: stairEdge(t) }));
  const cams = S.ents.flatMap((e, i) => {
    if (S.fx && FX.kind === 'a' && e === S.fx.e && S.fx.stage === G.fly) return []; // 案 a では、飛んでいる間は消える
    const up = e.flyT && now > e.flyT ? ((now - e.flyT) / 1000) ** 2 * 10 : 0; // クリアでは、上へ飛んでいく
    if (up > 16) return [];
    const bob = Math.sin(now / 650 + i * 2.1) * 0.035 + up,
      sp = (now / 1000) * (up ? 30 : 14) + i,
      o = offs[i],
      hub = e.cam.info.hub;
    return [
      { mesh: e.cam.body, off: [o[0], o[1], o[2] + bob] },
      { mesh: e.cam.prop, off: [hub[0] + o[0], hub[1] + o[1], hub[2] + o[2] + bob], rot: [Math.cos(sp), Math.sin(sp)] },
    ];
  });
  return {
    top: [...entParts('top'), ...roadParts('top'), ...stairs],
    legs: [...entParts('legs'), ...roadParts('legs')],
    bush: [...entParts('bush'), ...roadParts('bush')],
    cams,
  };
}

// 風景:変わったときだけ、下の層に描き直す
export function drawGarden(now, scr, look, scene) {
  const { dpr, W, H, vp, vpt } = scr,
    PT = PAT[S.pat];
  const baseKey = [W, H, dpr, S.pat, S.stN, S.phase === 'clear' || S.phase === 'done', ...S.ents.map(e => e.pos.join())].join('|');
  const moving = S.fx && S.fx.stage >= G.absorb && S.fx.stage < G.back ? now + '|' + S.fx.hide : '';
  const key = baseKey + '|' + moving + '|' + (S.light ? Math.floor(now / (S.rbCost > 50 ? 2000 : 250)) : now); // 茂みの刻み。風景の描き直しが重い端末では、2秒に1回へ落とす
  if (key === S.sceneKey) return;
  S.sceneKey = key;
  const r0 = performance.now();
  if (baseKey !== S.shKey) {
    S.R.shadow([...scene.top, ...scene.legs, ...scene.cams]);
    S.shKey = baseKey;
  }
  S.R.draw([...scene.top, ...scene.legs, ...scene.bush, { mesh: S.M.grid, off: [0, 0, 0], blend: true, alpha: V.grid.alpha }], {
    vp,
    viewport: vpt,
    look,
  });
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = toneCss(V.bg);
  g.fillRect(0, 0, W, H);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(glc, 0, 0);
  const hx = [
    [-S.N, -S.N],
    [0, -S.N],
    [S.N, 0],
    [S.N, S.N],
    [0, S.N],
    [-S.N, 0],
  ].map(([a, b]) => P2(a, b, 0));
  const hexPath = () => {
    hx.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.closePath();
  };
  toBox(g, dpr);
  g.beginPath();
  g.rect(-S.geo.tx, -S.geo.ty, W, H);
  hexPath();
  g.fillStyle = `rgba(255,255,255,${PT.veil})`;
  g.fill('evenodd'); // 箱庭(六角形)の外は、白っぽくする
  if (PT.line) {
    g.beginPath();
    hexPath();
    g.strokeStyle = '#2b2a27';
    g.lineWidth = 1.2;
    g.stroke();
  }
  grain(bx, g);
  if (baseKey === S.lastBase) S.rbCost = performance.now() - r0;
  S.lastBase = baseKey;
}
