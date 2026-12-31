// 映像:箱庭と同じ立体を、映像のカメラから撮って、2つの枠に映す(白黒。0060)
import { snow } from '../snow.js';
import { HISS, PACE, RANGE, SNOWK, STUB } from './config.js';
import { coreItems, extItems, roadItems, ruinedWalls } from './garden.js';
import { lookOf } from './parts.js';
import { camNow, firstStop, heroes, spacePath, spread, walkerX, walkerXs } from './people.js';
import { ANG, D, along, bendPose, camOf, cellDirs, endEdge, endPoint, fadeEdge, lengthOf, lookAt, looksOut, lookWindow, pathPoints, roadCam, roadWindow, toLocal, videoVP } from './space.js';
import { HEAD, formOf, isBend } from '../../rules/find.js';
import { S, Z, clamp, cvL, cvR, glc, grain, roadOf, spaceOf } from './state.js';

const LONG = { back: 5, up: 4 }, // 映像では、道も階段も、映る先まで続いている
  WHITE = [1.7, RANGE - 1.7], // 撮った空間の映像で、道が白へ溶ける [始まる所, 長さ]。人物が行き来する端で、溶けきる
  GATE = { frame: LONG.back - 0.5, circle: LONG.back + 0.5 }; // 重ねる映像で、窓や丸の前の人と同じ所に立つ道のり。窓は、道の隣のマスに立つので、1マス手前

// 盤面の道の映像。前の道は、白へ溶ける。先の道は、1マス延びて白へ溶ける(箱庭の崩れた端は、映さない)
function roadScene(id) {
  const { P } = S,
    r = roadOf(id),
    goal = r.id === 'goal',
    dirs = cellDirs(r),
    pts = pathPoints(r).map(p => [p[0], p[1], 0]),
    a = pts[0],
    b = pts.at(-1),
    last = dirs.at(-1)[1],
    hi = HEAD[r.in].map(v => -v),
    ho = HEAD[last],
    e0 = [a[0], a[1], hi[0] / 2, hi[1] / 2],
    e1 = [b[0], b[1], ho[0] / STUB, ho[1] / STUB],
    more = (c, h, dir, edge, n) => Array.from({ length: n }, (_, i) => i + 1).flatMap(i => P.pose(P.road(i), [0, 0], { at: [c[0] + h[0] * i, c[1] + h[1] * i, 0], ang: ANG[dir] }, { edge })),
    items = [...roadItems({ ...r, wall: undefined }, 0), ...ruinedWalls({ ...r, z: 0 })]; // 映像では、壁の上の道も、ふつうの床に見える
  if (r === S.stage.start) items.push(...P.end(false, r.in, r.end, 0, endEdge(r.end, false)));
  else items.push(...more(r.cells[0], hi, r.in, e0, 2));
  if (goal) items.push(...P.end(true, r.out || r.in, r.end, 0, endEdge(r.end, true)));
  else if (r.ruin) items.push(...more(r.cells.at(-1), ho, last, undefined, 3)); // 丸の中を、道が横切って見える
  else items.push(...more(r.cells.at(-1), ho, last, e1, STUB));
  const path = [
    [a[0] + hi[0] * 2, a[1] + hi[1] * 2, 0],
    ...pts,
    ...(goal ? [0, 0.75, 3.375].map(n => endPoint(r.end, 0, true, n)) : [[b[0] + ho[0] * STUB, b[1] + ho[1] * STUB, 0]]),
  ];
  // 人物の薄れ方。溶けている道の上にいる間だけ
  const past = (p, q, h) => (p[0] - q[0]) * h[0] + (p[1] - q[1]) * h[1] > 0.05,
    edgeOf = p => {
      if (goal) return endEdge(r.end, true);
      return past(p, a, hi) && r !== S.stage.start ? e0 : past(p, b, ho) ? e1 : undefined;
    },
    stop = looksOut(r) ? 2 + lengthOf(pathPoints(r, true)) : null; // 窓の前。次の映像へ切り替わる所
  return { items, path, cam: roadCam(r), stop, windows: [roadWindow(r)], edgeOf, local: h => ({ p: [h.p[0], h.p[1], h.p[2] - r.z], dir: h.dir }) };
}
// 撮った空間の映像
function spaceScene({ space, stop, cam, m }) {
  const s = spaceOf(space),
    q = { at: [0, 0, 0], ang: 0 },
    ends = [fadeEdge([WHITE[0], 0.5], 1, WHITE[1], 0, q), isBend(s) ? fadeEdge([1 - WHITE[0], 0.5], -1, WHITE[1], 0, bendPose(s, q)) : fadeEdge([-WHITE[0], 0.5], -1, WHITE[1], 0, q)]; // 道も人物も、同じ所で白へ溶ける
  return {
    items: [...coreItems(s, q), ...extItems(s, q, { ...LONG, up: 1 }).map(it => ({ ...it, edge: ends[0] })), ...extItems(s, q, { ...LONG, back: 0 }).map(it => ({ ...it, edge: ends[1] }))],
    path: spacePath(s, LONG),
    cam: cam || camOf(s, stop),
    windows: [lookWindow(s, q)],
    edgeOf: p => ends[p[0] > 0 ? 0 : 1],
    local: h => {
      const [c, n] = [Math.cos(m.ang * D), Math.sin(m.ang * D)];
      return { p: toLocal(h.p, m), dir: [h.dir[0] * c + h.dir[1] * n, -h.dir[0] * n + h.dir[1] * c] };
    },
  };
}
const sceneOf = shot => (shot.road ? roadScene(shot.road) : spaceScene(shot));

// 映像に人物が映っている間の、道のり [入ってくる所, 出ていく所]
function seen({ path, cam, stop }) {
  const vp = videoVP(cam),
    on = [];
  for (let d = 0; d < lengthOf(path); d += 0.1) {
    const [x, y, z] = along(path, d).p,
      q = [0, 1, 3].map(r => vp[r] * x + vp[4 + r] * y + vp[8 + r] * (z + 0.4) + vp[12 + r]);
    if (q[2] > 0 && Math.abs(q[0] / q[2]) < 1.12 && Math.abs(q[1] / q[2]) < 1.2) on.push(d);
  }
  return on.length ? [on[0], stop ?? on.at(-1)] : [0, stop ?? lengthOf(path)];
}

// 「繋げる」で流す所 [始まり, 終わり](道のり)。'in' は、人物が見えている所を通り抜けきる少し前まで
function walkOf(sc, who) {
  const [first, end] = seen(sc);
  if (who === 'out') return [Math.max(first, end - 1.6), end];
  if (who === 'gate') return [GATE[S.st.cur.match.shape], end];
  const from = Math.max(first, LONG.back + 1 - RANGE + 0.6);
  return [from, Math.min(from + 3.8, end - 0.3)];
}
// 撮った空間の映像で、流す所。窓と重なる門なら、窓の前の人と同じ所から
export const clipOf = ({ space, stop }) => (S.st.cur.match && formOf(spaceOf(space), stop).match === S.st.cur.match.shape ? 'gate' : 'in');
// 回す画面で、画角に止まった時:使う所を決め、使う長さだけ間を空けて、次の人が続くようにする
export function setClip(space, stop) {
  const shot = { space, stop };
  S.clip = walkOf(sceneOf(shot), clipOf(shot));
  spread(S.clip[1] - S.clip[0]);
}
// その長さ(秒)。いつもの映像と同じ速さで歩く。急がせない
export function clipSec(shot, who) {
  const [a, b] = walkOf(sceneOf(shot), who);
  return (b - a) / PACE;
}

// 砂嵐
const veil = document.createElement('canvas');
function noise(c, n, now) {
  c.fillStyle = '#dcd9e2';
  c.fillRect(0, 0, n, n);
  snow(c, 0, 0, n, n, SNOWK, now);
}

// shot を撮って、枠 cv に映す。clear 写り具合(下がるほど砂嵐)。who:'hero' 箱庭の主人公をそのまま映す / 'out' 出ていく所、'in' 通り抜ける所を k の割合で / 'gate' 門の前に立つ所から
//   ranged なら、「繋げる」で使う所の終わりから始めへ戻る時に、短い砂嵐を挟む
function film(cv, shot, now, { clear = 1, who, k = 0, ranged } = {}) {
  const n = Z.vid,
    { P } = S;
  if (cv.width !== n) cv.width = cv.height = n;
  const c = cv.getContext('2d');
  c.globalAlpha = 1;
  if (!shot) return noise(c, n, now);
  const sc = sceneOf(shot),
    people = [],
    put = (h, dist, slot) => people.push(P.person('hero', { ...h, look: lookAt(h.p, h.dir, sc.windows) }, dist, sc.edgeOf(h.p), slot)),
    walk = (d, slot) => {
      const a = along(sc.path, d);
      put(a, d < lengthOf(sc.path) - 0.01 ? d : null, slot);
    },
    [from, to] = who && who !== 'hero' ? walkOf(sc, who) : [];
  if (who === 'hero') {
    heroes().forEach((h, i) => put({ ...sc.local(h), stair: h.stair }, h.walking ? h.dist : null, 'v' + i));
  } else if (who) {
    walk(from + (to - from) * k, 'v');
  } else {
    // 箱庭のカメラ空間を歩いている人と、同じ所。回す画面では、使う所にいる人だけを映す
    const at = x => LONG.back + 1 - x,
      [a, b] = S.clip || [],
      now = S.clip && walkerXs().map(at).find(d => d >= a && d <= b),
      d = now ?? at(walkerX());
    walk(d, 'v' + cv.id);
    if (ranged) clear = Math.min(clear, now == null ? 0 : clamp(Math.min((d - a) / 0.3, (b - d) / 0.12)));
  }
  S.R.draw([...sc.items, ...people], { vp: videoVP(sc.cam), viewport: [0, 0, n, n], clear: [1, 1, 1, 1], look: lookOf(true) });
  c.drawImage(glc, 0, glc.height - n, n, n, 0, 0, n, n);
  if (clear < 0.98) {
    if (veil.width !== n) veil.width = veil.height = n;
    noise(veil.getContext('2d'), n, now);
    c.globalAlpha = 1 - clear;
    c.drawImage(veil, 0, 0);
    c.globalAlpha = 1;
  }
  grain(c, 0, 0, n, n);
}

let turn = 0,
  last = 0;
// 2つの枠を交代で、毎秒12コマずつ撮る
export function drawVideos(now) {
  if (now - last < 1000 / 24) return;
  last = now;
  const fx = S.fx && S.fx.g,
    left = S.shots[S.see];
  if (fx === 'a') return film(cvL, left, now, { who: 'out', k: S.fx.k });
  if (fx === 'lap') return turn++ & 1 ? film(cvL, left, now, { who: 'out', k: 1 }) : film(cvR, S.recv, now, { who: 'gate' });
  if (fx === 'b') return film(cvR, S.recv, now, { who: clipOf(S.recv), k: S.fx.k });
  // 空間が崩れ、道が生えている間。映像は、終わりのコマで止まっている
  if (fx === 'grow') return;
  if (fx === 'ruin') return film(cvR, S.recv, now, { who: clipOf(S.recv), k: 1 });
  if (S.solo || turn++ & 1) return film(cvL, left, now, { who: 'hero', clear: clamp((S.time - S.hiss) / HISS[1]) });
  if (S.mode === 'turn') return film(cvR, { space: S.open, stop: S.stop, cam: camNow(spaceOf(S.open)) }, now, { clear: S.stop ? 1 : S.clear, ranged: S.stop });
  if (S.end) return;
  // 近づいていく間は、最初の画角。箱庭の画面では、動かせるドローンが近いほど砂嵐が晴れ、晴れきっても薄く残る
  const id = S.open || S.close;
  film(cvR, id && !S.fx ? { space: id, stop: (S.open && S.stop) || firstStop(spaceOf(id)) } : null, now, { clear: S.open ? 0.72 + 0.28 * S.zoom : 0.72 * S.sig });
}
