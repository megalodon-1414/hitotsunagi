// 遊びの流れ:面を始める、映像を見返す、巻き戻す、クリア
import { begin } from '../../rules/find.js';
import { FX, T } from './config.js';
import { measure, refresh } from './garden.js';
import { speed, boxes } from './join.js';
import { ui } from './panel.js';
import { aimPose, fly, flyTo, newHero, restPose, shotPose, startLap, walkHero } from './people.js';
import { leave } from './turn.js';
import { endEdge, endPoint, lengthOf, pathPoints, STAIR } from './space.js';
import { S, line, spaceOf, tween, wholeView } from './state.js';

export function load(name, stage) {
  Object.assign(S, { name, stage, tweens: [], mode: 'whole', st: begin(stage), history: [], placed: [], ext: {}, fails: 0, retry: null, shots: [{ road: 'start' }], see: 0, recv: null, follow: false, cam: 0, open: null, focus: false, stop: null, ghost: null, zoom: 0, moving: null, hidden: null, rise: null, extra: null, stay: [], lap: null, aim: null, quiet: 0, beam: null, end: false, gone: false, fx: null, wall: null, spark: null });
  refresh();
  S.view = wholeView();
  measure();
  // 主人公は、画面の外の下から階段を上ってきて、最初の道の先まで歩く(0059)
  const { start } = stage,
    pts = [endPoint(start.end, start.z, false, STAIR), endPoint(start.end, start.z, false, 0.75), endPoint(start.end, start.z, false, 0), ...pathPoints(start, true)];
  S.legs = [{ n: 0, pts }];
  S.now = shotPose(S.shots[0]);
  S.dr = restPose();
  startLap();
  boxes();
  ui();
}

// 次を撮るドローンを、空間 id か、場所 p へ飛ばす。空間なら、着いてから、撮る範囲の枠で示す
export async function aim(id, p) {
  S.aim = null;
  S.quiet = 0;
  await flyTo(id ? aimPose(spaceOf(id)) : { ...restPose(), p }, T.fly);
  S.aim = id || null;
}

// 左の枠を、n 本目の映像にする(前の映像を見返す)。今のドローンが、それを撮った所へ飛ぶ
export function see(n) {
  if (n === S.see) return;
  S.see = n;
  fly('now', shotPose(S.shots[n]));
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
  S.aim = S.st.used.includes(S.last) ? null : S.last; // ドローンは、いま離れた空間を示したまま
}
function undo() {
  const h = S.history.pop();
  if (!h) return;
  const now = shotPose(h.shots.at(-1));
  S.tweens = [];
  Object.assign(S, { st: h.st, placed: h.placed, shots: h.shots, legs: h.legs, see: h.shots.length - 1, stay: h.stay, cam: h.cam, now, dr: restPose(), aim: null, retry: null });
  refresh();
  startLap(true);
  measure();
  ui();
}

// ゴールに着いた:枠が重なり、スタートからゴールまで、これまでの映像が順に流れる。通り過ぎたら、ドローンは上へ飛んでいく(0061)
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
    legs = [...S.legs.slice(0, -1), { n: last.n, pts: [...last.pts, at(0), at(0.75), at(STAIR)] }],
    fast = Math.max(T.clear, legs.reduce((n, l) => n + lengthOf(l.pts), 0) / 7); // 長い面でも、7秒くらいで終わる
  for (const [i, l] of legs.entries()) {
    S.leg = i;
    S.see = l.n;
    fly('now', shotPose(S.shots[l.n]), 0.35);
    if (l === legs.at(-1)) S.hero.edge = endEdge(goal.end, true);
    ui();
    await walkHero(l.pts, l === legs.at(-1) ? fast * 0.6 : fast);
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
