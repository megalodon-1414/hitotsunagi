// 「繋げる」を押した後:2つの映像が続けて流れ、空間がドローンに運ばれて、想像した続きが本当になる(0061)。
//   受け皿に届けば、次へ。届かなければ、箱庭の壁に当たるか、人どうしがぶつかって、道ごと崩れる
import { snow } from '../snow.js';
import { HEAD, connect, isStair } from '../../rules/find.js';
import { FX, INK, SNOWK, T, V, toneCss } from './config.js';
import { measure, refresh } from './garden.js';
import { leadPath, fanRects } from './marks.js';
import { flash, ui } from './panel.js';
import { SHAPES } from './parts.js';
import { aimPose, flyTo, lastWalk, restPose, shotPose, sidePose, startLap, walkHero } from './people.js';
import { clear, see } from './play.js';
import { ANG, D, pathPoints, routePoints, toLocal, toWorld } from './space.js';
import { S, Z, box, clamp, cur, cvL, cvR, ease, g, lerp, line, main, mix, out, poseOf, rectOf, spaceOf, tween } from './state.js';
import { enter, leave } from './turn.js';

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
    set(pr, 0, { zIndex: 2, opacity: 0.5 });
  } // 2つの映像を、半分ずつ透かして重ねる
  if (step === 'b') {
    pl.style.zIndex = 1;
    set(pr, 0, { zIndex: 2, opacity: '' });
  }
  if (step === 'miss') for (const el of [pl, pr]) el.animate([{ translate: '0' }, { translate: '-7px' }, { translate: '6px' }, { translate: '-3px' }, { translate: '0' }], 420); // 形が重ならない
  if (step === 'snow') {
    pl.style.zIndex = 2;
    set(pr, 0, { opacity: 0, transform: `translateX(${Z.W}px)` });
  } // 真ん中の枠は、左の映像の枠になって砂嵐。右の枠は、画面の外の右で待つ
  if (step === 'home') {
    set(pl, 0.45, { transform: '' });
    set(pr, 0.45, { transform: '', opacity: '' });
  }
}

export async function join() {
  if (S.mode !== 'turn' || !S.stop) return;
  const id = S.open,
    stop = S.stop,
    s = spaceOf(id),
    d = S.d,
    v = speed(),
    r = connect(S.stage, S.st, id, stop),
    { match } = S.st.cur;
  if (r.blocked) throw new Error('置けない配置:' + r.blocked); // tools/check/find.mjs が止める
  const seg = (name, sec, f, e = line) => {
    const fx = Object.assign(S.fx, { g: name, k: 0 });
    return tween(sec * v, k => {
      fx.k = k;
      f?.(k);
    }, e);
  };
  S.fx = { g: 'join', k: 0, id, dim: 0, q: poseOf(s) };
  S.recv = { space: id, stop };
  S.mode = 'fx';
  S.focus = false;
  boxes('join');
  ui();
  await seg('join', FX.join);
  await seg('a', match ? FX.a * 0.5 : FX.a);
  if (match) {
    boxes('lap');
    await seg('lap', FX.lap);
    if (r.off) return miss();
  }
  boxes('b');
  await seg('b', FX.b);
  S.fx.g = 'snow';
  boxes('snow');
  const n0 = r.mirror ? 0 : firstNew(s, r),
    grown = r.mirror ? 3 + (isStair(s) && !r.up ? 1 : 0) : r.route.length - n0,
    here = lastWalk(T.zoom + T.white + v * (FX.sig + FX.absorb + FX.fly + FX.write + growSec(grown))); // 道ができたときに、ちょうど道の先へ着く
  await leave();
  await seg('sig', FX.sig);
  await seg('absorb', FX.absorb, k => {
    if (k >= 0.4) S.hidden = id;
  });

  // 置く場所。左右が逆なら、空間は反対を向いて置かれる
  const [hx, hy] = HEAD[r.dir],
    m = {
      space: s,
      r,
      at: r.mirror ? [r.entry[0] + hx, r.entry[1] + hy, r.entry[2] + (r.up ? -1 : 0)] : [...r.entry],
      ang: ANG[r.dir] + (r.mirror ? 180 : 0),
      parts: SHAPES[s.set](S.P, s)
        .filter(([, , tag]) => tag !== 'entry' || r.by !== 'match') // 窓のマスでは、盤面の床を使う
        .map(([items, l, tag]) => ({ items, l, dz: 0, up: tag === 'up' })),
    };
  S.recv = null;
  boxes('home');
  ui();
  const to = sidePose([m.at[0], m.at[1], r.entry[2] + 1.2]); // 人にかぶらないよう、少し上から見守る
  flyTo(to, FX.fly * v);
  await seg('fly', FX.fly);
  S.fx.q = m;
  S.moving = m;
  refresh();
  if (r.by === 'gaze') S.extra = { who: 'other', p: toWorld([0.5, 0.5, 0], m), dir: HEAD[r.dir], dist: 0, walking: false };
  await seg('write', FX.write);
  await grow(m, r, seg);
  await here;
  if (r.by === 'gaze') await handoff();
  if (r.ok) return arrive(m, r, stop, seg);

  S.fx = null;
  boxes();
  S.recv = { space: id, stop };
  ui();
  if (r.mirror) await meet(m);
  else {
    const pts = routeFrom(r);
    await walkHero(pts, T.walk * 1.4);
    S.wall = { p: pts.at(-1), dir: r.dir, t: 0 };
    tween(1.1, k => (S.wall.t = k), line).then(() => (S.wall = null));
  }
  await collapse(m, S.hero.p);
  await again(s, d);
}

// 形が重ならない:映像が震えて、元の回す画面へ戻る。箱庭では、何も起きない
async function miss() {
  S.fails++;
  navigator.vibrate?.([20, 40, 20]);
  boxes('miss');
  await tween(0.55, () => {});
  boxes('home');
  await tween(0.45, () => {});
  boxes();
  S.fx = S.recv = null;
  S.focus = true;
  S.mode = 'turn';
  ui();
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
// 主人公が今いる所から、伸びた道の終わりまでの道筋
function routeFrom(r) {
  const pts = routePoints(r),
    { p } = S.hero;
  if (r.by !== 'walk') return [p, ...pts.slice(1)];
  return Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > 0.01 ? [p, ...pts] : pts;
}
// 伸びた道のうち、置いた空間にもう含まれているマスの数と、伸びるのにかかる時間
const firstNew = (s, r) => (r.up || !isStair(s) ? 1 : 0),
  growSec = n => 0.09 * n + 0.45;

// 想像した続きが、手前から順に、下からせり上がって本当になる。隠れていた階段は沈んで消える
async function grow(m, r, seg) {
  const { P } = S,
    list = [],
    add = (items, l) => list.push({ items, l, dz: null });
  if (r.mirror) {
    if (isStair(m.space) && !r.up) add(P.road(1), [-1, 0]);
    for (let i = 1; i < 4; i++) add(P.road(i), [i, 0]); // 左右が逆なら、相手の来る側の道が伸びる
  } else {
    const n0 = firstNew(m.space, r);
    r.route.slice(n0).forEach((c, i) => add(c.up ? P.stair() : P.road(n0 + i + 1), [-1 - n0 - i, 0, c.up ? n0 + i : 0]));
  }
  m.parts.push(...list);
  const sec = growSec(list.length),
    gone = m.parts.filter(o => o.up && !r.up);
  await seg('grow', sec, k => {
    list.forEach((o, i) => {
      const q = clamp((k * sec - i * 0.09) / 0.45);
      o.dz = q > 0 ? -2.4 * (1 - out(q)) : null;
    });
    for (const o of gone) o.dz = -3.4 * clamp((k * sec) / 0.5) ** 2;
  });
  for (const o of gone) o.dz = null;
}

// 受け皿に届いた:信号が左の枠へ帰り、主人公が渡る。次のドローンが先に受け皿で待ち、着くとそれが「今」になる
async function arrive(m, r, stop, seg) {
  const id = m.space.id,
    n = S.shots.length,
    pts = routeFrom(r),
    on = pathPoints(r.join, true),
    road = { road: r.join.id };
  S.history.push({ st: S.st, placed: S.placed, shots: S.shots, legs: S.legs, stay: S.stay.filter(x => x.leg < S.legs.length), cam: S.cam });
  S.placed = [...S.placed, m];
  S.moving = S.hidden = S.retry = null;
  S.st = r.next;
  S.legs = [...S.legs, { n, pts }, { n: n + 1, pts: on }];
  S.shots = [...S.shots, { space: id, stop, m }];
  measure();
  S.follow = true;
  S.leg = S.legs.length;
  S.recv = road;
  see(n);
  flash();
  ui();
  flyTo(shotPose(road), 0.9);
  const back = seg('back', FX.back).then(() => {
    S.fx = null;
    boxes();
  });
  await walkHero(pts, T.walk);
  S.shots = [...S.shots, road];
  S.see = n + 1;
  [S.now, S.dr] = [shotPose(road), S.now];
  S.cam = 1 - S.cam;
  S.recv = null;
  ui();
  if (!r.goal) flyTo(restPose());
  await walkHero(on, T.walk);
  await back;
  if (r.goal) return clear();
  S.follow = false;
  startLap(true);
  S.mode = 'whole';
  ui();
}

// 映像の左右が逆:主人公と、映像の人が、向かい合って歩いてきてぶつかる
async function meet(m) {
  const { r } = m,
    at = x => toWorld([x, 0.5, r.up ? Math.max(0, -x) : 0], m),
    step = (x, sign) => (r.up && x < 0 ? { u: sign > 0 ? -x : 0, len: 1 } : undefined),
    dir = [-Math.cos(m.ang * D), -Math.sin(m.ang * D)],
    from = 3.8,
    e = (S.extra = { who: 'other', p: at(from), dir, dist: 0, walking: true }),
    h = S.hero,
    p0 = h.p,
    x0 = toLocal(p0, m)[0];
  h.dir = dir.map(x => -x);
  await tween(4 / T.walk, k => {
    const x = lerp(from, -0.32, k),
      q = clamp((k - 0.8) / 0.2); // 主人公は、相手が近づいてから踏み出す
    Object.assign(e, { p: at(x), dist: from - x, stair: step(x, 1) });
    h.walking = q > 0;
    h.p = q ? at(lerp(x0, -0.68, q)) : p0;
    h.dist = q * 0.4;
  }, line);
  navigator.vibrate?.(30);
  S.spark = { p: at(-0.5), t: 0 };
  tween(0.5, k => (S.spark.t = k), out).then(() => (S.spark = null));
  e.stair = h.stair = undefined;
  // はね返って、尻もちの間
  await tween(0.28, k => {
    const hop = Math.sin(k * Math.PI) * 0.16;
    e.p = at(-0.32 + 0.24 * k);
    h.p = at(-0.68 - 0.24 * k);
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
      const p = toWorld([o.l[0] + 0.5, o.l[1] + 0.5], m);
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
// 空間は元の場所へ戻り、次の主人公がスタートから来る。同じ向きの回す画面へ戻る
async function again(s, d) {
  S.moving = S.hidden = null;
  refresh();
  S.retry = s.id;
  S.rise = { id: s.id, z: -3 };
  S.stay = S.stay.filter(x => x.leg < S.legs.length);
  startLap();
  flyTo(aimPose(s), 0.6);
  await tween(0.6, k => (S.rise.z = -3 * (1 - out(k))), line);
  S.rise = null;
  await tween(0.7, () => {});
  await enter(s.id, d);
  S.recv = null;
  ui();
}

// ---- 演出の印 ----(箱庭の上に描く)
export function fxMarks(dt, now) {
  const { g: name, k } = S.fx,
    rect = !S.open && rectOf(spaceOf(S.fx.id), S.fx.q, cur.view),
    eye = !S.open && cur.view.pr([S.dr.p[0], S.dr.p[1], S.dr.p[2]]),
    hole = ['sig', 'absorb', 'fly', 'write', 'grow'].includes(name),
    want = hole || ['join', 'a', 'lap', 'b'].includes(name) ? 0.55 : 0;
  S.fx.dim += (want - S.fx.dim) * Math.min(1, dt * 8);
  // ほかを薄くする。ドローンの周りの動きが始まったら、関わる空間とドローンの所だけ穴を開ける
  g.save();
  g.globalAlpha = S.fx.dim;
  g.fillStyle = toneCss(V.bg);
  g.beginPath();
  g.rect(0, 0, Z.W, Z.H);
  if (hole) {
    if (name === 'grow') for (const [x0, y0, x1, y1] of fanRects(S.moving)) g.rect(x0, y0, x1 - x0, y1 - y0);
    else if (!(S.hidden && !S.moving)) g.rect(rect[0] - 4, rect[1] - 4, rect[2] - rect[0] + 8, rect[3] - rect[1] + 8);
    g.moveTo(eye[0] + 20, eye[1]);
    g.arc(eye[0], eye[1], 20, 0, Math.PI * 2);
  }
  g.fill('evenodd');
  g.restore();
  const [X0, Y0, X1, Y1] = rect || [],
    sn = (x0, y0, x1, y1, a = 1) => {
      if (x1 - x0 < 1 || y1 - y0 < 1) return;
      g.save();
      g.globalAlpha = a;
      g.fillStyle = toneCss(V.bg);
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      snow(g, x0, y0, x1 - x0, y1 - y0, SNOWK, now);
      g.restore();
    },
    toEye = q => sn(lerp(X0, eye[0] - 5, q), lerp(Y0, eye[1] - 5, q), lerp(X1, eye[0] + 5, q), lerp(Y1, eye[1] + 5, q));
  if (name === 'absorb') {
    if (k < 0.4) sn(X0, Y0, X1, Y1, k / 0.4);
    else toEye(ease((k - 0.4) / 0.6));
  }
  if (name === 'fly') sn(eye[0] - 5, eye[1] - 5, eye[0] + 5, eye[1] + 5);
  if (name === 'write') {
    if (k < 0.3) return toEye(1 - ease(k / 0.3));
    const y = lerp(Y0, Y1, (k - 0.3) / 0.7);
    sn(X0, y, X1, Y1);
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.fillRect(X0, y - 1, X1 - X0, 2);
  } // 書き込みの行は、白い線が上から下へ走る
}

// 信号:映像の枠の線と引出し線を、ひと続きの線とみなして、線そのものが膨らみ、その膨らみ(中身は砂嵐)が進む。いちばん上の層に描く
//   行き(sig)は、枠の下の真ん中から左右に分かれてのぼり、上の真ん中で1つになって、ドローンまで。帰り(back)は逆
let top = null,
  off = null,
  dirty = false;
export function fxSwell(now) {
  if (!top) {
    top = document.createElement('canvas');
    top.className = 'layer';
    main.append(top);
    off = document.createElement('canvas');
  }
  if (top.width !== box.width || top.height !== box.height) {
    top.width = off.width = box.width;
    top.height = off.height = box.height;
  }
  const c = top.getContext('2d'),
    name = S.fx && S.fx.g;
  if (dirty) c.clearRect(0, 0, top.width, top.height);
  dirty = name === 'sig' || name === 'back';
  if (!dirty) return;
  const b = cvL.parentElement.getBoundingClientRect(),
    m = main.getBoundingClientRect(),
    [x0, x1, y0, y1] = [b.left - m.left + 1.5, b.right - m.left - 1.5, b.top - m.top + 1.5, b.bottom - m.top - 1.5],
    xm = (x0 + x1) / 2,
    lead = leadPath(name === 'sig' ? S.dr : S.now, cvL).reverse(),
    len = p => p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0),
    sides = [x0, x1].map(x => [[xm, y1], [x, y1], [x, y0], [xm, y0]]),
    LF = len(sides[0]),
    SIG = 26,
    t = name === 'sig' ? ease(S.fx.k) : 1 - ease(S.fx.k),
    head = -SIG * 2.5 + (LF + len(lead) + SIG * 5) * t,
    o = off.getContext('2d'),
    area = [1e9, 1e9, -1e9, -1e9];
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, off.width, off.height);
  o.setTransform(Z.dpr, 0, 0, Z.dpr, 0, 0);
  o.lineCap = 'round';
  o.strokeStyle = INK;
  const swell = (pts, from, base) => {
    let d = from;
    for (let i = 1; i < pts.length; i++) {
      const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
        n = Math.max(1, Math.ceil(L / 3));
      for (let j = 0; j < n; j++) {
        const w = 11 * Math.exp(-(((d + (L * (j + 0.5)) / n - head) / SIG) ** 2));
        if (w < 0.4) continue;
        const p = mix(pts[i - 1], pts[i], j / n),
          q = mix(pts[i - 1], pts[i], (j + 1) / n);
        o.lineWidth = base + w;
        o.beginPath();
        o.moveTo(...p);
        o.lineTo(...q);
        o.stroke();
        area[0] = Math.min(area[0], p[0] - 9, q[0] - 9);
        area[1] = Math.min(area[1], p[1] - 9, q[1] - 9);
        area[2] = Math.max(area[2], p[0] + 9, q[0] + 9);
        area[3] = Math.max(area[3], p[1] + 9, q[1] + 9);
      }
      d += L;
    }
  };
  for (const p of sides) swell(p, 0, 3);
  swell(lead, LF, 1.8);
  if (area[2] < area[0]) return;
  // 膨らみの中にだけ、粒をのせる
  o.globalCompositeOperation = 'source-atop';
  o.globalAlpha = 0.95;
  snow(o, area[0], area[1], area[2] - area[0], area[3] - area[1], 1, now);
  o.globalAlpha = 1;
  o.globalCompositeOperation = 'source-over';
  c.drawImage(off, 0, 0);
}
