// 決まりの計算(画面なし)。スケッチの「平らな箱庭」の上で、型を読み取り、繋いだ結果を計算する。
// 決定:0039(スタートから順に)、0045(向きが合えば繋がる。壁の映るカットは道の先、映らないカットは隣)、
//   0055(グラフィックマッチ:窓 → 門。枠が映像で同じ絵なら、後の空間が、前の空間を同じ場所で上書きする)、
//   0048・0052(繋がるかは、映像での向きで決める。箱庭での向きが違えば、後の空間を縦の軸のまわりに90度ずつ回して置く)。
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

  // ---- 高さと、映像での向き ----
  // 平らな箱庭の動き (di, dj) が、高さをどれだけ変えるか(半分刻み)。上下と階段は、見た目では左上(-1,-1)へ1つずれるのが高さ1つ分
  const riseOf = ([di, dj]) => di < 0 && dj < 0 ? Math.min(-di, -dj) : di > 0 && dj > 0 ? -Math.min(di, dj) : 0;
  const levelOf = h => { const r = riseOf(h); return [h[0] + r, h[1] + r]; };   // 向きから高さの分を抜いた、水平の向き(上下だけなら 0,0)
  // 映像での向き:view は、空間の真ん中から見たカメラの側。無ければ手前 [1,1](0053)。lr は 右 1・左 -1・真っ直ぐ奥か手前 0、ud は梯子などの上 1・下 -1
  const VIEW = [1, 1];
  const videoOf = (h, view) => { if (isVert(h)) return { lr: 0, ud: Math.sign(riseOf(h)) }; const l = levelOf(h), v = view || VIEW; return { lr: Math.sign(l[0] * v[1] - l[1] * v[0]), ud: 0 }; };
  // 出ていく向き a と、入ってくる向き b が、映像で食い違わないか。歩きと階段は左右、梯子は上下。真っ直ぐ奥・手前は、左右のどちらとも食い違わない(0052)
  const videoFits = (a, b) => a.ud || b.ud ? a.ud === b.ud : !a.lr || !b.lr || a.lr === b.lr;
  const videoName = v => v.ud ? (v.ud > 0 ? '上へ' : '下へ') : v.lr ? (v.lr > 0 ? '右へ' : '左へ') : '奥か手前へ';
  const turn = ([x, y], k) => { for (let i = 0; i < k; i++) [x, y] = [-y, x]; return [x, y]; };
  const turnH = (h, k) => { const r = riseOf(h), l = turn(levelOf(h), k); return [l[0] - r, l[1] - r]; };
  // 水平の向き from を to に揃えるのに、90度を何回回すか(どちらかが上下だけなら、回さない)
  const turnsTo = (from, to) => { const a = levelOf(from), b = levelOf(to); if (!(a[0] || a[1]) || !(b[0] || b[1])) return 0; for (let k = 0; k < 4; k++) if (same(turn(a, k), b)) return k; return 0; };

  // 道筋に高さを付ける:平らな点の列 → [x, y, z](半分刻み。入口の高さが 0)
  const lift = path => { let z = 0; return path.map((p, i) => { if (i) z += riseOf([p[0] - path[i - 1][0], p[1] - path[i - 1][1]]); return [p[0] + z, p[1] + z, z]; }); };
  // 道筋が通る床:[{ a, b, z, dir }](マスの単位。a・b・z は高さのある箱庭での場所。dir は、平らな床なら null、階段なら上る向き)
  function floorsOf(path) { const pts = lift(path), out = [];
    for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], n = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])); if (!n) continue;
      const d = [(q[0] - p[0]) / n, (q[1] - p[1]) / n, (q[2] - p[2]) / n];
      for (let k = 0; k < n; k++) { const a = Math.floor((p[0] + d[0] * (k + .5)) / 2), b = Math.floor((p[1] + d[1] * (k + .5)) / 2), z = Math.min(p[2] + d[2] * k, p[2] + d[2] * (k + 1)) / 2, was = out.find(f => f.a === a && f.b === b);
        if (was) was.z = Math.min(was.z, z); else out.push({ a, b, z, dir: d[2] ? [d[0] * d[2], d[1] * d[2]] : null }); } }
    return out; }

  // ---- 枠(窓と門。グラフィックマッチ。0055) ----
  // ステージの frame { type:'window'|'gate', cell:[a,b], side:'R'|'L'|'r'|'l' } を、平らな箱庭での形に直す。
  //   n 枠から外へ出る向き、cell 枠の内側のマス、cut 映像が切り替わるときに人物が立つ所(内側のマスの真ん中)、view カメラの側(枠の外の、斜め)
  const SIDE = { R: [0, -1], L: [-1, 0], r: [1, 0], l: [0, 1] };
  function frameOf(sp) { const f = sp.frame; if (!f) return null; const n = SIDE[f.side]; if (!n) return null;
    return { type: f.type, cell: f.cell.slice(), n, cut: [2 * f.cell[0] + 1, 2 * f.cell[1] + 1], view: sp.view || [n[0] - n[1], n[1] + n[0]] }; }
  // カメラが、枠の右と左のどちらに寄っているか。同じ側から撮った枠だけが、映像で同じ絵になる
  const frameHand = f => Math.sign(f.n[0] * f.view[1] - f.n[1] * f.view[0]);
  // 前の映像の枠 a(窓)と、後の映像の枠 b(門)が、映像で同じ絵か。窓 → 門の順だけ
  const framesMatch = (a, b) => !!a && !!b && a.type === 'window' && b.type === 'gate' && frameHand(a) === frameHand(b);
  // 道筋 path が点 c を通るときの、c までの部分と、c からの部分。通らなければ null
  function splitPath(path, c) {
    for (let i = 0; i < path.length; i++) {
      if (eq(path[i], c)) return [path.slice(0, i + 1), path.slice(i)];
      const p = path[i], q = path[i + 1]; if (!q) break;
      const on = (c[0] - p[0]) * (q[1] - p[1]) === (c[1] - p[1]) * (q[0] - p[0]) && Math.min(p[0], q[0]) <= c[0] && c[0] <= Math.max(p[0], q[0]) && Math.min(p[1], q[1]) <= c[1] && c[1] <= Math.max(p[1], q[1]);
      if (on) return [[...path.slice(0, i + 1), c], [c, ...path.slice(i + 1)]];
    }
    return null;
  }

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
      t.solid = t.base;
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
      t.frame = frameOf(sp);
      if (sp.frame && !t.frame) t.problems.push('枠の向きが読めない');
      if (t.frame && !splitPath(path, t.frame.cut)) t.problems.push('実線が、枠の前のマスの真ん中を通っていない');
      t.dead = !!t.frame && eq(t.exit, t.frame.cut);          // 枠の前で終わる=行き止まりの窓。出口は無い
      if (t.dead) t.outH = null;
      t.wallAuto = t.dead || !same(t.inH, t.outH);            // 向きが変わるカットと行き止まりは、壁が映っていると見なす(直せる)
      t.wall = typeof sp.wall === 'boolean' ? sp.wall : t.wallAuto;
      t.view = sp.view || (t.frame ? t.frame.view : VIEW); t.inV = videoOf(t.inH, t.view); t.outV = t.dead ? null : videoOf(t.outH, t.view);   // 映像での向き(カメラは空間と一緒に回るので、置き方では変わらない)
      t.floors = floorsOf(path); t.solid = solidOf(t);
      t.road = t.dead ? null : isVert(t.outH) ? 'ladder' : isAxis(t.outH) ? 'walk' : 'stairs';   // 出口の向きで決める
      return t;
    });
    // スタート:スタートのマスから出る矢印
    const E = ends(st), start = { cell: E.start, problems: [] };
    const sa = arrows.find(a => inCell(a.pts[0], E.start) && !types.some(t => t.path && t.path.some(p => eq(p, a.pts[0]))));
    if (sa) { start.pt = sa.pts[0]; start.h = dirOf(sa.pts[0], sa.pts[1]); start.v = videoOf(start.h); } else start.problems.push('スタートのマスから出る矢印が無い');
    // ゴール:ゴールのマスに入る矢印。入る向きは決まっていて、回せない(0017、0052)
    const goalH = arrows.filter(a => inCell(a.pts[a.pts.length - 1], E.goal)).map(a => dirOf(a.pts[a.pts.length - 2], a.pts[a.pts.length - 1]))[0] || null;
    return { types, start, goal: E.goal, goalH };
  }
  // 空間が占めるマス(平らな箱庭):床の下と、人物が歩く平らな床(0015)。階段の先の踊り場は、見た目では床の下と別のマスに来る
  function solidOf(t) { const m = new Map(t.base.map(c => [key(...c), c])); for (const f of t.floors) if (!f.dir) m.set(key(f.a - f.z, f.b - f.z), [f.a - f.z, f.b - f.z]); return [...m.values()]; }
  // 型 t を、入口のまわりに90度を k 回回した型。映像での向きは変わらない
  function turned(t, k) { if (!k) return t;
    const [ex, ey] = t.entry, low = Math.min(...lift(t.path).map(p => p[2])), baseKeys = new Set(t.base.map(c => key(...c)));
    const pt = (i, j, z) => { const [x, y] = turn([i + z - ex, j + z - ey], k); return [x + ex - z, y + ey - z]; };
    const cell = c => { let n = 0; while (n < 32 && !baseKeys.has(key(c[0] + n, c[1] + n))) n++; const [i, j] = pt(2 * c[0] + 1, 2 * c[1] + 1, low + 2 * n); return [(i - 1) / 2, (j - 1) / 2]; };
    const path = lift(t.path).map(([x, y, z]) => pt(x - z, y - z, z)), o = { ...t, path, exit: path[path.length - 1], inH: turnH(t.inH, k), outH: t.outH && turnH(t.outH, k), view: turn(t.view, k), base: t.base.map(cell), cells: t.cells.map(cell), cams: t.cams.map(c => pt(c[0], c[1], 0)), floors: t.floors.map(f => { const [i, j] = turn([2 * f.a + 1 - ex, 2 * f.b + 1 - ey], k); return { ...f, a: (i + ex - 1) / 2, b: (j + ey - 1) / 2, dir: f.dir && turn(f.dir, k) }; }) };   // 床は、マスの線に乗るとは限らない(置いた所で合う)
    if (t.frame) { const cut = pt(t.frame.cut[0], t.frame.cut[1], 0); o.frame = { ...t.frame, n: turn(t.frame.n, k), view: turn(t.frame.view, k), cut, cell: [(cut[0] - 1) / 2, (cut[1] - 1) / 2] }; }
    o.solid = solidOf(o); return o; }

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

  // 型 t を、入口が点 e に来るように置いたときの、占めるマス(置けないときは理由)
  const fit = (w, t, e) => fitAt(w, t, e[0] - t.entry[0], e[1] - t.entry[1]);
  // 型 t を (di, dj) だけずらして置いたとき
  function fitAt(w, t, di, dj) {
    const mv = c => [c[0] + di / 2, c[1] + dj / 2], base = t.base.map(mv), solid = t.solid.map(mv);
    if (!solid.flat().every(Number.isInteger)) return { why: '入口の位置が、マスの線と合わない' };   // 回した型は、置いた所で初めてマスに合う
    for (const c of solid) { const why = cellBlock(w, c); if (why) return { why }; if (isGoal(w, c) || (c[0] === w.start[0] && c[1] === w.start[1])) return { why: 'スタート・ゴールのマス' }; }
    return { di, dj, base, solid, cells: t.cells.map(mv) };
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
    out.waiting = types.filter(t => t.init && !order.includes(t.id)).map(t => ({ id: t.id, base: t.solid.map(c => [c[0] + t.init.da, c[1] + t.init.db]) }));
    for (const x of out.waiting) for (const c of x.base) w.taken.set(key(...c), 'まだ使っていないカメラ空間');
    let p = start.pt, h = start.h, v = start.v, road = 'walk', last = null;   // h 箱庭での向き、v 映像での向き、last 最後に置いた空間(ずらした枠と、占めたマス)
    for (const id of order) {
      const t0 = types[id], step = { id, ok: false };
      steps.push(step);
      if (!t0 || !t0.path) { step.reason = '型が読み取れていない'; out.ok = false; break; }
      const mvBy = f => q => [q[0] + f.di, q[1] + f.dj];
      const frameAt = (t, f) => t.frame && { ...t.frame, cut: mvBy(f)(t.frame.cut) };
      // グラフィックマッチ:動きより先に見る(0052)。枠どうしが重なるように、同じ場所に上書きする。前の空間は消える(0055)
      if (last && framesMatch(last.frame, t0.frame)) {
        const rot = turnsTo(t0.frame.n, last.frame.n), t = turned(t0, rot), c = last.frame.cut;
        for (const q of last.solid) w.taken.delete(key(...q));
        const f = fitAt(w, t, c[0] - t.frame.cut[0], c[1] - t.frame.cut[1]);
        if (f.why) { step.reason = `同じ場所に上書きできない(${f.why})`; out.ok = false; break; }
        for (const q of f.solid) w.taken.set(key(...q), 'カメラ空間');
        const mv = mvBy(f);
        last.step.over = id;   // この空間は、id に上書きされて消える
        Object.assign(step, { ok: true, match: last.step.id, cut: c, k: 0, stopWhy: '同じ枠なので、同じ場所', base: f.base, cells: f.cells, path: splitPath(t.path, t.frame.cut)[1].map(mv), cams: t.cams.map(mv), roadIn: [c], roadKind: road,
          rot, inH: t.inH, outH: t.outH, roadH: t.frame.n, asDrawn: !rot && f.di === 0 && f.dj === 0 });
        p = mv(t.exit); h = t.outH; v = t.outV; road = t.road; last = { step, frame: frameAt(t, f), solid: f.solid };
        continue;
      }
      if (!h) { step.reason = '窓で行き止まり(同じ枠の映像だけが、繋がる)'; out.ok = false; break; }
      if (!videoFits(v, t0.inV)) { step.reason = `映像での向きが合わない(前の出口は「${videoName(v)}」、このカットの入口は「${videoName(t0.inV)}」)`; out.ok = false; break; }
      if (riseOf(h) && !isVert(h) && !riseOf(t0.inH)) { step.reason = '階段の先に、平らなマスが要る(0025。階段から平らな映像への繋ぎは、まだ無い)'; out.ok = false; break; }
      const rot = turnsTo(t0.inH, h), t = turned(t0, rot);   // 映像では繋がるのに、箱庭での向きが違うときは、回して置く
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
      for (const c of f.solid) w.taken.set(key(...c), 'カメラ空間');
      const mvp = mvBy(f);
      Object.assign(step, { ok: true, k, stopWhy, base: f.base, cells: f.cells, path: t.path.map(mvp), cams: t.cams.map(mvp), roadIn: roadPts, roadKind: road,
        rot, inH: t.inH, outH: t.outH, roadH: h, asDrawn: !rot && f.di === 0 && f.dj === 0 });
      p = mvp(t.exit); h = t.outH; v = t.outV; road = t.road; last = { step, frame: frameAt(t, f), solid: f.solid };
    }
    if (out.ok) { out.preview = Object.assign(h ? extend(w, p, h) : { pts: [p], cells: [], goal: false, why: '窓で行き止まり' }, { kind: road }); out.goal = out.preview.goal;
      // ゴールは回せないので、映像での向きと、箱庭での向きの両方が合わないと、着いたことにしない(0052)
      if (out.goal && derived.goalH && !(same(h, derived.goalH) && videoFits(v, videoOf(derived.goalH)))) { out.goal = out.preview.goal = false; out.preview.why = 'ゴールへ入る向きが合わない'; } }
    return out;
  }

  // 並べ方を全部試す。ゴールに着いた順と、行き止まりになった順
  function allOrders(st, derived) {
    const n = derived.types.length, solutions = [], deadEnds = []; let turns = false;   // turns:どこかで、空間を回して置くことがあるか
    const rec = order => {
      const r = simulate(st, derived, order);
      if (!r.ok) return false;
      if (r.steps.some(s => s.rot)) turns = true;
      if (r.goal) { solutions.push({ order: order.slice(), all: order.length === n, asDrawn: r.steps.every(s => s.asDrawn) }); return true; }
      let any = false;
      for (let id = 0; id < n; id++) if (!order.includes(id)) { order.push(id); if (rec(order)) any = true; order.pop(); }
      if (!any) { const tries = []; for (let id = 0; id < n; id++) if (!order.includes(id)) { const rr = simulate(st, derived, order.concat(id)); tries.push({ id, reason: rr.ok ? '先で行き止まり' : rr.steps[rr.steps.length - 1].reason }); }
        deadEnds.push({ order: order.slice(), why: r.preview.why || '', tries }); }
      return any;
    };
    if (derived.start.pt) rec([]);
    return { solutions, deadEnds, turns };
  }

  // 初期配置の確かめ。箱庭の外、建物・水、スタート・ゴール、ほかの初期配置との重なり
  function checkInit(st, derived) {
    const w = newWorld(st), seen = new Map(), out = [];
    for (const t of derived.types) { if (!t.init) continue;
      for (const c0 of t.solid) { const c = [c0[0] + t.init.da, c0[1] + t.init.db];
        const why = cellBlock(w, c) || (isGoal(w, c) || (c[0] === w.start[0] && c[1] === w.start[1]) ? 'スタート・ゴールのマス' : null) || (seen.has(key(...c)) ? `${seen.get(key(...c)) + 1} と重なる` : null);
        if (why) out.push({ id: t.id, why }); seen.set(key(...c), t.id); } }
    return out;
  }
  // 初期配置から伸びる道。入口の手前(来た向きの逆)と、出口の先へ、限界まで伸ばす。
  // 止めるのは、建物・水・箱庭の端・スタートとゴール・ほかの初期配置のカメラ空間。道どうしは重なってよい(止めない)。
  // 壁(建物・箱庭の端)で止まった先には、ドアができる(0047)。
  function initRoads(st, derived) {
    const w = newWorld(st), placed = derived.types.filter(t => t.init && t.path);
    for (const t of placed) for (const c of t.solid) w.taken.set(key(c[0] + t.init.da, c[1] + t.init.db), 'ほかのカメラ空間');
    const kindOf = h => isVert(h) ? 'ladder' : isAxis(h) ? 'walk' : 'stairs';
    const run = (p, h) => { const pts = [p]; let q = p, why = null;
      for (let guard = 0; guard < 64 && !why; guard++) { for (const c of roadCells(q, h)) { why = cellBlock(w, c) || (isGoal(w, c) ? 'ゴール' : (c[0] === w.start[0] && c[1] === w.start[1]) ? 'スタート' : null); if (why) break; }
        if (!why) { q = [q[0] + 2 * h[0], q[1] + 2 * h[1]]; pts.push(q); } }
      return { pts, why, door: why === '建物' || why === '箱庭の端', kind: kindOf(h) }; };
    return placed.map(t => { const mv = q => [q[0] + 2 * t.init.da, q[1] + 2 * t.init.db];
      return { id: t.id, back: run(mv(t.entry), [-t.inH[0], -t.inH[1]]), fwd: t.dead ? { pts: [mv(t.exit)], why: '窓', door: false, kind: 'walk' } : run(mv(t.exit), t.outH) }; });
  }
  globalThis.HitoRules = { initRoads, checkInit, deriveTypes, simulate, allOrders, headingName, baseCells, roadCells, riseOf, levelOf, lift, videoOf, turned, splitPath };
})();
