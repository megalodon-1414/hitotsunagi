// 決まりの計算(画面なし)。スケッチの「平らな箱庭」の上で、型を読み取り、繋いだ結果を計算する。
// 決定:0039(スタートから順に)、0045(向きが合えば繋がる。壁の映るカットは道の先、映らないカットは隣)。
// 座標:マス (a,b) は、半分刻みの点 (i,j) では 2a〜2a+2, 2b〜2b+2 の四角。点・矢印・カメラは半分刻み(2倍した整数)。
// 普通の <script> でも import でも読める形にしてある(globalThis.HitoRules)。
(() => {
  const key = (a, b) => a + ',' + b;
  const gcd = (x, y) => { x = Math.abs(x); y = Math.abs(y); while (y) [x, y] = [y, x % y]; return x || 1; };
  const dirOf = (p, q) => { const di = q[0] - p[0], dj = q[1] - p[1], g = gcd(di, dj); return [di / g, dj / g]; };
  const same = (h, k) => h && k && h[0] === k[0] && h[1] === k[1];
  const eq = (p, q) => p[0] === q[0] && p[1] === q[1];
  const isVert = h => (h[0] === -1 && h[1] === -1) || (h[0] === 1 && h[1] === 1);
  const H_NAME = { '1,0': '右下へ', '-1,0': '左上へ', '0,1': '左下へ', '0,-1': '右上へ', '-1,-1': '上へ', '1,1': '下へ',
    '-2,-1': '階段で左上へ上る', '-1,-2': '階段で右上へ上る', '2,1': '階段で右下へ下りる', '1,2': '階段で左下へ下りる' };
  const isAxis = h => (h[0] === 0) !== (h[1] === 0);
  const headingName = h => h ? (H_NAME[key(...h)] || '斜め') : '?';

  const inBox = (n, a, b) => a >= -(n - 1) && a <= n - 1 && b >= -(n - 1) && b <= n - 1 && a - b <= n - 1 && a - b >= -(n - 1);
  const ends = st => { const n = st.size, lo = [n - 1, n - 1], hi = [-(n - 1), -(n - 1)]; return st.flow === 'down' ? { start: hi, goal: lo } : { start: lo, goal: hi }; };
  const inCell = (p, c) => p[0] >= 2 * c[0] && p[0] <= 2 * c[0] + 2 && p[1] >= 2 * c[1] && p[1] <= 2 * c[1] + 2;
  // 点が、カメラ空間の床・奥の壁・天井の範囲(画面の上)にあるか
  const onSpace = (p, cells) => cells.some(([a, b]) => Math.max(2 * a - p[0], 2 * b - p[1], 0) <= Math.min(2 * a + 2 - p[0], 2 * b + 2 - p[1], 2));
  const baseCells = cells => { const all = new Set(cells.map(c => key(...c))); return cells.filter(c => !all.has(key(c[0] + 1, c[1] + 1))); };

  // ---- 型を読み取る ----
  // 実線の始点=入口、終点=出口。向きは、入口に入ってくる矢印/出口から出る矢印(無ければ実線の最初/最後の1歩)。
  function deriveTypes(st) {
    const arrows = st.arrows || [], solids = arrows.filter(a => a.type === 'solid'), others = arrows.filter(a => a.type !== 'solid');
    const used = new Set();
    const types = (st.spaces || []).map((sp, id) => {
      const t = { id, kind: sp.kind || '', note: sp.note || '', cells: sp.cells, base: baseCells(sp.cells), cams: sp.cams || [], problems: [],
        init: sp.init ? { da: sp.init.da | 0, db: sp.init.db | 0 } : null };   // 初期配置(絵の場所からのずれ。マスの数)。無ければ、まだ箱庭に置いていない
      const mine = solids.filter((a, k) => !used.has(k) && a.pts.every(p => onSpace(p, sp.cells)) && (used.add(k), true));
      if (!mine.length) { t.problems.push('実線が無い(中の動きを実線で描く)'); return t; }
      // 1本に繋ぐ
      let cur = mine.find(a => !mine.some(o => o !== a && eq(o.pts[o.pts.length - 1], a.pts[0]))) || mine[0];
      const path = cur.pts.slice(), seen = new Set([cur]);
      for (;;) { const nx = mine.find(a => !seen.has(a) && eq(a.pts[0], path[path.length - 1])); if (!nx) break; seen.add(nx); path.push(...nx.pts.slice(1)); }
      if (seen.size !== mine.length) t.problems.push('実線が1本に繋がっていない');
      t.path = path; t.entry = path[0]; t.exit = path[path.length - 1];
      const inA = arrows.find(a => !seen.has(a) && eq(a.pts[a.pts.length - 1], t.entry));
      const outA = arrows.find(a => !seen.has(a) && eq(a.pts[0], t.exit));
      t.inH = inA ? dirOf(inA.pts[inA.pts.length - 2], inA.pts[inA.pts.length - 1]) : dirOf(path[0], path[1]);
      t.outH = outA ? dirOf(outA.pts[0], outA.pts[1]) : dirOf(path[path.length - 2], path[path.length - 1]);
      t.wallAuto = !same(t.inH, t.outH);                      // 向きが変わるカットは、壁が映っていると見なす(直せる)
      t.wall = typeof sp.wall === 'boolean' ? sp.wall : t.wallAuto;
      t.road = isVert(t.outH) ? 'ladder' : isAxis(t.outH) ? 'walk' : 'stairs';   // 出口の向きで決める
      return t;
    });
    // スタート:スタートのマスから出る矢印
    const E = ends(st), start = { cell: E.start, problems: [] };
    const sa = arrows.find(a => inCell(a.pts[0], E.start) && !types.some(t => t.path && t.path.some(p => eq(p, a.pts[0]))));
    if (sa) { start.pt = sa.pts[0]; start.h = dirOf(sa.pts[0], sa.pts[1]); } else start.problems.push('スタートのマスから出る矢印が無い');
    return { types, start, goal: E.goal };
  }

  // ---- 繋ぐ ----
  // 道が1歩進むときに通るマス。梯子(上・下)は、梯子が立つマス。ほかは、1歩の 1/4 と 3/4 の点があるマス。
  function roadCells(q, h) {
    if (isVert(h)) { const lo = h[0] < 0 ? q : [q[0] + 2, q[1] + 2];
      if (lo[0] % 2 === 0) return [[lo[0] / 2, Math.floor((lo[1] - 1) / 2)]];
      if (lo[1] % 2 === 0) return [[Math.floor((lo[0] - 1) / 2), lo[1] / 2]];
      return [[Math.floor(lo[0] / 2), Math.floor(lo[1] / 2)]]; }
    const out = [], seen = new Set();
    for (const f of [0.5, 1.5]) { const c = [Math.floor((q[0] + h[0] * f) / 2), Math.floor((q[1] + h[1] * f) / 2)]; if (!seen.has(key(...c))) { seen.add(key(...c)); out.push(c); } }
    return out;
  }

  function newWorld(st) {
    const E = ends(st), w = { n: st.size, goal: E.goal, start: E.start, blocked: new Map(), taken: new Map() };
    for (const k of st.blocks || []) w.blocked.set(key(k.a, k.b), k.type === 'water' ? '水' : '建物');
    return w;
  }
  // そのマスを、道やカメラ空間が使えるか。使えないときは理由を返す
  function cellBlock(w, c) {
    if (!inBox(w.n, c[0], c[1])) return '箱庭の端';
    const b = w.blocked.get(key(...c)); if (b) return b;
    const t = w.taken.get(key(...c)); if (t) return t;
    return null;
  }
  const isGoal = (w, c) => c[0] === w.goal[0] && c[1] === w.goal[1];

  // 型 t を、入口が点 e に来るように置いたときの、床のマス(置けないときは理由)
  function fit(w, t, e) {
    const di = e[0] - t.entry[0], dj = e[1] - t.entry[1];
    if (di % 2 || dj % 2) return { why: '入口の位置が、マスの線と合わない' };
    const mv = c => [c[0] + di / 2, c[1] + dj / 2], base = t.base.map(mv);
    for (const c of base) { const why = cellBlock(w, c); if (why) return { why }; if (isGoal(w, c) || (c[0] === w.start[0] && c[1] === w.start[1])) return { why: 'スタート・ゴールのマス' }; }
    return { di, dj, base, cells: t.cells.map(mv) };
  }

  // 出口の点 p から向き h へ、道を限界まで伸ばす(予定の道)。ゴールのマスに入ったら、そこで終わり
  function extend(w, p, h) {
    const pts = [p], cells = []; let goal = false, why = null, q = p;
    for (let guard = 0; guard < 64; guard++) {
      const cs = roadCells(q, h); why = null;
      if (cs.some(c => isGoal(w, c))) { goal = true; q = [q[0] + 2 * h[0], q[1] + 2 * h[1]]; pts.push(q); break; }
      for (const c of cs) { why = cellBlock(w, c); if (why) break; }
      if (why) break;
      cells.push(...cs); q = [q[0] + 2 * h[0], q[1] + 2 * h[1]]; pts.push(q);
    }
    return { pts, cells, goal, why };
  }

  // 順番 order(型の番号の列)で繋いだ結果
  function simulate(st, derived, order) {
    const w = newWorld(st), { types, start } = derived, steps = [];
    const out = { steps, ok: true, goal: false, preview: null, world: w };
    if (!start.pt) { out.ok = false; out.reason = start.problems[0]; return out; }
    // まだ繋いでいないカメラ空間は、初期配置の場所で、道を止める物になる(0039)。繋いだら、そこからは消える
    out.waiting = types.filter(t => t.init && !order.includes(t.id)).map(t => ({ id: t.id, base: t.base.map(c => [c[0] + t.init.da, c[1] + t.init.db]) }));
    for (const x of out.waiting) for (const c of x.base) w.taken.set(key(...c), 'まだ使っていないカメラ空間');
    let p = start.pt, h = start.h, road = 'walk';
    for (const id of order) {
      const t = types[id], step = { id, ok: false };
      steps.push(step);
      if (!t || !t.path) { step.reason = '型が読み取れていない'; out.ok = false; break; }
      if (!same(t.inH, h)) { step.reason = `向きが合わない(前の出口は「${headingName(h)}」、このカットの入口は「${headingName(t.inH)}」)`; out.ok = false; break; }
      let k = 0, f = fit(w, t, p);
      if (f.why) { step.reason = `すぐ隣に置けない(${f.why})`; out.ok = false; break; }
      const roadPts = [p], used = []; let stopWhy = t.wall ? null : '壁の映らないカットなので、すぐ隣';
      if (t.wall) for (let guard = 0; guard < 64; guard++) {
        const q = [p[0] + 2 * h[0] * k, p[1] + 2 * h[1] * k], cs = roadCells(q, h);
        let why = null; for (const c of cs) { why = cellBlock(w, c) || (isGoal(w, c) ? 'ゴールのマス' : null); if (why) break; }
        if (why) { stopWhy = why; break; }
        const e2 = [q[0] + 2 * h[0], q[1] + 2 * h[1]], f2 = fit(w, t, e2);
        if (f2.why) { stopWhy = f2.why; break; }
        used.push(...cs); roadPts.push(e2); f = f2; k++;
      }
      for (const c of used) w.taken.set(key(...c), '道');
      for (const c of f.base) w.taken.set(key(...c), 'カメラ空間');
      const mvp = q => [q[0] + f.di, q[1] + f.dj];
      Object.assign(step, { ok: true, k, stopWhy, base: f.base, cells: f.cells, path: t.path.map(mvp), cams: t.cams.map(mvp), roadIn: roadPts, roadKind: road,
        asDrawn: f.di === 0 && f.dj === 0 });
      p = mvp(t.exit); h = t.outH; road = t.road;
    }
    if (out.ok) { out.preview = Object.assign(extend(w, p, h), { kind: road }); out.goal = out.preview.goal; }
    return out;
  }

  // 並べ方を全部試す。ゴールに着いた順と、行き止まりになった順
  function allOrders(st, derived) {
    const n = derived.types.length, solutions = [], deadEnds = [];
    const rec = order => {
      const r = simulate(st, derived, order);
      if (!r.ok) return false;
      if (r.goal) { solutions.push({ order: order.slice(), all: order.length === n, asDrawn: r.steps.every(s => s.asDrawn) }); return true; }
      let any = false;
      for (let id = 0; id < n; id++) if (!order.includes(id)) { order.push(id); if (rec(order)) any = true; order.pop(); }
      if (!any) { const tries = []; for (let id = 0; id < n; id++) if (!order.includes(id)) { const rr = simulate(st, derived, order.concat(id)); tries.push({ id, reason: rr.ok ? '先で行き止まり' : rr.steps[rr.steps.length - 1].reason }); }
        deadEnds.push({ order: order.slice(), why: r.preview.why || '', tries }); }
      return any;
    };
    if (derived.start.pt) rec([]);
    return { solutions, deadEnds };
  }

  // 初期配置の確かめ。箱庭の外、建物・水、スタート・ゴール、ほかの初期配置との重なり
  function checkInit(st, derived) {
    const w = newWorld(st), seen = new Map(), out = [];
    for (const t of derived.types) { if (!t.init) continue;
      for (const c0 of t.base) { const c = [c0[0] + t.init.da, c0[1] + t.init.db];
        const why = cellBlock(w, c) || (isGoal(w, c) || (c[0] === w.start[0] && c[1] === w.start[1]) ? 'スタート・ゴールのマス' : null) || (seen.has(key(...c)) ? `${seen.get(key(...c)) + 1} と重なる` : null);
        if (why) out.push({ id: t.id, why }); seen.set(key(...c), t.id); } }
    return out;
  }
  // 初期配置から伸びる道。入口の手前(来た向きの逆)と、出口の先へ、限界まで伸ばす。
  // 止めるのは、建物・水・箱庭の端・スタートとゴール・ほかの初期配置のカメラ空間。道どうしは重なってよい(止めない)。
  // 壁(建物・箱庭の端)で止まった先には、ドアができる(0047)。
  function initRoads(st, derived) {
    const w = newWorld(st), placed = derived.types.filter(t => t.init && t.path);
    for (const t of placed) for (const c of t.base) w.taken.set(key(c[0] + t.init.da, c[1] + t.init.db), 'ほかのカメラ空間');
    const kindOf = h => isVert(h) ? 'ladder' : isAxis(h) ? 'walk' : 'stairs';
    const run = (p, h) => { const pts = [p]; let q = p, why = null;
      for (let guard = 0; guard < 64 && !why; guard++) { for (const c of roadCells(q, h)) { why = cellBlock(w, c) || (isGoal(w, c) ? 'ゴール' : (c[0] === w.start[0] && c[1] === w.start[1]) ? 'スタート' : null); if (why) break; }
        if (!why) { q = [q[0] + 2 * h[0], q[1] + 2 * h[1]]; pts.push(q); } }
      return { pts, why, door: why === '建物' || why === '箱庭の端', kind: kindOf(h) }; };
    return placed.map(t => { const mv = q => [q[0] + 2 * t.init.da, q[1] + 2 * t.init.db];
      return { id: t.id, back: run(mv(t.entry), [-t.inH[0], -t.inH[1]]), fwd: run(mv(t.exit), t.outH) }; });
  }
  globalThis.HitoRules = { initRoads, checkInit, deriveTypes, simulate, allOrders, headingName, baseCells, roadCells };
})();
