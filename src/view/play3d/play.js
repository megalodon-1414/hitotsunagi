// 遊びの流れ:面を始める、映像を見返す、巻き戻す、クリア
import { begin } from '../../rules/find.js';
import { FX, HERO_PACE, HISS } from './config.js';
import { measure, refresh } from './garden.js';
import { speed, boxes } from './join.js';
import { ui } from './panel.js';
import { act, fly, newHero, restPose, sendTo, shotPose, sidePose, walkHero } from './people.js';
import { leave } from './turn.js';
import { endEdge, endPoint, pathPoints, STAIR } from './space.js';
import { S, line, spaceOf, tween, wholeView } from './state.js';

export function load(name, stage) {
  Object.assign(S, { name, stage, tweens: [], mode: 'whole', st: begin(stage), history: [], placed: [], ext: {}, fails: 0, retry: null, shots: [{ road: 'start' }], see: 0, recv: null, follow: false, open: null, focus: false, stop: null, ghost: null, zoom: 0, moving: null, hidden: null, ruin: null, shed: {}, rise: null, hero: null, extra: null, stay: [], lap: null, solo: null, hiss: -9, aim: null, close: null, sig: 0, goal: null, vel: [0, 0, 0], dim: 0, beam: null, end: false, gone: false, fx: null, spark: null });
  refresh();
  S.view = wholeView();
  measure();
  // 主人公は、画面の外の下から階段を上ってきて、最初の道を歩き、次の映像へ繋がる所で止まる(0059)
  const { start } = stage,
    pts = [endPoint(start.end, start.z, false, STAIR), endPoint(start.end, start.z, false, 0.75), endPoint(start.end, start.z, false, 0), ...pathPoints(start, true)];
  S.legs = [{ n: 0, pts }];
  S.now = shotPose(S.shots[0]);
  S.dr = restPose();
  act();
  boxes();
  ui();
}

// 動かせるドローンを、空間 id の横へ飛ばす(空間には、はりつかない)
export const aim = id => sendTo(sidePose(spaceOf(id)).p);

// n 本目の映像を、始めから見る。箱庭の主人公も、同じ所を歩き直す。左のドローンは、それを撮った所へ飛ぶ
export function see(n, still) {
  if (n !== S.see) fly('now', shotPose(S.shots[n]));
  act(n, still);
  if (!still) S.hiss = S.time + HISS[0]; // 始めから見る時は、砂嵐を1度挟む
  ui();
}

// 回す画面では全体へ戻る。全体の画面では、1手巻き戻す
export async function back() {
  if (S.mode === 'whole') return undo();
  if (S.mode !== 'turn') return;
  S.retry = null;
  await leave();
  S.mode = 'whole';
  ui();
}
function undo() {
  const h = S.history.pop();
  if (!h) return;
  S.tweens = [];
  Object.assign(S, { st: h.st, placed: h.placed, shots: h.shots, legs: h.legs, stay: h.stay, now: shotPose(h.shots.at(-1)), goal: null, vel: [0, 0, 0], retry: null });
  S.dr = restPose();
  refresh();
  act(S.shots.length - 1, true);
  measure();
  ui();
}

// ゴールに着いた:枠が重なり、スタートからゴールまで、これまでの映像が順に流れる。押している間は、早送り。通り過ぎたら、ドローンは上へ飛んでいく(0061)
export async function clear() {
  const { goal } = S.stage,
    at = n => endPoint(goal.end, goal.z, true, n);
  S.mode = 'fx';
  S.end = true;
  boxes('clear');
  ui();
  await tween(FX.join * speed(), () => {});
  S.fx = { g: 'clear', k: 0 };
  S.lap = null;
  S.hero = newHero(S.legs[0].pts[0], [-Math.SQRT1_2, -Math.SQRT1_2]);
  const last = S.legs.at(-1),
    legs = [...S.legs.slice(0, -1), { n: last.n, pts: [...last.pts, at(0), at(0.75), at(STAIR)] }];
  for (const [i, l] of legs.entries()) {
    S.leg = i;
    S.see = l.n;
    S.hero.tip = l.tip;
    fly('now', shotPose(S.shots[l.n]), 0.35);
    if (l === legs.at(-1)) S.hero.edge = endEdge(goal.end, true);
    ui();
    await walkHero(l.pts, HERO_PACE); // いつもの速さ。押している間だけ早送り(game3d.js)
  }
  S.hero.gone = true;
  const from = S.now.p;
  await tween(0.9, k => {
    S.now = { ...S.now, p: [from[0], from[1], from[2] + 12 * k * k] };
  }, line);
  S.gone = true;
  S.fx = null;
  S.mode = 'done';
  ui();
}
