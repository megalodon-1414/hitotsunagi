// 「繋げる」を押した後:2つの映像が続けて流れ、カメラ空間が崩れて、想像した続きの道が箱庭に生える。
//   受け皿に届けば、主人公が渡って次へ。届かなければ、支えの無い橋が先から落ちる。左右が逆なら、人どうしがぶつかって、道ごと崩れる
import { HEAD, connect, isBend, isStair } from '../../rules/find.js';
import { FX, T } from './config.js';
import { measure, refresh } from './garden.js';
import { ui } from './panel.js';
import { SHAPES, bridgeOf } from './parts.js';
import { act, fly, flyTo, holdOf, restPose, sendTo, shotPose, takeHero, walkHero } from './people.js';
import { clear } from './play.js';
import { ANG, D, bendPose, pathPoints, routePoints, tipOf, tipped, toLocal, toWorld, wallTip } from './space.js';
import { S, Z, clamp, cvL, cvR, lerp, line, out, roadOf, spaceOf, tween } from './state.js';
import { enter, leave, nearest } from './turn.js';
import { clipOf, clipSec } from './video.js';

export const speed = () => (S.short ? 0.5 : 1) * (S.retry && S.retry === S.open ? 0.5 : 1); // 演出の長さの倍率。間違えた空間をもう一度繋ぐときは、半分

// 映像の枠2つの動き。step が無ければ、元の場所に戻す
export function boxes(step) {
  const pl = cvL.parentElement,
    pr = cvR.parentElement,
    dx = (Z.frame + 20) / 2, // 2つの枠の間の、半分
    set = (el, sec, css) => Object.assign(el.style, { transition: sec ? `transform ${sec}s` : 'none' }, css);
  if (!step) for (const el of [pl, pr]) Object.assign(el.style, { transition: 'none', transform: '', zIndex: '', opacity: '', filter: '' });
  if (step === 'join' || step === 'clear') {
    set(pl, FX.join * speed(), { transform: `translateX(${dx}px)`, zIndex: 2 });
    set(pr, FX.join * speed(), { transform: `translateX(${-dx}px)`, zIndex: 1, opacity: step === 'clear' ? 0 : '' });
  }
  if (step === 'lap') {
    pl.style.zIndex = 1;
    set(pr, 0, { zIndex: 2, opacity: 0 });
  } // 右の映像が、左の映像の上に、溶けるように現れる
  if (step === 'b') {
    pl.style.zIndex = 1;
    set(pr, 0, { zIndex: 2, opacity: '' });
  }
  // 演出の間は、真ん中の1枚だけにする。one 撮った映像が残る/next その続きを、左の枠が映す
  if (step === 'one') {
    S.solo = 'R';
    set(pl, 0, { opacity: 0 });
  }
  if (step === 'next') {
    S.solo = 'L';
    set(pl, 0, { transform: `translateX(${dx}px)`, zIndex: 2, opacity: '' });
    set(pr, 0, { transform: `translateX(${-dx}px)`, zIndex: 1, opacity: 0 });
  }
}
// 真ん中の1枚が、左右の2枚に分かれる
async function split() {
  const pair = [cvL.parentElement, cvR.parentElement],
    dx = (Z.frame + 20) / 2;
  S.solo = null;
  for (const el of pair) el.style.opacity = '';
  await tween(FX.split, k => pair.forEach((el, i) => (el.style.transform = `translateX(${(i ? -dx : dx) * (1 - k)}px)`)));
  boxes();
}

export async function join() {
  if (S.mode !== 'turn') return;
  const id = S.open,
    stop = S.stop || nearest(S.d).k, // 回している途中で押したら、いちばん近い画角
    s = spaceOf(id),
    d = S.stops.find(x => x.k === stop).d,
    v = speed(),
    r = connect(S.stage, S.st, id, stop),
    match = r.by === 'match';
  if (r.blocked) throw new Error('置けない配置:' + r.blocked); // tools/check/find.mjs が止める
  const seg = (name, sec, f) => {
    const fx = Object.assign(S.fx, { g: name, k: 0 });
    return tween(sec, k => {
      fx.k = k;
      f?.(k);
    }, line);
  };
  S.fx = { g: 'join', k: 0 };
  S.recv = { space: id, stop };
  S.mode = 'fx';
  S.focus = false;
  boxes('join');
  ui();
  // 映像が流れている間に、箱庭の全体へ戻る。箱庭は薄くしておく
  const home = leave();
  tween(0.5, k => (S.dim = k), undefined, 'dim');
  await seg('join', FX.join * v);
  // 映像は、いつもの速さで流す。設定や、やり直しでも急がない。歩く所が短いときは、最後の姿を少し見せる
  const first = clipSec(S.shots[S.see], 'out');
  await seg('a', first);
  if (first < 1.2) await tween(1.2 - first, () => {});
  if (match) {
    boxes('lap');
    const { style } = cvR.parentElement;
    await seg('lap', FX.lap, k => (style.opacity = clamp((k - 0.1) / 0.7))); // 終わりは、重なったまま少し見せる
  }
  boxes('b');
  await seg('b', clipSec(S.recv, clipOf(S.recv)));
  await home;

  // 映像は、真ん中の1枚のまま、終わりのコマで止まって薄くなり、箱庭が元の濃さに戻る
  Object.assign(S.fx, { g: 'ruin', k: 0 });
  boxes('one');
  ui();
  tween(0.35, k => (S.dim = 1 - k), undefined, 'dim');
  const rest = takeHero();
  await ruin(s, FX.ruin * v);

  // 置く場所。左右が逆なら、空間は反対を向いて置かれる
  const [hx, hy] = HEAD[r.dir],
    m = {
      space: s,
      r,
      at: r.mirror ? [r.entry[0] + hx, r.entry[1] + hy, r.entry[2] + (r.up ? -1 : 0)] : [...r.entry],
      ang: ANG[r.dir] + (r.mirror ? 180 : 0),
      tip: wallTip(r),
      parts: SHAPES[s.set](bridgeOf(S.P), s)
        .filter(([, , tag]) => !(tag === 'up' && !r.up) && !(tag === 'bend' && !r.bend && !r.mirror)) // 映像で隠れていた階段は、生えない
        .map(([items, l, tag]) => ({ items, l, tag, dz: null })),
    };
  S.moving = m;
  S.lift = 0;
  refresh();
  Object.assign(S.fx, { g: 'grow', k: 0 });
  await grow(m, r, v);
  if (r.by === 'gaze') await handoff();
  if (r.ok) return arrive(m, r, stop, rest);

  ui();
  if (r.mirror) {
    await meet(m, rest);
    await collapse(m, S.hero.p);
  } else {
    const pts = routeFrom(r, rest);
    await walkHero(pts, T.walk * 1.4, 1.6); // 支えが無い:渡りきる前に、先から折れて落ちる
    await collapse(m, pts.at(-1));
  }
  await again(s, d);
}

// カメラ空間が崩れる:撮った所が、入口から順にマスごとに落ち、かけらが散る。延びていた道は、薄れて消える(garden.js の ruinItems)
async function ruin(s, sec) {
  let n = 77;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647,
    parts = SHAPES[s.set](S.P, s).map(([items, l]) => ({ items, l, dz: 0 })),
    chunks = Array.from({ length: 60 }, (_, i) => {
      const x = 2.4 - rnd() * 4.8;
      return { kind: i, p: [x, rnd() * 0.9 + 0.05, x < -1 && isStair(s) ? 1 : -0.02 - rnd() * 0.5], from: 0.05 + (2.4 - x) * 0.05 + rnd() * 0.12, spin: (rnd() - 0.5) * 300, ang: rnd() * 360, dz: null };
    });
  S.hidden = s.id;
  S.ruin = { s, k: 0, parts, chunks };
  navigator.vibrate?.(20);
  await tween(sec, k => {
    S.ruin.k = S.fx.k = k;
    for (const o of parts) {
      const q = Math.max(0, (k - 0.08 - (0 - o.l[0]) * 0.14) / 0.6);
      o.dz = q < 1.1 ? -4 * q * q : null;
    }
    for (const c of chunks) {
      const q = (k - c.from) / 0.6;
      c.dz = q > 0 && q < 1.1 ? 0.25 * Math.sin(Math.min(1, q * 3) * Math.PI) - 4.2 * q * q : null;
      if (q > 0) c.ang += c.spin * 0.016;
    }
  }, line);
  S.ruin = null;
}
// 見つめ合った2人の間に線が走り、主人公が、向こうの人に移る。元の人は、窓の前に残る(0046)
async function handoff() {
  const eye = h => [h.p[0], h.p[1], h.p[2] + 0.56];
  S.beam = { a: eye(S.hero), b: eye(S.extra), t: 0 };
  await tween(0.7, k => (S.beam.t = k));
  navigator.vibrate?.(20);
  S.stay = [...S.stay, { leg: S.legs.length, h: { ...S.hero, who: 'other', walking: false } }];
  S.hero = { ...S.extra, who: 'hero' };
  S.extra = null;
  S.leg = S.legs.length;
  await tween(0.45, () => {});
  S.beam = null;
}
// 主人公が今いる所から、伸びた道の終わりまでの道筋。rest は、今の道の残り
function routeFrom(r, rest) {
  const pts = routePoints(r);
  if (r.by === 'gaze') return [S.hero.p, ...pts.slice(1)];
  if (r.wall != null) return [[pts[0][0], r.entry[1] + 0.5, r.entry[2]], ...pts.slice(1)]; // 広場の真ん中から。壁の面の中の座標
  if (r.by === 'match') return [...rest, ...pts.slice(1)];
  return [...rest, ...pts];
}

// 想像した続きの道が、手前から順に、下からせり上がって本当になる。主人公の道の崩れた端は落ち、受け皿の側も、届くところで落ちる
async function grow(m, r, v) {
  const P = bridgeOf(S.P),
    add = (items, l) => m.parts.push({ items, l, dz: null });
  if (r.mirror) {
    if (isStair(m.space) && !r.up) add(P.road(1), [-1, 0]);
    for (let i = 1; i < 4; i++) add(P.road(i), [i, 0]); // 左右が逆なら、相手の来る側の道が伸びる
  } else {
    const n0 = r.up || r.bend || !(isStair(m.space) || isBend(m.space)) ? 1 : 0; // 伸びた道のうち、置いた空間にもう含まれているマスの数
    if (r.bend) r.route.slice(1).forEach((c, i) => m.parts.push({ items: P.road(i + 1), l: [-1 - i, 0], n: 2 + i, dz: null, q: x => bendPose(m.space, x) })); // 曲がった先は、角のマスを原点に置く
    else r.route.slice(n0).forEach((c, i) => add(c.up ? P.stair() : P.road(n0 + i + 1), [-1 - n0 - i, 0, c.up ? n0 + i : 0]));
  }
  if (!r.mirror && S.st.piers.includes(S.st.place)) add(P.arm(-1), [1, 0]); // 支柱から出る橋は、根元も支えられる
  // 根元に近い順(n は、曲がった先の順)。同じマスの物は、一緒に上がる
  const order = o => o.n ?? (r.mirror ? o.l[0] + 1 : -o.l[0]),
    last = Math.max(...m.parts.map(order)),
    sec = 0.16 * last + (r.join?.pier ? 0.7 : 0.5),
    drop = (key, t) => {
      if (t > 0) S.shed[key] = t > 0.5 ? null : -9 * t * t;
    };
  await tween(sec * v, k => {
    const t = k * sec;
    S.fx.k = k;
    for (const o of m.parts) {
      const q = clamp((t - order(o) * 0.16) / 0.5);
      o.dz = q > 0 ? -2.4 * (1 - out(q)) : null;
    }
    if (r.by !== 'gaze') drop(S.st.place + 'out', t);
    if (r.wall != null) drop('walls', t);
    if (r.join) drop(r.join.id + 'in', t - Math.max(0, last - 1) * 0.16);
    S.lift = out(clamp((t - last * 0.16 - 0.1) / 0.6)); // 橋が届いたら、支柱が伸びる
  }, line);
  if (r.by !== 'gaze') S.shed[S.st.place + 'out'] = null;
  if (r.wall != null) S.shed.walls = null;
  if (r.join) S.shed[r.join.id + 'in'] = null;
  if (r.by === 'gaze') S.extra = { who: 'other', p: toWorld([0.5, 0.5, 0], m), dir: HEAD[r.dir], dist: 0, walking: false };
}

// 受け皿に届いた:真ん中の1枚が左の枠になり、主人公が渡るのを追う。渡りきると、同じ枠が渡った先の道の映像に切り替わり、止まると左右に分かれる
async function arrive(m, r, stop, rest) {
  const id = m.space.id,
    n = S.shots.length,
    pts = routeFrom(r, rest),
    on = pathPoints(r.join, true),
    road = { road: r.join.id };
  S.history.push({ st: S.st, placed: S.placed, shots: S.shots, legs: S.legs, stay: S.stay.filter(x => x.leg < S.legs.length) });
  const start = routePoints(r),
    from = r.by === 'gaze' ? [S.hero.p, ...start.slice(1)] : r.by === 'match' ? [rest.at(-1), ...start.slice(1)] : Math.hypot(...rest.at(-1).map((x, i) => x - start[0][i])) > 0.01 ? [rest.at(-1), ...start] : start;
  S.placed = [...S.placed, m];
  S.moving = S.hidden = S.retry = S.fx = null;
  S.shed = {};
  S.st = r.next;
  S.legs = [...S.legs, { n, pts: m.tip ? pts : from, tip: m.tip }, { n: n + 1, pts: on, tip: m.tip }];
  S.shots = [...S.shots, { space: id, stop, m }];
  refresh();
  measure();
  S.follow = true;
  S.leg = S.legs.length;
  S.recv = S.close = null;
  S.sig = 0;
  S.see = n;
  cvL.width = cvL.height = cvR.width;
  cvL.getContext('2d').drawImage(cvR, 0, 0);
  boxes('next');
  ui();
  fly('now', shotPose(S.shots[n]), 0.5);
  flyTo(restPose(), 0.9);
  if (m.tip) await stand(m, r, pts[0]);
  else await tween(0.4, () => {}); // 道ができたのを見せてから、歩き出す
  await walkHero(pts, T.walk);
  S.shots = [...S.shots, road];
  S.see = n + 1;
  fly('now', shotPose(road), 0.4);
  ui();
  await walkHero(on, r.goal ? T.walk : T.walk * 0.5, r.goal ? 0 : holdOf(roadOf(r.join.id))); // 渡った先も映像なので、見えるようにゆっくり歩く
  if (r.goal) return clear();
  S.follow = false;
  act(n + 1, true);
  sendTo(restPose().p);
  await tween(0.35, () => {});
  await split();
  S.mode = 'whole';
  ui();
}

// 重力の向きが変わる:主人公が、足もとから、壁の側へ起き上がる(0066)。to は、壁の面の中の、立つ所
async function stand(m, r, to) {
  const h = S.hero,
    from = h.p,
    end = tipped(m.tip, to);
  Object.assign(h, { p: to, dir: HEAD[r.dir], stair: undefined, walking: false });
  navigator.vibrate?.(20);
  await tween(T.stand, k => {
    const tip = tipOf(0, 90 * k),
      at = tipped(tip, to),
      hop = Math.sin(k * Math.PI) * 0.17;
    h.tip = { m: tip.m, t: from.map((v, i) => lerp(v, end[i], k) - at[i] + (i ? hop : 0)) };
  });
  h.tip = m.tip;
}
// 映像の左右が逆:主人公と、映像の人が、向かい合って歩いてきてぶつかる
async function meet(m, rest) {
  const { r } = m,
    at = x => toWorld([x, 0.5, r.up ? Math.max(0, -x) : 0], m),
    step = (x, sign) => (r.up && x < 0 ? { u: sign > 0 ? -x : 0, len: 1 } : undefined),
    dir = [-Math.cos(m.ang * D), -Math.sin(m.ang * D)],
    from = 3.8,
    hit = r.up ? -0.5 : 0.4, // ぶつかる所。階段なら、上る前
    e = (S.extra = { who: 'other', p: at(from), dir, dist: 0, walking: true }),
    h = S.hero,
    walk = [...rest, at(hit - 0.32)],
    sec = (from - hit - 0.32) / T.walk,
    wait = Math.max(0, sec - 0.9); // 主人公は、相手が近づいてから踏み出す
  tween(sec, k => {
    const x = lerp(from, hit + 0.32, k);
    Object.assign(e, { p: at(x), dist: from - x, stair: step(x, 1) });
  }, line);
  await tween(wait, () => {});
  const n = walk.slice(1).reduce((l, p, i) => l + Math.hypot(p[0] - walk[i][0], p[1] - walk[i][1]), 0);
  await walkHero(walk, n / (sec - wait));
  h.walking = true;
  h.dir = dir.map(x => -x);
  navigator.vibrate?.(30);
  S.spark = { p: at(hit), t: 0 };
  tween(0.5, k => (S.spark.t = k), out).then(() => (S.spark = null));
  e.stair = h.stair = undefined;
  // はね返って、尻もちの間
  const back = toLocal(h.p, m)[0];
  await tween(0.28, k => {
    const hop = Math.sin(k * Math.PI) * 0.16;
    e.p = at(hit + 0.32 + 0.24 * k);
    h.p = at(back - 0.24 * k);
    e.p[2] += hop;
    h.p[2] += hop;
  }, out);
}
// 空間ごと崩れる。c に近い所から順に。乗っている人も落ちる
async function collapse(m, c) {
  navigator.vibrate?.([20, 40, 20]);
  S.fails++;
  const at = [...m.at];
  await tween(0.38, k => {
    const w = Math.sin(k * Math.PI * 6) * 0.06 * (1 - k * 0.5);
    m.at = [at[0] + w, at[1] - w, at[2]];
  }, line);
  m.at = at;
  const far = o => {
      const p = toWorld([o.l[0] + 0.5, o.l[1] + 0.5], o.q ? o.q(m) : m);
      return Math.hypot(p[0] - c[0], p[1] - c[1]);
    },
    list = m.parts.filter(o => o.dz != null).map(o => ({ o, d: far(o) })),
    end = Math.max(1, ...list.map(x => x.d)),
    people = [S.hero, S.extra].filter(Boolean).map(h => ({ h, z: h.p[2], a: Math.atan2(h.dir[1], h.dir[0]), d0: h.dist }));
  for (const { h } of people) h.stair = undefined;
  await tween(T.fall, k => {
    for (const { o, d } of list) {
      const q = clamp((k - (d / end) * 0.45) / 0.55);
      o.dz = q >= 1 ? null : -5 * q * q;
    }
    for (const { h, z, a, d0 } of people) {
      const q = clamp((k - 0.06) / 0.8),
        w = a + q * q * 5;
      Object.assign(h, { p: [h.p[0], h.p[1], z - 6 * q * q], dir: [Math.cos(w), Math.sin(w)], walking: true, dist: d0 + k * T.fall * 6, gone: q >= 1 });
    }
  }, line);
  S.extra = null;
  S.hero.gone = true;
}
// カメラ空間は元の場所へ戻る。主人公は、繋ぐ前に止まっていた所に、また止まっている(仮)。同じ向きの、回す画面へ戻る
async function again(s, d) {
  S.moving = S.hidden = S.recv = S.fx = null;
  S.shed = {};
  refresh();
  S.retry = s.id;
  S.rise = { id: s.id, z: -3 };
  S.stay = S.stay.filter(x => x.leg < S.legs.length);
  act(S.shots.length - 1, true);
  ui();
  split();
  await tween(0.6, k => (S.rise.z = -3 * (1 - out(k))), line);
  S.rise = null;
  await tween(0.35, () => {});
  await enter(s.id, d);
}
