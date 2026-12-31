// 人物とドローン:カメラ空間を歩く人、主人公の歩き、ドローンの居場所と飛び方
import { isBend, isStair } from '../../rules/find.js';
import { stopsOf } from '../../data/find/sets.js';
import { DRONE, HERO_PACE, HOLD, HOLD_BEND, HOME, FAR, RANGE, T, rgb } from './config.js';
import { D, along, angleOf, bendPose, camAt, camOf, cellDirs, endEdge, fadeEdge, lengthOf, lookAt, looksOut, lookWindow, pathPoints, roadCam, roadWindow, tipped, toWorld, wallTip } from './space.js';
import { S, clamp, tween, mix, line, wrap, roadOf, spaceOf, poseOf } from './state.js';

// ---- カメラ空間の人 ----
// 空間 s を歩く人の道筋(空間の中。back・up は、手前の道と、先の道か階段の長さ)
export const spacePath = (s, { back, up }) => isBend(s) ? [[back + 1, 0.5, 0], [-0.5, 0.5, 0], [-0.5, s.side === 'L' ? 1 - up : up, 0]] : [[back + 1, 0.5, 0], [0, 0.5, 0], [-up, 0.5, isStair(s) ? up : 0]];
// 見えない所から入り、見えない所へ出る。今いる所(空間の中の x)の並び。映像と箱庭で同じ値を使う
//   箱庭の全体では、いつも1人だけ。回す画面では、「繋げる」で使う長さだけ間を空けて、次の人が続く。前の人が使う所を出ると、次の人がその始まりに着く
export function walkerXs() {
  const xs = [];
  for (let x = RANGE - (S.walk % S.gap); x > -RANGE; x -= S.gap) xs.push(x);
  return xs;
}
// いちばん真ん中に近い人
export const walkerX = () => walkerXs().reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a), RANGE);
// 人と人の間を変える。真ん中に近い人は、今いる所のまま
export function spread(gap) {
  S.walk = RANGE - walkerX();
  S.gap = gap;
}
export const walkers = (s, q, ext) => walkerXs().flatMap((x, i) => walker(s, q, ext, x, i));
function walker(s, q, ext, x, i) {
  const { back, up } = ext;
  if (x > back + 0.9 || -x > up - 0.1) return [];
  const a = along(spacePath(s, ext), back + 1 - x),
    p = toWorld(a.p, q),
    [c, n] = [Math.cos(q.ang * D), Math.sin(q.ang * D)],
    dir = [a.dir[0] * c - a.dir[1] * n, a.dir[0] * n + a.dir[1] * c],
    from = Math.min(RANGE, back + 0.9) - 1,
    to = Math.min(RANGE, up - 0.1) - 1,
    edge = x > 0 ? fadeEdge([from, 0.5], 1, 1, 0, q) : isBend(s) ? fadeEdge([1 - to, 0.5], -1, 1, 0, bendPose(s, q)) : fadeEdge([-to, 0.5], -1, 1, 0, q);
  return [S.P.person('other', { p, dir, stair: a.stair, look: lookAt(p, dir, [lookWindow(s, q)]) }, back + 1 - x, edge, 'w' + s.id + i)];
}

// ---- 主人公 ----
// 主人公が、道筋 pts を歩く。speed はマス/秒。cut を渡すと、終わりの cut マス手前で止まる
export async function walkHero(pts, speed, cut = 0) {
  const n = lengthOf(pts) - cut,
    h = S.hero,
    d0 = h.dist;
  h.walking = true;
  await tween(n / speed, k => Object.assign(h, { stair: undefined }, along(pts, n * k), { dist: d0 + n * k }), line);
  h.walking = false;
}
// 箱庭にある窓。門を重ねた窓は、もう無い
export const windows = () => {
  const all = [...S.placed, ...(S.moving ? [S.moving] : [])];
  return [...(all.some(m => m.r.by === 'match') ? [] : [S.stage.start, ...S.stage.fixed].map(roadWindow)), ...all.map(m => lookWindow(m.space, m))];
};
// 道 road の映像が止まる所。道の終わりから何マス手前か。最後のマスで曲がる道では、曲がってから少し歩いた所。窓の前では、窓の前で止まる
export const holdOf = road => (looksOut(road) ? 0 : cellDirs(road).at(-1).every((d, i, a) => d === a[0]) ? HOLD : HOLD_BEND);

// n 本目の映像ぶんの道のり [始まり, 止まる所]。S.legs を通して測る
function span(n) {
  let d = 0;
  for (const l of S.legs) {
    const len = lengthOf(l.pts),
      { road } = S.shots[l.n];
    if (l.n === n) return [d, d + (road ? len - holdOf(roadOf(road)) : Math.min(len, 1.6))]; // 空間の映像では、映っている間に止まる
    d += len;
  }
  return [d, d];
}
// 主人公が、n 本目の映像の始めから歩いて、終わりのコマで止まる。左の映像も、同じ動きを映す。still なら、止まった所から
export function act(n = S.shots.length - 1, still) {
  const [from, to] = span(n);
  S.see = n;
  S.lap = { d: still ? to : from, to };
}
export const acting = () => !!S.lap && S.lap.d < S.lap.to;
// 道筋を通して s マスの所と、その道筋の番号
function onLegs(s) {
  for (const [i, l] of S.legs.entries()) {
    const n = lengthOf(l.pts);
    if (s < n - 1e-6 || i === S.legs.length - 1) return { at: along(l.pts, Math.min(s, n)), i };
    s -= n;
  }
}
// 止まっている時も、歩く途中の姿勢のまま
function lapHero() {
  const { d } = S.lap,
    { at, i } = onLegs(d);
  return { ...at, tip: S.legs[i].tip, dist: d, walking: true, edge: endEdge(S.stage.start.end, false) };
}
// 箱庭にいる主人公。いつも1人だけ
export const heroes = () => (S.lap ? [lapHero()] : S.hero && !S.hero.gone ? [S.hero] : []);
export function stepLap(dt) {
  if (!S.lap) return;
  if (S.time < S.hiss) return; // 砂嵐の間は、始めの所で待つ
  S.lap.d = Math.min(S.lap.to, S.lap.d + dt * HERO_PACE);
  S.leg = onLegs(S.lap.d).i;
}
// 止まっている主人公を、演出で動かせるようにする。返すのは、今いる所から、今の道の終わりまでの道筋
export function takeHero() {
  const last = S.legs.at(-1).pts;
  act(S.shots.length - 1, true);
  S.hero = { gone: false, ...lapHero() };
  S.leg = S.legs.length;
  const from = lengthOf(last) - holdOf(roadOf(S.st.place));
  S.lap = null;
  let d = 0;
  const rest = [S.hero.p];
  for (let i = 1; i < last.length; i++) {
    d += Math.hypot(last[i][0] - last[i - 1][0], last[i][1] - last[i - 1][1]);
    if (d > from + 1e-6) rest.push(last[i]);
  }
  return rest;
}
export const newHero = (p, dir) => ({ p, dir, dist: 0, walking: false, gone: false, edge: endEdge(S.stage.start.end, false) });

// ---- ドローン ----(2体。左の映像を撮っている S.now(黒)と、動かせる S.dr(赤橙)。どちらも { p 場所, a 見る点から見た方角(度), t レンズの上下の傾き })
const PITCH = 0.06; // 傾きの刻み。立体は、傾きごとに作って取っておく
export function droneItems({ p, a, t = -0.35 }, color) {
  const d = S.P.drone(color, Math.round(t / PITCH) * PITCH),
    [hi, , lo] = DRONE[color].map(rgb),
    at = { off: [p[0], p[1], p[2] + Math.sin(S.time * 2 + (color === 'red' ? 0 : 2)) * 0.03], rot: [Math.cos(a * D), Math.sin(a * D)], texO: [0, 0, 0], lit: true };
  return [
    { mesh: d.body, ...at, hi, lo },
    { mesh: d.props[Math.floor(S.time * 40) % 6], part: true, ...at },
  ];
}
export const mixPose = (a, b, k) => ({ p: mix(a.p, b.p, k), a: a.a + wrap(b.a - a.a) * k, t: a.t + (b.t - a.t) * k });
// 場所 p から、点 to を見る姿勢
export function facing(p, to) {
  const v = p.map((n, i) => n - to[i]);
  return { p, a: Math.atan2(v[1], v[0]) / D, t: -Math.max(-1, Math.min(1, v[2] / Math.max(0.6, Math.hypot(v[0], v[1])))) };
}
// 映像の見ている所(箱庭での場所)。道なら、最後のマス
export function lookPoint(shot) {
  if (!shot.road) return tipped(shot.m.tip, toWorld([0, 0.5, 0.3], shot.m));
  const r = roadOf(shot.road),
    [x, y] = r.cells.at(-1);
  return tipped(wallTip(r), [x + 0.5, y + 0.5, r.z + 0.3]);
}
// 映像を撮る所。画面に収まるよう、本当のカメラより近くに描く。面のデータの cam.drone があれば、そこ
export function shotPose(shot) {
  const r = shot.road && roadOf(shot.road),
    c = r ? roadCam(r) : camOf(spaceOf(shot.space), shot.stop),
    [eye, target] = [c.eye, c.target].map(p => (r ? tipped(wallTip(r), [p[0], p[1], p[2] + r.z]) : tipped(shot.m.tip, toWorld(p, shot.m)))),
    p = mix(target, eye, r ? 0.6 : 0.4);
  if (c.drone) return facing([c.drone[0], c.drone[1], c.drone[2] + r.z], lookPoint(shot));
  if (r && !r.window) [p[0], p[2]] = [p[0] + 0.9, p[2] + 0.4]; // 歩く人にかぶらないよう、画面の右下へ寄せる
  return facing(p, lookPoint(shot));
}
// カメラ空間の上の、点とピンの足もと
export const spotOf = s => toWorld([0, 0.5, 1.25], poseOf(s));
const flat = ([x, y, z]) => [(x - y) * 0.866, (x + y) / 2 - z], // 箱庭の画面での位置(マス)
  apart = (a, b) => Math.hypot(...flat(a).map((v, i) => v - flat(b)[i]));
// 動かせるドローンが待つ所。どのカメラ空間からも離れた、箱庭の奥の端
export function restPose() {
  const open = S.stage.spaces.filter(s => !S.st.used.includes(s.id)).map(spotOf),
    far = p => Math.min(9, ...open.map(o => apart(p, o))),
    spots = [[1, -1, 2.2], [2.6, -1.8, 1.6], [-1.6, 0.8, 3], [3.4, -0.4, 1.4], [-1.4, 4.2, 1.5], [3.6, -3.6, 1.2]],
    p = spots.find(p => far(p) > T.near[1] + 0.3) || spots.sort((a, b) => far(b) - far(a))[0];
  return { p, a: 225, t: 0.5 };
}
// 空間 s を横から見る所。人物と印にかぶらない、右下
export function sidePose(s) {
  const o = spotOf(s),
    right = flat(o)[0] < 2.2;
  return facing(right ? [o[0] + 1.95, o[1] - 1.55, o[2] + 0.35] : [o[0] - 1.3, o[1] + 1.75, o[2] + 0.35], [o[0], o[1], o[2] - 0.9]);
}
// 回す画面での、今の向きのカメラ
export const camNow = s => (S.stop && S.mode === 'turn' ? camOf(s, S.stop) : camAt(s, S.stops, S.d));
export function shootPose(s, c = camNow(s), a = S.d) {
  const v = c.eye.map((e, i) => e - c.target[i]),
    l = Math.hypot(...v);
  return { p: toWorld(c.target.map((t, i) => t + (v[i] / l) * FAR), poseOf(s)), a, t: -v[2] / Math.hypot(v[0], v[1]) };
}
// 空間 s へ寄ったときの、最初の画角。面のデータの first。無ければ、全体の画面の向きに、いちばん近い
export const firstStop = s => s.first || stopsOf(s).map(k => ({ k, off: Math.abs(wrap(angleOf(s, k) - HOME)) })).sort((a, b) => a.off - b.off)[0].k;

// 決まった姿勢へ飛ぶ
export function fly(who, to, sec = T.zoom) {
  const from = S[who];
  if (who === 'dr') S.goal = null;
  return tween(sec, k => (S[who] = mixPose(from, to, k)), undefined, who);
}
export const flyTo = (to, sec) => fly('dr', to, sec);
// 押した所 p へ、速さ pace で向かわせる。着くまでの動きは、毎コマ stepDrone が作る
export function sendTo(p, pace = T.fly) {
  S.tweens = S.tweens.filter(t => t.key !== 'dr');
  S.goal = p;
  S.pace = pace;
}
// 毎コマ:押した所へ、行き過ぎずに寄る。動く間は進む向き、カメラ空間の近くではそちら、ほかで止まっていればこちらを向く。近さで、右の映像の砂嵐が晴れる
export function stepDrone(dt) {
  const d = S.dr,
    v = S.vel;
  if (S.goal) {
    const w = S.pace,
      p = [...d.p];
    const q = Math.exp(-w * dt); // 1コマの長さが変わっても、同じ動きになる式
    for (let i = 0; i < 3; i++) {
      const x = p[i] - S.goal[i],
        c = v[i] + w * x;
      p[i] = S.goal[i] + (x + c * dt) * q;
      v[i] = (v[i] - w * c * dt) * q;
    }
    d.p = p;
  }
  let best = null;
  for (const s of S.stage.spaces) {
    if (S.st.used.includes(s.id)) continue;
    const n = apart(d.p, spotOf(s));
    if (!best || n < best.n) best = { s, n };
  }
  const k = best ? clamp((T.near[1] - best.n) / (T.near[1] - T.near[0])) : 0;
  S.sig = k;
  const aim = k > (S.aim ? 0.42 : 0.5) ? best.s.id : null; // 境目で、点いたり消えたりしない
  if (aim && aim !== S.aim) S.aimAt = S.time; // 信号を流し始める時
  S.aim = aim;
  S.close = k > 0 ? best.s.id : null;
  const speed = Math.hypot(v[0], v[1]);
  let want = { a: 225, t: 0.5 };
  if (S.aim) {
    const o = spotOf(best.s);
    want = facing(d.p, [o[0], o[1], o[2] - 0.9]);
  } else if (S.goal && speed > 0.5) want = { a: Math.atan2(-v[1], -v[0]) / D, t: -0.2 };
  const e = 1 - Math.exp(-9 * dt);
  S.dr = { p: d.p, a: d.a + wrap(want.a - d.a) * e, t: d.t + (want.t - d.t) * e };
}
