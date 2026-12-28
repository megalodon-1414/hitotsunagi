// 人物:主人公と、ほかの空間の人物の、道筋・場所・姿勢
import { heroPose, heroStairs, heroParts, heroBake, walkFrame } from '../../character/hero.js';
import { OTHER, X0, stairZ, RUN, HH, rootZ, DOWN, UP, S2, stairEdge, WALK, INTRO, LOOPM, SNOW, G } from './config.js';
import { S, ent, connected } from './state.js';

// ---- 人物の道筋(スタート → 繋いだ空間と道 → 道の端。クリアのときはゴールまで) ----
export function buildWalk() {
  const pts = [[S.L.start.cell[0] + 0.5, S.L.start.cell[1] + 0.5]],
    push = p => {
      const q = pts[pts.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) pts.push(p);
    };
  for (const leg of S.st.legs) leg.pts.forEach(push);
  if (S.phase === 'clear' || S.phase === 'done') push([S.L.goal.cell[0] + 0.5, S.L.goal.cell[1] + 0.5]);
  let from = 0,
    dd = 0;
  {
    const flat = [pts[0]];
    for (const leg of S.st.legs) {
      if (leg.kind === 'space') from = Math.max(0, dd - 1);
      for (const p of leg.pts) {
        const q = flat[flat.length - 1],
          l = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (l > 1e-6) {
          dd += l;
          flat.push(p);
        }
      }
    }
  } // 映像を押して見直すときの始まり:最後に繋いだ空間の1マス手前
  const segs = [];
  let d = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, d, len, dir: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] });
    d += len;
  }
  S.walk = { segs, total: d, first: pts[0], from };
}

// 階段の上での姿勢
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
    return { x: t.at[0] + S2 * x, y: t.at[1] + S2 * x, z: rootZ(X0 - x, false), fx: -S2, fy: -S2, edge: stairEdge(t) };
  } // 始まり:階段を上ってくる
  const d = Math.min(S.walkD, S.walk.total);
  if (!S.walk.segs.length) return { x: S.walk.first[0], y: S.walk.first[1], fx: 1, fy: 0 };
  let s = S.walk.segs[S.walk.segs.length - 1];
  for (const q of S.walk.segs)
    if (d <= q.d + q.len) {
      s = q;
      break;
    }
  const k = Math.min(s.len, d - s.d);
  return { x: s.a[0] + s.dir[0] * k, y: s.a[1] + s.dir[1] * k, fx: s.dir[0], fy: s.dir[1] };
}

// まだ繋いでいない空間には、その映像の人物がいる:延びる道の端から歩いてきて、空間を通り、反対の端まで歩いていく。少し間を置いて繰り返す。道の先では、道と同じように地の色へ溶ける(急に消えない)
function actorAt(e, now) {
  const c = [e.pos[0] + 0.5, e.pos[1] + 0.5],
    x = S.ext[e.key] || {},
    mid = r => {
      const k = r.cells[r.cells.length - 1];
      return [k.x + 0.5, k.y + 0.5];
    };
  if (e.kind !== 'space') {
    const flat = 0.5 + X0 - RUN * 2,
      tt = ((now / 1000 + 0.2) % (flat / WALK + (0.5 + INTRO - flat) / (WALK * S2) + 0.7)) * WALK,
      u = tt < flat ? tt : flat + (tt - flat) * S2;
    if (u > 0.5 + INTRO) return null;
    if (u < 0.5)
      return { x: c[0] + e.inH[0] * (u - 0.5), y: c[1] + e.inH[1] * (u - 0.5), fx: e.inH[0], fy: e.inH[1], d: u, s: u - 0.5 - X0 };
    const x = u - 0.5;
    return { x: c[0] - S2 * x, y: c[1] - S2 * x, z: rootZ(x - X0, true), fx: -S2, fy: -S2, edge: stairEdge(e.stair), d: u, s: x - X0 };
  } // ゴール:入口から真ん中へ、そのまま階段を上っていく(先で溶ける)
  const a = x.back ? mid(x.back) : [c[0] - e.inH[0] * 0.5, c[1] - e.inH[1] * 0.5],
    b = x.fwd ? mid(x.fwd) : [c[0] + e.outH[0] * 0.5, c[1] + e.outH[1] * 0.5],
    la = Math.hypot(c[0] - a[0], c[1] - a[1]),
    lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
  const d = ((now / 1000) * WALK + e.key * 1.7) % (la + lb + 0.9);
  if (d > la + lb) return null;
  if (d < la) {
    const k = la - d;
    return { x: c[0] - e.inH[0] * k, y: c[1] - e.inH[1] * k, fx: e.inH[0], fy: e.inH[1], edge: x.back && x.back.edge, d };
  }
  const k = d - la;
  return { x: c[0] + e.outH[0] * k, y: c[1] + e.outH[1] * k, fx: e.outH[0], fy: e.outH[1], edge: x.fwd && x.fwd.edge, d };
}

const me = { parts: heroParts(), amp: 0, d: 0 },
  goer = heroParts(OTHER); // goer:ゴールの階段を上る、ほかの人物(歩きから登りへ滑らかに移るので、毎コマ焼く)

function poseHero(now, dt) {
  const pd = S.poseD == null ? S.walkD : S.poseD,
    mv = Math.abs(pd - me.d) > 1e-6 ? 1 : 0;
  me.d = pd;
  me.amp += (mv - me.amp) * Math.min(1, dt * 7);
  S.M.hero = S.R.mesh(heroBake(me.parts, stairPose(pd + X0, false, now / 1000, me.amp), HH), S.M.hero);
}

// 選んでいる空間の人物:空間の中だけを、繰り返し歩く
function loopAt(e, now) {
  const len = 1 + 2 * LOOPM,
    u = (((now - S.selT0) / 1000) % (len / WALK + SNOW)) * WALK;
  if (u > len) return { snow: true };
  const d = u - LOOPM - 0.5,
    h = d < 0 ? e.inH : e.outH;
  return { x: e.pos[0] + 0.5 + h[0] * d, y: e.pos[1] + 0.5 + h[1] * d, fx: h[0], fy: h[1], d: u };
}

// 箱庭にいる人物の一覧。w は主人公の場所(演出で出さない間は null)
export function peopleOf(now, dt, w) {
  const right = S.cand != null ? ent(S.cand) : null;
  S.selSnow = false;
  poseHero(now, dt);
  const people = w ? [{ mesh: S.M.hero, off: [w.x, w.y, w.z || 0], rot: [w.fx, w.fy], edge: w.edge }] : [];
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
    const climbing = a.s !== undefined; // ゴールの階段を上る人物は、毎コマ姿勢を作る
    if (climbing) S.M.goer = S.R.mesh(heroBake(goer, stairPose(a.s, true, 1), HH), S.M.goer);
    people.push({
      mesh: climbing ? S.M.goer : S.M.other[walkFrame(a.d, HH, S.M.other.length)],
      off: [a.x, a.y, a.z || 0],
      rot: [a.fx, a.fy],
      edge: a.edge,
    });
  }
  return people;
}
