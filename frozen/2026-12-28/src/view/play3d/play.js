// 遊びの流れ:選ぶ・繋げる・巻き戻す・もう一度と、その状態の移り変わり
import { stateOf } from '../level.js';
import { INTRO, CLEARV, SLIDE, WALK, FAIL, HOLD } from './config.js';
import { buildRoads, setForm } from './garden.js';
import { fxBoxes, fxStart } from './join.js';
import { ui } from './panel.js';
import { buildWalk } from './people.js';
import { S } from './state.js';

export function setState(ns, animate) {
  S.st = ns;
  S.stN++;
  const now = performance.now();
  for (const e of S.ents)
    if (e.kind === 'space') {
      setForm(e, S.st.rots[e.key], S.st.open[e.key]); // 回して置く、上書きして置く
      const to = S.st.places[e.key];
      if (to[0] !== e.pos[0] || to[1] !== e.pos[1]) {
        if (animate) e.slide = { t0: now, from: e.pos.slice(), to: to.slice() };
        else {
          e.pos = to.slice();
          e.slide = null;
        }
      }
    }
  buildRoads();
  buildWalk();
  S.shKey = null;
  ui();
}

export function select(key) {
  if (S.phase !== 'play' || key === 'start' || key === 'goal' || S.order.includes(key)) return;
  S.cand = S.cand === key ? null : key;
  if (S.cand == null && S.st.goal) S.cand = 'goal';
  S.selT0 = performance.now();
  ui();
}

export function connect() {
  if (S.phase !== 'play' || S.cand == null) return;
  if (S.cand === 'goal') {
    if (!S.st.goal) return;
    S.phase = 'clear';
    setState(stateOf(S.L, S.order, true), true);
    S.walkD = 0;
    S.follow = null;
    S.cutN = S.cutT = 0;
    fxBoxes(0);
    return;
  }
  const ns = stateOf(S.L, [...S.order, S.cand]);
  if (!ns.ok) {
    S.phase = 'fail';
    S.fails++;
    S.phaseT0 = performance.now();
    ui();
    return;
  }
  fxStart(ns);
}

export function undo() {
  if (S.phase !== 'play' || !S.order.length) return;
  S.order.pop();
  const ns = stateOf(S.L, S.order);
  S.cand = ns.goal ? 'goal' : null;
  S.walkD = 0;
  setState(ns, true);
}

export function again() {
  S.order = [];
  S.cand = null;
  S.phase = 'play';
  S.walkD = -INTRO;
  for (const e of S.ents) e.flyT = 0;
  fxBoxes(-1);
  setState(stateOf(S.L, S.order), false);
}

// クリアの通し:グラフィックマッチで切り替わる所では、窓の前で少し立ち止まり、同じ姿勢のまま門の映像に替わってから、また歩き出す。立ち止まっている間は true
function cutting(now) {
  const next = S.walk.cuts[S.cutN];
  if (next && S.walkD >= next.d) {
    S.walkD = next.d;
    S.cutT = S.cutT || now;
    if (now - S.cutT < HOLD.before * 1000) return true;
    S.cutN++;
    S.cutT = 0;
    S.cutAt = now;
    S.cutE = S.ents.find(e => e.key === next.key);
    S.walkD = next.d + 1e-4; // ここから、門の映像
    return true;
  }
  return S.cutN > 0 && now - S.cutAt < HOLD.after * 1000;
}

export function tick(now, dt) {
  for (const e of S.ents)
    if (e.slide) {
      const k = Math.min(1, (now - e.slide.t0) / SLIDE),
        q = k * k * (3 - 2 * k);
      e.pos = [e.slide.from[0] + (e.slide.to[0] - e.slide.from[0]) * q, e.slide.from[1] + (e.slide.to[1] - e.slide.from[1]) * q];
      if (k >= 1) {
        e.pos = e.slide.to;
        e.slide = null;
      }
    }
  const clear = S.phase === 'clear';
  if (!clear || !cutting(now)) S.walkD += dt * WALK * (clear ? CLEARV : 1) * S.walk.speed(S.walkD); // 階段の上は、斜めに進む速さが、歩きと同じになるように
  if (clear && S.walkD >= S.walk.total) {
    S.phase = 'done';
    S.ents
      .filter(e => !e.flyT)
      .forEach((e, i) => {
        e.flyT = now + i * 180;
      });
    ui();
  } else if (S.walkD > S.walk.total) S.walkD = S.walk.total; // 自分の人物は、道の先で立ち止まる(左の映像を押すと、もう1度歩く)
  if (S.phase === 'fail' && now - S.phaseT0 > FAIL) {
    S.phase = 'play';
    ui();
  }
}
