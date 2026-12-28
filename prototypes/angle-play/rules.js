// 画角を探す試作の、決まりの計算(画面なし)。面の形は stages.js
//   平らな箱庭:立体のマス (x, y, z) は、画面では (x-z, y-z) のマスに見える。ふさがっているかは、この見た目のマスで決める(0014・0015)
export const N = 5; // 箱庭の大きさ(六角形)
export const HEAD = { x: [-1, 0], y: [0, -1] };
const key = (a, b) => a + ',' + b;
export const inBox = ([a, b]) => Math.abs(a) <= N && Math.abs(b) <= N && Math.abs(a - b) <= N;
export const flatOf = ([x, y, z = 0]) => [x - z, y - z];
const other = lr => (lr === 'L' ? 'R' : 'L');

// 止まる画角 → 映像での歩く向きと、想像される続き
export const formOf = (space, stop) => ({ lr: stop === 'rev' ? other(space.side) : space.side, up: stop !== 'hide' });

// 歩く向き dir で、入口が at の空間。カメラが撮る2マスと、塔のマス。塔は、side が 'L' なら進む向きの左手前(+y / -x)、'R' ならその反対
export function camCells(at, dir, side) {
  const h = HEAD[dir],
    s = side === 'L' ? 1 : -1,
    t = dir === 'x' ? [0, s] : [-s, 0],
    n = [at[0] + h[0], at[1] + h[1], at[2] || 0];
  return { entry: at, next: n, tower: [n[0] + t[0], n[1] + t[1], n[2]] };
}
const camKeys = (at, dir, side) => Object.values(camCells(at, dir, side)).map(c => key(...flatOf(c)));

// 上り階段1マス(下の端の高さ z)が、見た目で占める2マス
export const stairFlat = c => {
  const [a, b] = flatOf(c);
  return [[a, b], [a - 1, b - 1]];
};

const pathOf = p => p.cells.map(([x, y]) => [x, y, p.z]);
export const targets = stage => [
  ...stage.fixed.map(f => ({ ...f, to: 'fixed' })),
  { ...stage.goal, id: 'goal', to: 'goal' },
];
const fixedKeys = stage =>
  new Set([
    ...pathOf(stage.start).map(c => key(...flatOf(c))),
    key(...stage.start.end),
    ...targets(stage).flatMap(t => pathOf(t).map(c => key(...flatOf(c)))),
    key(...flatOf([...stage.goal.end, stage.goal.z])),
  ]);

// at から dir へ、平らな道か上り階段を、ふさがるまで伸ばす。盤面の道の入口に、同じ高さ・同じ向きで着いたら、そこへ乗る
function extend(at, dir, up, stop, joins = []) {
  const h = HEAD[dir],
    route = [];
  let c = [...at];
  for (;;) {
    const j = joins.find(t => t.in === dir && t.cells[0][0] === c[0] && t.cells[0][1] === c[1] && t.z === c[2]);
    if (j) return { route, join: j };
    const cells = up ? stairFlat(c) : [flatOf(c)],
      why = cells.map(stop).find(Boolean);
    if (why) return { route, why };
    route.push({ at: [...c], dir, up });
    c = [c[0] + h[0], c[1] + h[1], c[2] + (up ? 1 : 0)];
  }
}

// まだ繋いでいない空間の、手前の道と階段の長さ(箱庭の端か、ほかの物の手前まで)
export function idleExtent(stage, space, used, routeKeys = new Set()) {
  const fix = fixedKeys(stage),
    rest = stage.spaces.filter(s => s.id !== space.id && !used.includes(s.id)),
    cams = new Set(rest.flatMap(s => camKeys([...s.at, 0], s.dir, s.side))),
    stop = c => (!inBox(c) ? 'edge' : fix.has(key(...c)) || cams.has(key(...c)) || routeKeys.has(key(...c)) ? 'other' : null),
    h = HEAD[space.dir];
  let back = 0;
  while (!stop([space.at[0] - h[0] * (back + 1), space.at[1] - h[1] * (back + 1)])) back++;
  const n = camCells([...space.at, 0], space.dir, space.side).next;
  return { back, up: extend(n, space.dir, true, stop).route.length };
}

export const begin = stage => ({ cur: stage.start.exit, used: [], taken: new Set(), place: 'start' });

// 空間 id を、画角 stop で繋ぐ。返すもの:
//   ok 道が届いたか/mirror 映像の左右が逆/entry 置く場所/route 伸びた道/why 止まった理由/join 乗った道/next 次の状態
export function connect(stage, st, id, stopName) {
  const space = stage.spaces.find(s => s.id === id),
    f = formOf(space, stopName),
    { at, dir, lr } = st.cur;
  if (f.lr !== lr) return { ok: false, mirror: true };
  const fix = fixedKeys(stage),
    rest = stage.spaces.filter(s => s.id !== id && !st.used.includes(s.id)),
    owner = new Map(rest.flatMap(s => camKeys([...s.at, 0], s.dir, s.side).map(k => [k, s.id]))),
    stop = c => (!inBox(c) ? 'edge' : fix.has(key(...c)) ? 'road' : st.taken.has(key(...c)) ? 'road' : owner.has(key(...c)) ? 'space:' + owner.get(key(...c)) : null);
  const cam = camCells(at, dir, space.side),
    bad = [flatOf(at), flatOf(cam.tower)].map(stop).find(Boolean);
  if (bad) return { ok: false, blocked: bad };
  const r = extend(cam.next, dir, f.up, stop, targets(stage)),
    cells = [flatOf(at), ...r.route.flatMap(c => (c.up ? stairFlat(c.at) : [flatOf(c.at)]))],
    out = { entry: at, dir, side: space.side, up: f.up, route: r.route, why: r.why, join: r.join, keys: cells.map(c => key(...c)) };
  if (!r.join) return { ...out, ok: false };
  return {
    ...out,
    ok: true,
    goal: r.join.to === 'goal',
    next: { cur: r.join.exit, used: [...st.used, id], taken: new Set([...st.taken, ...out.keys]), place: r.join.id },
  };
}

// 全部の順と画角を試す。ゴールに着くものと、着かないものの理由
export function solve(stage) {
  const wins = [],
    fails = [];
  const go = (st, seq) => {
    for (const s of stage.spaces.filter(s => !st.used.includes(s.id)))
      for (const p of s.stops) {
        const r = connect(stage, st, s.id, p),
          q = [...seq, s.id + ':' + p];
        if (r.goal) wins.push(q);
        else if (r.ok) go(r.next, q);
        else fails.push([q, r.mirror ? '左右が逆' : r.blocked ? '置けない ' + r.blocked : '止まる ' + r.why + ' ' + r.route.length + 'マス']);
      }
  };
  go(begin(stage), []);
  return { wins, fails };
}

// 初期配置で、見た目のマスが重なっていないか
export function overlaps(stage) {
  const seen = new Map([...fixedKeys(stage)].map(k => [k, '盤面の道'])),
    out = [];
  for (const s of stage.spaces) {
    const e = idleExtent(stage, s, []),
      h = HEAD[s.dir],
      cam = camCells([...s.at, 0], s.dir, s.side),
      cells = [cam.entry, cam.tower].map(flatOf);
    for (let i = 1; i <= e.back; i++) cells.push([s.at[0] - h[0] * i, s.at[1] - h[1] * i]);
    for (let i = 0; i < e.up; i++) cells.push(...stairFlat([cam.next[0] + h[0] * i, cam.next[1] + h[1] * i, i]));
    for (const c of cells) {
      const k = key(...c);
      if (seen.has(k) && seen.get(k) !== s.id) out.push(`${k} ${seen.get(k)} と ${s.id}`);
      seen.set(k, s.id);
    }
  }
  return out;
}
