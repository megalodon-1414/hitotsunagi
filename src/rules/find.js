// 「撮る場所を探す → 繋ぐ」の決まりの計算(画面なし)。面のデータは src/data/find/、撮る場所の型は src/data/find/sets.js(0063)
//   道は、受け皿(盤面の道の入口)に届くか、支柱の真上に来るか、箱庭の端に着くまで伸びる。支えに届いた橋は立ち、届かない橋は先から落ちる(0065)
//   ほかの物に当たる配置は作らない(tools/check/find.mjs が見つける)
//   平らな箱庭:立体のマス (x, y, z) は、画面では (x-z, y-z) のマスに見える。ふさがっているかは、この見た目のマスで決める(0014・0015)
import { SETS, stopsOf } from '../data/find/sets.js';

export const N = 5; // 箱庭の大きさ(六角形)
export const HEAD = { x: [-1, 0], y: [0, -1], X: [1, 0], Y: [0, 1] };
// 曲がる空間:向き dir から、塔(side)と反対の側へ曲がった後の向き
const TURN = { xR: 'y', yR: 'X', XR: 'Y', YR: 'x', xL: 'Y', YL: 'X', XL: 'y', yL: 'x' };
export const turned = (dir, side) => TURN[dir + (side === 'L' ? 'R' : 'L')];
const key = (a, b) => a + ',' + b;
export const inBox = ([a, b]) => Math.abs(a) <= N && Math.abs(b) <= N && Math.abs(a - b) <= N;
export const flatOf = ([x, y, z = 0]) => [x - z, y - z];
const flatKey = c => key(...flatOf(c));
const other = lr => (lr === 'L' ? 'R' : 'L');
export const step = ([x, y, z = 0], dir, n = 1) => [x + HEAD[dir][0] * n, y + HEAD[dir][1] * n, z];
export const isStair = space => SETS[space.set].ahead === 'stair';
export const isBend = space => SETS[space.set].ahead === 'bend';
export const hasTower = space => isStair(space) || isBend(space);

// 止まる画角 → 映像での歩く向きと、想像される続き。match・meet は、形の重なりと、見返し
export function formOf(space, stop) {
  const { flip, up, match, meet, bend } = SETS[space.set].stops[stop];
  return { lr: flip ? other(space.side) : space.side, up, match, meet, bend };
}

// 空間 space を、入口 at、歩く向き dir で置いたときの、カメラが撮る2マスと、塔のマス。塔は、side が 'L' なら進む向きの左手前(+y / -x)、'R' ならその反対
export function camCells(space, at = [...space.at, 0], dir = space.dir) {
  const next = step(at, dir);
  if (!hasTower(space)) return { entry: at, next };
  const s = space.side === 'L' ? 1 : -1,
    h = HEAD[dir],
    t = [h[1] * s, -h[0] * s];
  return { entry: at, next, tower: [next[0] + t[0], next[1] + t[1], next[2]] };
}
const camKeys = space => Object.values(camCells(space)).map(flatKey);

// 上り階段1マス(下の端の高さ z)が、見た目で占める2マス
export const stairFlat = c => {
  const [a, b] = flatOf(c);
  return [[a, b], [a - 1, b - 1]];
};
// 壁の面の上のマス(0066)。壁は y = wall に立ち、壁の中のマス (x, j) は、高さ -j-1 から -j にある。見た目では、2つのマスに半分ずつかかる
//   壁の中でも、マスは整数のまま。床と同じ計算で道を伸ばせる
const wallFlat = ([x, j], wall) => [[x + j, wall + j], [x + j + 1, wall + j]];
const flatsOf = ({ at, up, wall }) => (wall != null ? wallFlat(at, wall) : up ? stairFlat(at) : [flatOf(at)]);

// 盤面に最初からある道:スタート、途中の道(fixed)、ゴール。どれも、最初のマスの入口が受け皿
const roadKeys = p => p.cells.flatMap(([x, y]) => flatsOf({ at: [x, y, p.z], wall: p.wall })).map(c => key(...c));
export const targets = stage => [
  ...stage.fixed.map(f => ({ ...f, to: 'fixed' })),
  { ...stage.goal, id: 'goal', to: 'goal' },
];
const fixedKeys = stage =>
  new Set([
    ...roadKeys(stage.start),
    key(...stage.start.end),
    ...targets(stage).flatMap(roadKeys),
    ...roadKeys({ ...stage.goal, cells: [stage.goal.end] }),
  ]);
// 盤面の道の端から、1マスだけ延びて消える道。受け皿の手前と、道の先。窓で行き止まりの道には、先が無い(崩れた壁の間の道には、ある)
export const stubs = stage => [
  ...[stage.start, ...stage.fixed].filter(r => !r.exit.match || r.ruin).map(r => ({ of: r.id || 'start', side: 'out', dir: r.out || r.in, at: step([...r.cells.at(-1), r.z], r.out || r.in) })),
  ...targets(stage).map(t => ({ of: t.id, side: 'in', dir: t.in, wall: t.wall, at: step([...t.cells[0], t.z], t.in, -1) })),
];

// 支柱:向きも高さも決まっていない、橋の足(0065)。最初に真上を通った橋を、その高さまで伸びて支える。1本は1度だけ使える
//   支えた所は、1マスの道になる。向きは、着いた橋のまま。lr は、その道のカメラに映る主人公の向き
const pierRoad = (p, dir, z) => ({ id: p.id, pier: true, to: 'pier', cells: [p.at], in: dir, z, exit: { at: step([...p.at, z], dir), dir, lr: dir === 'x' || dir === 'Y' ? 'L' : 'R' } });
export const pierStub = j => ({ of: j.id, side: 'out', dir: j.in, at: j.exit.at }); // 使った支柱の、道の先
const pierKeys = stage => (stage.piers || []).map(p => key(...p.at));

// at から dir へ、平らな道か上り階段を(wall があれば、その壁の面の上で)、ふさがるまで伸ばす。盤面の道の入口に、同じ高さ・同じ向きで着いたら、そこへ乗る。支柱の真上に来たら、そこで支えられる
function extend(at, dir, up, stop, joins = [], piers = [], wall) {
  const route = [];
  let c = [...at];
  for (;;) {
    const j = joins.find(t => t.in === dir && t.wall === wall && t.cells[0][0] === c[0] && t.cells[0][1] === c[1] && t.z === c[2]);
    if (j) return { route, join: j };
    const p = route.length && piers.find(p => p.at[0] === c[0] && p.at[1] === c[1]); // 最初のマスは、数えない
    if (p) return { route, join: pierRoad(p, dir, c[2]) };
    const why = flatsOf({ at: c, up, wall }).map(stop).find(Boolean);
    if (why) return { route, why };
    route.push({ at: [...c], dir, up, wall });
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
      const c = step(next, isBend(space) ? turned(space.dir, space.side) : space.dir, n);
      return isStair(space) ? stairFlat([c[0], c[1], n]) : [flatOf(c)];
    };
  let back = 0,
    up = 1;
  while (back < max && !hit(flatOf(step(entry, space.dir, -back - 1)))) back++;
  while (up < max && !ahead(up).some(hit)) up++;
  return { back, up };
}

export const begin = stage => ({ cur: stage.start.exit, used: [], piers: [], taken: new Set(), place: 'start' });

// 空間 id を、画角 stop で繋ぐ。返すもの:
//   ok 受け皿に届いたか/by 繋がり方('walk' 動き、'match' 窓に門を重ねる、'gaze' 見返した人へ移る)
//   off 形が重ならない(何も置かない)/mirror 映像の左右が逆(向き合って歩いてくる)
//   wall 起こした壁の面(重力の向きが変わる)/entry 置く場所/route 伸びた道/why 止まった理由/join 乗った道/next 次の状態
export function connect(stage, st, id, stopName) {
  const space = stage.spaces.find(s => s.id === id),
    f = formOf(space, stopName),
    { dir, lr, match, gaze, wall } = st.cur;
  let { at } = st.cur,
    by = 'walk';
  if (match) {
    if (f.match !== match) return { ok: false, off: true, entry: at, dir };
    by = 'match';
  } else if (gaze && f.meet) {
    at = step(gaze.at, gaze.dir, gaze.gap + 1);
    by = 'gaze';
  } else if (f.lr !== lr) return { ok: false, mirror: true, by, entry: at, dir, up: f.up };
  const piers = (stage.piers || []).filter(p => !st.piers.includes(p.id)),
    fix = fixedKeys(stage),
    owner = new Map(stage.spaces.filter(s => s.id !== id && !st.used.includes(s.id)).flatMap(s => camKeys(s).map(k => [k, s.id]))),
    own = by === 'match' && wall == null ? flatKey(at) : null, // 窓のマスは、門が上書きする
    stop = c => {
      const k = key(...c);
      if (!inBox(c)) return 'edge';
      if (k === own) return null;
      return fix.has(k) || st.taken.has(k) ? 'road' : owner.has(k) ? 'space:' + owner.get(k) : null;
    };
  const cam = camCells(space, at, dir),
    bad = [cam.entry, cam.tower].filter(Boolean).flatMap(at => flatsOf({ at, wall })).map(stop).find(Boolean);
  if (bad) return { ok: false, blocked: bad };
  let r;
  if (f.bend) {
    // 角のマスで曲がってから、伸びる
    const d2 = turned(dir, space.side),
      why = stop(flatOf(cam.next));
    if (why) return { ok: false, blocked: why };
    r = extend(step(cam.next, d2), d2, false, stop, targets(stage), piers);
    r.route.unshift({ at: cam.next, dir, out: d2, up: false });
  } else r = extend(cam.next, dir, f.up, stop, targets(stage), wall == null ? piers : [], wall);
  const keys = [...flatsOf({ at, wall }), ...r.route.flatMap(flatsOf)].map(c => key(...c)),
    out = { by, wall, entry: at, dir, side: space.side, up: f.up, bend: f.bend, route: r.route, why: r.why, join: r.join, keys };
  if (!r.join) return { ...out, ok: false };
  if (r.join.pier) keys.push(flatKey([...r.join.cells[0], r.join.z]));
  return {
    ...out,
    ok: true,
    goal: r.join.to === 'goal',
    next: { cur: r.join.exit, used: [...st.used, id], taken: new Set([...st.taken, ...keys]), place: r.join.id, piers: r.join.pier ? [...st.piers, r.join.id] : st.piers },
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
      return (r.why === 'edge' ? '支えが無くて落ちる ' : 'ほかの物に当たる ' + r.why + ' ') + r.route.length + 'マス';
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
export function overlaps(stage, reach = stage.reach ? Math.max(...Object.values(stage.reach)) : 3) {
  const seen = new Map([...fixedKeys(stage), ...pierKeys(stage)].map(k => [k, '盤面の道'])),
    stub = new Set(stubs(stage).flatMap(s => flatsOf(s).map(c => key(...c)))),
    out = new Set(),
    idle = {};
  for (const s of stage.spaces) {
    const { entry, next, tower } = camCells(s),
      high = tower || (s.set === 'plain' ? null : entry),
      cells = [flatOf(entry), flatOf(next)],
      shown = 2; // 消えていく道と比べる長さ。その先の薄い延長は、重なってもよい
    if (high) cells.push([high[0], high[1]], [high[0] - 1, high[1] - 1]);
    const back = i => (i > (stage.reach?.back ?? reach) ? [] : [flatOf(step(entry, s.dir, -i))]),
      ahead = i => {
        const c = step(next, isBend(s) ? turned(s.dir, s.side) : s.dir, i);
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
