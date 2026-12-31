// 撮る場所を探す:空間へ近づく、回して画角に吸い付く、離れる
import { HOME, RANGE, T } from './config.js';
import { makeGhost, zoomTo } from './garden.js';
import { ui, flash } from './panel.js';
import { firstStop, mixPose, shootPose, sidePose, spread } from './people.js';
import { see } from './play.js';
import { angleOf } from './space.js';
import { stopsOf } from '../../data/find/sets.js';
import { S, clamp, ease, lerp, line, spaceOf, tween, wrap, wholeView } from './state.js';
import { setClip } from './video.js';

// 空間 id へ近づく。その空間のほかが白く消え、カメラが近づく。最初から画角に止まっていて、そのまま「繋げる」を押せる。d0 は、間違えて戻ってきたときの向き
export async function enter(id, d0) {
  const s = spaceOf(id),
    from = S.dr,
    all = T.white + T.zoom,
    dr = k => {
      S.dr = mixPose(from, shootPose(s), ease(clamp(k)));
    };
  S.tweens = S.tweens.filter(t => t.key !== 'dr');
  S.goal = null;
  S.vel = [0, 0, 0];
  S.mode = 'fx';
  if (S.see !== S.shots.length - 1 || !S.lap) see(S.shots.length - 1, true); // 見返していたら、いちばん新しい映像へ戻す(繋ぐのは、いつもその続き)
  S.ghost = { white: makeGhost(id), w: 0, a: 1 };
  S.aim = null;
  S.open = id;
  S.focus = true;
  S.touched = false;
  S.stops = stopsOf(s).map(k => ({ k, d: angleOf(s, k) }));
  S.d = S.raw = HOME;
  S.stop = d0 == null ? firstStop(s) : nearest(d0).k;
  setClip(id, S.stop);
  zoomTo(s, 0, HOME);
  ui();
  await tween(T.white, k => {
    S.ghost.w = clamp(k / 0.45);
    S.ghost.a = 1 - clamp((k - 0.4) / 0.6);
    dr((k * T.white) / all);
  }, line);
  S.ghost = null;
  const to = HOME + wrap(S.stops.find(x => x.k === S.stop).d - HOME);
  await tween(T.zoom, k => {
    const e = ease(k);
    S.d = lerp(HOME, to, e);
    zoomTo(s, e, S.d);
    dr((T.white + k * T.zoom) / all);
  }, line);
  S.raw = S.d;
  S.clear = 1;
  S.mode = 'turn';
  ui();
}
// 全体の画面へ戻る
export async function leave() {
  const s = spaceOf(S.open),
    d = HOME + wrap(S.d - HOME),
    from = S.dr,
    to = sidePose(s);
  S.mode = 'fx';
  S.focus = false;
  ui();
  await tween(T.zoom, k => {
    S.d = lerp(d, HOME, k);
    zoomTo(s, 1 - k, S.d);
    S.dr = mixPose(from, to, k);
  });
  S.clip = null;
  spread(RANGE * 2);
  S.ghost = { white: makeGhost(S.open), w: 1, a: 0 };
  await tween(T.white, k => {
    S.ghost.a = clamp(k / 0.6);
    S.ghost.w = 1 - clamp((k - 0.45) / 0.55);
  }, line);
  S.ghost = null;
  S.open = null;
  S.view = wholeView();
}

// いちばん近い画角
export const nearest = d => S.stops.map(s => ({ ...s, off: wrap(d - s.d) })).sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
// 指を離したときに止まる向き。いちばん近い画角。ただし、元の画角から T.nudge より大きく動かしたら、戻らずに、動かした向きの次の画角へ進む
export function settle(from, to) {
  const n = nearest(to),
    side = to < from ? -1 : 1;
  if (n.k !== nearest(from).k || Math.abs(to - from) < T.nudge) return to - n.off;
  const ahead = S.stops.filter(s => s.k !== n.k).map(s => (((side * (s.d - to)) % 360) + 360) % 360);
  return ahead.length ? to + side * Math.min(...ahead) : to - n.off;
}
// 画角に近いほど、指の動きより強く引き寄せる
function magnet(raw) {
  const n = nearest(raw),
    side = n.off < 0 ? -1 : 1,
    gaps = S.stops.filter(s => s.k !== n.k).map(s => (((side * (s.d - n.d)) % 360) + 360) % 360),
    r = Math.abs(n.off) / Math.min(Math.min(360, ...gaps) / 2, T.pull); // 隣の画角との真ん中まで
  return r >= 1 ? raw : raw - n.off + n.off * r ** T.stick;
}
// 毎コマ:指の動きを追いかけ、画角に合ったら止まる
export function turning(dt) {
  const s = spaceOf(S.open),
    want = magnet(S.raw);
  S.d += (want - S.d) * (1 - Math.exp(-T.spring * dt));
  const n = nearest(S.d),
    on = Math.abs(n.off) < 1.6 ? n.k : null;
  if (on !== S.stop) {
    S.stop = on;
    if (on) {
      setClip(S.open, on);
      navigator.vibrate?.(12);
      flash();
    }
    ui();
  }
  S.clear = clamp(1 - Math.abs(n.off) / 45);
  zoomTo(s, 1, S.d);
  S.dr = shootPose(s);
}
