// 人物とドローン:空間を行き来する人、主人公の歩き、ドローンの居場所と飛び方
import { HEAD, isStair } from '../../rules/find.js';
import { stopsOf } from '../../data/find/sets.js';
import { CROWD, DROP, GAP, HERO_PACE, PACE, HOME, FAR, STUB, T } from './config.js';
import { D, along, angleOf, camAt, camOf, endEdge, fadeEdge, lengthOf, lookAt, lookWindow, pathPoints, roadWindow, toWorld } from './space.js';
import { S, tween, mix, line, wrap, roadOf, spaceOf, poseOf } from './state.js';

// ---- 人物 ----
// 空間 s を行き来する人の道筋(空間の中。back・up は、手前の道と、先の道か階段の長さ)
export const spacePath = (s, { back, up }) => [[back + 1, 0.5, 0], [0, 0.5, 0], [-up, 0.5, isStair(s) ? up : 0]];
// 見えない所から入り、見えない所へ出ていく。間隔は GAP。返すのは、描く人物の一覧
export function walkers(s, q, ext) {
  const { back, up, pale = 0 } = ext,
    pts = spacePath(s, ext),
    windows = [lookWindow(s, q)],
    len = back + 1 + up,
    list = [],
    eb = fadeEdge([1, 0.5], 1, back, pale, q),
    eu = fadeEdge([-1, 0.5], -1, up - 1, pale, q);
  for (let d = (S.time * PACE) % GAP, i = 0; d < len - 0.15; d += GAP, i++) {
    if (d < 0.15) continue;
    const a = along(pts, d),
      x = a.p[0],
      p = toWorld(a.p, q),
      dir = [-Math.cos(q.ang * D), -Math.sin(q.ang * D)];
    list.push(S.P.person('other', { p, dir, stair: a.stair, look: lookAt(p, dir, windows) }, d, (x > 1 ? eb : x < -1 && eu) || undefined, `w${s.id}${i}`));
  }
  return list;
}
// 主人公が、道筋 pts を歩く。speed はマス/秒
export async function walkHero(pts, speed) {
  const n = lengthOf(pts),
    h = S.hero,
    d0 = h.dist;
  h.walking = true;
  await tween(n / speed, k => Object.assign(h, along(pts, n * k), { stair: along(pts, n * k).stair, dist: d0 + n * k }), line);
  h.walking = false;
}
// 箱庭にある窓。門を重ねた窓は、もう無い
export const windows = () => {
  const all = [...S.placed, ...(S.moving ? [S.moving] : [])];
  return [...(all.some(m => m.r.by === 'match') ? [] : [roadWindow(S.stage.start)]), ...all.map(m => lookWindow(m.space, m))];
};

// 繰り返し:主人公が、スタートから道の先まで歩いて、消えていく道の先で落ちる。間隔を空けて、次の主人公が来る
//   窓で行き止まりの道では、1人が窓の前で立ち止まる
function lapLegs() {
  const road = roadOf(S.st.place),
    end = S.legs.at(-1).pts.at(-1);
  if (road.exit.match) return { legs: S.legs, stand: true };
  const h = HEAD[road.out || road.in],
    edge = pathPoints(road).at(-1);
  return { legs: [...S.legs, { pts: [end, edge, edge.map((v, i) => v + (h[i] || 0) * STUB)] }] };
}
// atEnd なら、いちばん先の人が、今の道の終わりにいる所から始める
export function startLap(atEnd) {
  const { legs, stand } = lapLegs(),
    len = l => l.reduce((n, x) => n + lengthOf(x.pts), 0);
  S.lap = { legs, stand, total: len(legs), d: atEnd ? len(S.legs) : 0 };
  S.leg = S.legs.length;
}
// 道筋 legs の、始めから s マスの所
function onLegs(legs, s) {
  for (const l of legs) {
    const n = lengthOf(l.pts);
    if (s <= n || l === legs.at(-1)) return along(l.pts, Math.min(s, n));
    s -= n;
  }
}
function lapHeroes() {
  const { legs, stand, total, d } = S.lap,
    edge = endEdge(S.stage.start.end, false),
    list = [];
  if (stand) return [{ ...onLegs(legs, d), dist: d, walking: d < total, edge }];
  for (let s = d % CROWD; s <= Math.min(d, total + DROP * HERO_PACE); s += CROWD) {
    const a = onLegs(legs, s),
      t = Math.max(0, s - total) / HERO_PACE;
    if (t) {
      const far = Math.min(t, 0.7) * 1.1,
        fall = Math.max(0, t - 0.3),
        w = Math.atan2(a.dir[1], a.dir[0]) + fall * fall * 5;
      a.p = [a.p[0] + a.dir[0] * far, a.p[1] + a.dir[1] * far, a.p[2] + Math.sin(Math.min(1, t / 0.36) * Math.PI) * 0.22 - 6 * fall * fall];
      a.dir = [Math.cos(w), Math.sin(w)];
    }
    list.push({ ...a, dist: s, walking: true, edge });
  }
  return list;
}
// 箱庭にいる主人公
export const heroes = () => (S.lap ? lapHeroes() : S.hero && !S.hero.gone ? [S.hero] : []);
export function stepLap(dt) {
  if (S.lap) S.lap.d += dt * HERO_PACE;
}
// 繰り返しをやめ、sec 秒後にちょうど今の道の終わりに着く1人だけを歩かせる
export function lastWalk(sec) {
  const total = S.legs.reduce((n, l) => n + lengthOf(l.pts), 0),
    from = Math.max(0, total - sec * HERO_PACE);
  S.lap = null;
  S.leg = S.legs.length;
  S.hero = newHero(S.legs[0].pts[0], [-Math.SQRT1_2, -Math.SQRT1_2]);
  S.hero.walking = true;
  return tween((total - from) / HERO_PACE, k => {
    const s = from + (total - from) * k;
    Object.assign(S.hero, { stair: undefined }, onLegs(S.legs, s), { dist: s });
    if (k === 1) S.hero.walking = false;
  }, line);
}
export const newHero = (p, dir) => ({ p, dir, dist: 0, walking: false, gone: false, edge: endEdge(S.stage.start.end, false) });

// ---- ドローン ----(2体。今を撮る S.now と、次を撮る S.dr。どちらも { p 場所, a 見る点から見た方角(度) })
export function droneItems({ p, a }) {
  const d = S.P.drone(),
    z = p[2] + Math.sin(S.time * 2) * 0.04,
    w = S.time * 24;
  return [
    { mesh: d.body, off: [p[0], p[1], z], rot: [Math.cos(a * D), Math.sin(a * D)], texO: [0, 0, 0] },
    { mesh: d.prop, part: true, off: [p[0], p[1], z + d.hub[2]], rot: [Math.cos(w), Math.sin(w)], texO: [0, 0, 0] },
  ];
}
export const mixPose = (a, b, k) => ({ p: mix(a.p, b.p, k), a: a.a + wrap(b.a - a.a) * k });
// 映像を撮る所。画面に収まるよう、本当のカメラより近くに描く
export function shotPose(shot) {
  const r = shot.road && roadOf(shot.road),
    c = r ? r.cam : camOf(spaceOf(shot.space), shot.stop),
    [eye, target] = [c.eye, c.target].map(p => (r ? [p[0], p[1], p[2] + r.z] : toWorld(p, shot.m)));
  const p = mix(target, eye, r ? 0.6 : 0.4);
  if (r && !r.window) [p[0], p[2]] = [p[0] + 0.9, p[2] + 0.4]; // 歩く人にかぶらないよう、画面の右下へ寄せる
  return { p, a: Math.atan2(eye[1] - target[1], eye[0] - target[0]) / D };
}
// 次を撮るドローンは、撮る場所が決まるまで、画面の真ん中で待つ
export const restPose = () => ({ p: [1.4, 1.6, 1.75], a: HOME });
export const sidePose = at => ({ p: [at[0] + 0.5 + Math.cos(HOME * D) * 1.2, at[1] + 0.5 + Math.sin(HOME * D) * 1.2, (at[2] || 0) + 1.3], a: HOME });
// 回す画面での、今の向きのカメラ
export const camNow = s => (S.stop && S.mode === 'turn' ? camOf(s, S.stop) : camAt(s, S.stops, S.d));
export function shootPose(s, c = camNow(s), a = S.d) {
  const v = c.eye.map((e, i) => e - c.target[i]),
    l = Math.hypot(...v);
  return { p: toWorld(c.target.map((t, i) => t + (v[i] / l) * FAR), poseOf(s)), a };
}
// 空間 s を、いつもの向きから撮るカメラと、そのときのドローンの居場所
export const aimCam = s => camAt(s, stopsOf(s).map(k => ({ k, d: angleOf(s, k) })), HOME);
export const aimPose = s => shootPose(s, aimCam(s), HOME);
export function fly(who, to, sec = T.zoom) {
  const from = S[who];
  return tween(sec, k => {
    S[who] = mixPose(from, to, k);
    S[who].p[2] += Math.sin(k * Math.PI) * 0.5;
  }, undefined, who);
}
export const flyTo = (to, sec) => fly('dr', to, sec);
