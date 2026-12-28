// 「撮る場所を探す → 繋ぐ」の決まりの計算(画面なし)。面のデータは src/data/find/、撮る場所の型は src/data/find/sets.js(0063)
//   道は、受け皿(盤面の道の入口)に届くか、箱庭の壁に当たるまで伸びる。ほかの物に当たる配置は作らない(tools/check/find.mjs が見つける)
//   平らな箱庭:立体のマス (x, y, z) は、画面では (x-z, y-z) のマスに見える。ふさがっているかは、この見た目のマスで決める(0014・0015)
import { SETS, stopsOf } from '../data/find/sets.js';

export const N = 5; // 箱庭の大きさ(六角形)
export const HEAD = { x: [-1, 0], y: [0, -1] };
const key = (a, b) => a + ',' + b;
export const inBox = ([a, b]) => Math.abs(a) <= N && Math.abs(b) <= N && Math.abs(a - b) <= N;
export const flatOf = ([x, y, z = 0]) => [x - z, y - z];
const flatKey = c => key(...flatOf(c));
const other = lr => (lr === 'L' ? 'R' : 'L');
export const step = ([x, y, z = 0], dir, n = 1) => [x + HEAD[dir][0] * n, y + HEAD[dir][1] * n, z];
export const isStair = space => SETS[space.set].ahead === 'stair';

// 止まる画角 → 映像での歩く向きと、想像される続き。match・meet は、形の重なりと、見返し
export function formOf(space, stop) {
  const { flip, up, match, meet } = SETS[space.set].stops[stop];
  return { lr: flip ? other(space.side) : space.side, up, match, meet };
}

// 空間 space を、入口 at、歩く向き dir で置いたときの、カメラが撮る2マスと、塔のマス。塔は、side が 'L' なら進む向きの左手前(+y / -x)、'R' ならその反対
export function camCells(space, at = [...space.at, 0], dir = space.dir) {
  const next = step(at, dir);
  if (space.set !== 'tower') return { entry: at, next };
  const s = space.side === 'L' ? 1 : -1,
    t = dir === 'x' ? [0, s] : [-s, 0];
  return { entry: at, next, tower: [next[0] + t[0], next[1] + t[1], next[2]] };
}
const camKeys = space => Object.values(camCells(space)).map(flatKey);

// 上り階段1マス(下の端の高さ z)が、見た目で占める2マス
export const stairFlat = c => {
  const [a, b] = flatOf(c);
  return [[a, b], [a - 1, b - 1]];
};
const cellsOf = c => (c.up ? stairFlat(c.at) : [flatOf(c.at)]);

// 盤面に最初からある道:スタート、途中の道(fixed)、ゴール。どれも、最初のマスの入口が受け皿
const pathOf = p => p.cells.map(([x, y]) => [x, y, p.z]);
export const targets = stage => [
  ...stage.fixed.map(f => ({ ...f, to: 'fixed' })),
  { ...stage.goal, id: 'goal', to: 'goal' },
];
const fixedKeys = stage =>
  new Set([
    ...pathOf(stage.start).map(flatKey),
    key(...stage.start.end),
    ...targets(stage).flatMap(t => pathOf(t).map(flatKey)),
    flatKey([...stage.goal.end, stage.goal.z]),
  ]);
// 盤面の道の端から、1マスだけ延びて消える道。受け皿の手前と、道の先。窓で行き止まりの道には、先が無い
export const stubs = stage => [
  ...[stage.start, ...stage.fixed].filter(r => !r.exit.match).map(r => ({ of: r.id || 'start', side: 'out', dir: r.out || r.in, at: step([...r.cells.at(-1), r.z], r.out || r.in) })),
  ...targets(stage).map(t => ({ of: t.id, side: 'in', dir: t.in, at: step([...t.cells[0], t.z], t.in, -1) })),
];

// at から dir へ、平らな道か上り階段を、ふさがるまで伸ばす。盤面の道の入口に、同じ高さ・同じ向きで着いたら、そこへ乗る
function extend(at, dir, up, stop, joins = []) {
  const route = [];
  let c = [...at];
  for (;;) {
    const j = joins.find(t => t.in === dir && t.cells[0][0] === c[0] && t.cells[0][1] === c[1] && t.z === c[2]);
    if (j) return { route, join: j };
    const why = (up ? stairFlat(c) : [flatOf(c)]).map(stop).find(Boolean);
    if (why) return { route, why };
    route.push({ at: [...c], dir, up });
    c = step(c, dir);
    if (up) c[2]++;
  }
}

// まだ繋いでいない空間の、手前の道と、先の道か階段の長さ。ほかの物の手前か、max マスまで(箱庭から少しはみ出してもよい)
export function idleExtent(stage, space, used, routeKeys = new Set(), max = 4) {
  const fix = fixedKeys(stage),
    cams = new Set(stage.spaces.filter(s => s.id !== space.id && !used.includes(s.id)).flatMap(camKeys)),
    hit = c => [fix, cams, routeKeys].some(k => k.has(key(...c))),
    { entry, next } = camCells(space),
    ahead = n => {
      const c = step(next, space.dir, n);
      return isStair(space) ? stairFlat([c[0], c[1], n]) : [flatOf(c)];
    };
  let back = 0,
    up = 1;
  while (back < max && !hit(flatOf(step(entry, space.dir, -back - 1)))) back++;
  while (up < max && !ahead(up).some(hit)) up++;
  return { back, up };
}

export const begin = stage => ({ cur: stage.start.exit, used: [], taken: new Set(), place: 'start' });

// 空間 id を、画角 stop で繋ぐ。返すもの:
//   ok 受け皿に届いたか/by 繋がり方('walk' 動き、'match' 窓に門を重ねる、'gaze' 見返した人へ移る)
//   off 形が重ならない(何も置かない)/mirror 映像の左右が逆(向き合って歩いてくる)
//   entry 置く場所/route 伸びた道/why 止まった理由/join 乗った道/next 次の状態
export function connect(stage, st, id, stopName) {
  const space = stage.spaces.find(s => s.id === id),
    f = formOf(space, stopName),
    { dir, lr, match, gaze } = st.cur;
  let { at } = st.cur,
    by = 'walk';
  if (match) {
    if (f.match !== match) return { ok: false, off: true, entry: at, dir };
    by = 'match';
  } else if (gaze && f.meet) {
    at = step(gaze.at, gaze.dir, gaze.gap + 1);
    by = 'gaze';
  } else if (f.lr !== lr) return { ok: false, mirror: true, by, entry: at, dir, up: f.up };
  const fix = fixedKeys(stage),
    owner = new Map(stage.spaces.filter(s => s.id !== id && !st.used.includes(s.id)).flatMap(s => camKeys(s).map(k => [k, s.id]))),
    own = by === 'match' ? flatKey(at) : null, // 窓のマスは、門が上書きする
    stop = c => {
      const k = key(...c);
      if (!inBox(c)) return 'edge';
      if (k === own) return null;
      return fix.has(k) || st.taken.has(k) ? 'road' : owner.has(k) ? 'space:' + owner.get(k) : null;
    };
  const cam = camCells(space, at, dir),
    bad = [cam.entry, cam.tower].filter(Boolean).map(c => stop(flatOf(c))).find(Boolean);
  if (bad) return { ok: false, blocked: bad };
  const r = extend(cam.next, dir, f.up, stop, targets(stage)),
    keys = [flatOf(at), ...r.route.flatMap(cellsOf)].map(c => key(...c)),
    out = { by, entry: at, dir, side: space.side, up: f.up, route: r.route, why: r.why, join: r.join, keys };
  if (!r.join) return { ...out, ok: false };
  return {
    ...out,
    ok: true,
    goal: r.join.to === 'goal',
    next: { cur: r.join.exit, used: [...st.used, id], taken: new Set([...st.taken, ...keys]), place: r.join.id },
  };
}

// 全部の順と画角を試す。ゴールに着くものと、着かないものの理由
export function solve(stage) {
  const wins = [],
    fails = [],
    reason = r => {
      if (r.off) return '形が重ならない';
      if (r.mirror) return '向き合ってぶつかる';
      if (r.blocked) return '置けない ' + r.blocked;
      return (r.why === 'edge' ? '箱庭の壁に当たる ' : 'ほかの物に当たる ' + r.why + ' ') + r.route.length + 'マス';
    };
  const go = (st, seq) => {
    for (const s of stage.spaces.filter(s => !st.used.includes(s.id)))
      for (const p of stopsOf(s)) {
        const r = connect(stage, st, s.id, p),
          q = [...seq, s.id + ':' + p];
        if (r.goal) wins.push(q);
        else if (r.ok) go(r.next, q);
        else fails.push({ seq: q, bad: !r.off && !r.mirror && r.why !== 'edge', why: reason(r) });
      }
  };
  go(begin(stage), []);
  return { wins, fails };
}

// 見た目のマスの重なり。待つ空間(塔や枠の高さと、見えている延長 reach マスも)と、盤面の道・ほかの空間・伸びうる道の全部を比べる
export function overlaps(stage, reach = 3) {
  const seen = new Map([...fixedKeys(stage)].map(k => [k, '盤面の道'])),
    stub = new Set(stubs(stage).map(s => flatKey(s.at))),
    out = new Set(),
    idle = {};
  for (const s of stage.spaces) {
    const { entry, next, tower } = camCells(s),
      high = tower || (s.set === 'plain' ? null : entry),
      cells = [flatOf(entry), flatOf(next)],
      shown = 2; // 画面に見えている長さ(src/view/play3d/config.js の T.reach)。消えていく道とは、ここまでを比べる
    if (high) cells.push([high[0], high[1]], [high[0] - 1, high[1] - 1]);
    const back = i => [flatOf(step(entry, s.dir, -i))],
      ahead = i => {
        const c = step(next, s.dir, i);
        return isStair(s) ? stairFlat([c[0], c[1], i]) : [flatOf(c)];
      };
    for (let i = 0; i < shown; i++) cells.push(...back(i + 1), ...ahead(i));
    for (const c of cells) if (stub.has(key(...c))) out.add(`${key(...c)} 消えていく道 と ${s.id}`);
    for (let i = shown; i < reach; i++) cells.push(...back(i + 1), ...ahead(i));
    idle[s.id] = new Set(cells.map(c => key(...c)));
    for (const k of idle[s.id]) {
      if (seen.has(k)) out.add(`${k} ${seen.get(k)} と ${s.id}`);
      seen.set(k, s.id);
    }
  }
  const go = st => {
    for (const s of stage.spaces.filter(s => !st.used.includes(s.id)))
      for (const p of stopsOf(s)) {
        const r = connect(stage, st, s.id, p);
        if (!r.route) continue;
        for (const o of stage.spaces.filter(o => o.id !== s.id && !st.used.includes(o.id))) for (const k of r.keys) if (idle[o.id].has(k)) out.add(`${k} ${s.id}:${p} の道と、待つ ${o.id}`);
        if (r.ok && !r.goal) go(r.next);
      }
  };
  go(begin(stage));
  return [...out];
}
