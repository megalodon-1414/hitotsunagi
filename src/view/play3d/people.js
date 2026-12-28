// 人物:主人公と、ほかの空間の人物の、道筋・場所・姿勢
import { heroPose, heroStairs, heroParts, heroBake } from '../../character/hero.js';
import { OTHER, X0, stairZ, RUN, HH, rootZ, DOWN, UP, S2, stairEdge, WALK, INTRO, LOOPM, SNOW, G, FRAME, HOLD } from './config.js';
import { riseOf, levelOf } from '../../rules/index.js';
import { makeTrack } from '../track.js';
import { S, ent, connected } from './state.js';

// ---- 人物の道筋(スタート → 繋いだ空間と道 → 道の端。クリアのときはゴールまで) ----
const OPT = { run: RUN, h: HH, turn: FRAME.turn };

export function buildWalk() {
  S.walk = makeTrack(S.st.segs, { ...OPT, lip: -X0 });
  // 映像を押して見直すときの始まり:最後に繋いだ空間の1マス手前
  const first = S.order.length ? S.walk.segs.find(q => q.key === S.order[S.order.length - 1]) : null;
  S.walk.from = first ? Math.max(0, first.d - (first.cut !== undefined ? 0 : 1)) : 0; // 上書きした空間は、前の映像から切り替わった所から
  S.walk.cuts = S.walk.segs.filter(q => q.cut !== undefined); // グラフィックマッチで切り替わる所
}

// 空間 e の中の道筋(箱庭の今の場所での)
function insideOf(e) {
  const p = e.shape.path.map(q => [q[0] + e.pos[0], q[1] + e.pos[1], q[2]]),
    segs = p.slice(1).map((b, i) => ({ a: p[i], b, near: {}, key: e.key }));
  if (e.shape.dead) segs[segs.length - 1].face = e.shape.frame.n; // 行き止まりの窓:枠の方へ向き直る
  return segs;
}

// 空間の中の道筋のうち、枠の前から先
function fromFrame(e, inner) {
  const c = [e.pos[0] + e.shape.frame.cut[0], e.pos[1] + e.shape.frame.cut[1], 0],
    i = inner.findIndex(s => Math.abs(Math.hypot(c[0] - s.a[0], c[1] - s.a[1]) + Math.hypot(c[0] - s.b[0], c[1] - s.b[1]) - Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])) < 1e-6);
  return i < 0 ? inner : [{ ...inner[i], a: c }, ...inner.slice(i + 1)];
}

// 空間 e の映像を、繰り返し見せるときの道筋:入口の少し手前 → 空間の中 → 出口の少し先。箱庭でも、空間と続いた高さで歩く
export function loopTrack(e) {
  const tag = S.stN + '|' + e.pos.join();
  if (e.loop && e.loop.tag === tag) return e.loop.track;
  const inner = insideOf(e),
    a = inner[0].a,
    b = inner[inner.length - 1].b,
    out = (h, p, k) => {
      const l = levelOf(h),
        z = riseOf(h);
      return [p[0] + l[0] * k, p[1] + l[1] * k, p[2] + z * k];
    },
    x = S.ext[e.key] || {},
    // 道の先の溶ける所を、空間の中の高さに合わせてずらす
    edge = rd => {
      const k = rd && rd.edge && ((rd.near[0] || {})[e.key] || 0);
      return rd && rd.edge && [rd.edge[0] + k, rd.edge[1] + k, rd.edge[2], rd.edge[3]];
    };
  const gate = e.shape.frame && e.shape.frame.type === 'gate',
    segs = [
      ...(gate ? fromFrame(e, inner) : [{ a: out(e.inH, a, -LOOPM), b: a, near: {}, key: e.key, edge: edge(x.back) }, ...inner]),
      ...(e.outH ? [{ a: b, b: out(e.outH, b, LOOPM), near: {}, key: e.key, edge: edge(x.fwd) }] : []),
    ];
  // 窓の映像は、枠の前で立ち止まって終わる。門の映像は、枠の前に立っている所から始まる(前の最後と、後の最初が、同じ絵になる)
  e.loop = { tag, track: makeTrack(segs, { ...OPT, pre: gate ? HOLD.begin * WALK : 0, post: e.shape.dead ? HOLD.look * WALK : 0 }) };
  return e.loop.track;
}

// まだ繋いでいない空間の人物の道筋:延びる道の端から歩いてきて、空間を通り、反対の端まで
function actorTrack(e) {
  const tag = S.stN + '|' + e.pos.join();
  if (e.actor && e.actor.tag === tag) return e.actor.track;
  const x = S.ext[e.key] || {},
    inner = insideOf(e),
    // 道のマスを、進む向きの線に直す。端のマスは、真ん中まで
    lines = (rd, h) => {
      const l = levelOf(h),
        up = riseOf(h);
      return rd.cells.map((c, i) => {
        const a = [c.x + 0.5 - l[0] / 2, c.y + 0.5 - l[1] / 2, up < 0 ? 1 : 0],
          b = [c.x + 0.5 + l[0] / 2, c.y + 0.5 + l[1] / 2, up > 0 ? 1 : 0],
          m = a.map((v, k) => (v + b[k]) / 2),
          end = i === rd.cells.length - 1;
        return { a: end && rd === x.back ? m : a, b: end && rd === x.fwd ? m : b, near: rd.near[i] || {}, key: null, edge: rd.edge };
      });
    };
  const segs = [...(x.back ? lines(x.back, e.inH).reverse() : []), ...inner, ...(x.fwd ? lines(x.fwd, e.outH) : [])];
  e.actor = { tag, track: makeTrack(segs, OPT) };
  return e.actor.track;
}

// 道筋 track を d まで進んだときの姿勢
const trackPose = (track, d, t, amp = 1) =>
  heroPose({ phase: track.phase(d), amp, t, climb: track.climb(d), run: RUN / HH, ground: dx => track.ground(d, dx * HH) / HH });

// ゴールの階段の上での姿勢
function stairPose(s, up, t, amp = 1) {
  const w = heroStairs(s, up ? UP : DOWN),
    z0 = rootZ(s, up);
  return heroPose({
    phase: w.phase,
    amp,
    t,
    climb: w.climb,
    run: RUN / HH,
    ground: dx => {
      const q = s + dx * HH;
      return ((up ? stairZ(X0 + q, true) : stairZ(X0 - q, false)) - z0) / HH;
    },
  });
}

// 主人公の、今の場所と向き
export function heroAt() {
  if (S.walkD < 0) {
    const t = ent('start').stair,
      x = -S.walkD;
    return { x: t.at[0] + S2 * x, y: t.at[1] + S2 * x, z: rootZ(X0 - x, false), fx: -S2, fy: -S2, edge: stairEdge(t), key: 'start' };
  } // 始まり:階段を上ってくる
  return S.walk.at(S.walkD);
}

// まだ繋いでいない空間には、その映像の人物がいる:延びる道の端から歩いてきて、空間を通り、反対の端まで歩いていく。少し間を置いて繰り返す。道の先では、道と同じように地の色へ溶ける(急に消えない)
function actorAt(e, now) {
  const c = [e.pos[0] + 0.5, e.pos[1] + 0.5];
  if (e.kind !== 'space') {
    const flat = 0.5 + X0 - RUN * 2,
      tt = ((now / 1000 + 0.2) % (flat / WALK + (0.5 + INTRO - flat) / (WALK * S2) + 0.7)) * WALK,
      u = tt < flat ? tt : flat + (tt - flat) * S2;
    if (u > 0.5 + INTRO) return null;
    if (u < 0.5)
      return { x: c[0] + e.inH[0] * (u - 0.5), y: c[1] + e.inH[1] * (u - 0.5), fx: e.inH[0], fy: e.inH[1], d: u, s: u - 0.5 - X0, key: 'goal' };
    const x = u - 0.5;
    return { x: c[0] - S2 * x, y: c[1] - S2 * x, z: rootZ(x - X0, true), fx: -S2, fy: -S2, edge: stairEdge(e.stair), d: u, s: x - X0, key: 'goal' };
  } // ゴール:入口から真ん中へ、そのまま階段を上っていく(先で溶ける)
  if (e.shape.dead) {
    const d = loopTrack(e).total;
    return { ...loopTrack(e).at(d), d, track: loopTrack(e), stand: true };
  } // 行き止まりの窓の人物は、窓の前に立って、外を見ている
  const track = actorTrack(e),
    t = ((now / 1000) * WALK + e.key * 1.7) % (track.time + 0.9);
  if (t > track.time) return null;
  const d = track.atTime(t);
  return { ...track.at(d), d, track };
}

const me = { parts: heroParts(), amp: 0, d: 0 },
  goer = heroParts(OTHER); // goer:階段を上る、ほかの人物(歩きから登りへ滑らかに移るので、毎コマ焼く)

function poseHero(now, dt) {
  const pd = S.poseD == null ? S.walkD : S.poseD,
    mv = Math.abs(pd - me.d) > 1e-6 ? 1 : 0;
  me.d = pd;
  me.amp += (mv - me.amp) * Math.min(1, dt * 7);
  S.M.hero = S.R.mesh(heroBake(me.parts, trackPose(S.poseTrack || S.walk, pd, now / 1000, me.amp), HH), S.M.hero);
}

// 選んでいる空間の人物:空間の中だけを、繰り返し歩く
function loopAt(e, now) {
  const track = loopTrack(e),
    t = (((now - S.selT0) / 1000) % (track.time / WALK + SNOW)) * WALK;
  if (t > track.time) return { snow: true };
  const d = track.atTime(t);
  return { ...track.at(d), d, track, stand: !track.moving(t) };
}

// 箱庭にいる人物の一覧。w は主人公の場所(演出で出さない間は null)
export function peopleOf(now, dt, w) {
  const right = S.cand != null ? ent(S.cand) : null;
  S.selSnow = false;
  poseHero(now, dt);
  const people = w ? [{ mesh: S.M.hero, off: [w.x, w.y, w.z || 0], rot: [w.fx, w.fy], edge: w.edge, key: w.key, near: w.near }] : [];
  for (const e of S.ents) {
    if (e.kind === 'start' || connected(e) || e.slide || (S.fx && e === S.fx.e && S.fx.stage >= G.b)) continue;
    let a;
    if (e === right && e.kind === 'space' && S.phase === 'play') {
      a = loopAt(e, now);
      if (a.snow) {
        S.selSnow = true;
        continue;
      }
    } else a = actorAt(e, now);
    if (!a) continue;
    // 階段の上の人物は、毎コマ姿勢を作る。平らな所では、焼いてある歩きから選ぶ
    let mesh;
    if (a.stand) mesh = S.M.stand = S.M.stand || S.R.mesh(heroBake(goer, heroPose({ phase: 0, amp: 0, t: 1 }), HH));
    else if (a.s !== undefined || a.track.climb(a.d) > 0)
      mesh = e.goer = S.R.mesh(heroBake(goer, a.track ? trackPose(a.track, a.d, 1) : stairPose(a.s, true, 1), HH), e.goer);
    else mesh = S.M.other[Math.floor(a.track.phase(a.d) * S.M.other.length) % S.M.other.length];
    people.push({
      mesh,
      off: [a.x, a.y, a.z || 0],
      rot: [a.fx, a.fy],
      edge: a.edge,
      key: a.key,
      near: a.near,
    });
  }
  return people;
}
