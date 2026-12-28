// 人物が通る道筋(画面なし)。平らな道と階段が混ざった道筋の上で、進んだ距離 d から、場所・足元の高さ・歩き方・速さを出す。
//   makeTrack(segs, opt):segs は { a:[x,y,z], b:[x,y,z], key, near, edge } の列。水平に進む線で、z が変わる所は階段(1マスで高さ1)。
//     次の線の始まりは、前の線の終わりと「見た目で同じ場所」ならよい(level.js。階段の上で、高さ 0 に置き直す)
//   opt:{ run 1段の奥行き, h 背の高さ, lip 道筋の手前に続く、下からの階段の終わりの場所(0 以下。スタートの階段) }
//   線の face:[x, y] は、その線の終わりで向き直る向き(turn マス手前から、だんだん回る)。opt の pre・post は、始まりと終わりで立ち止まる長さ(時間。atTime と time に入る)
//   d はどれも、水平に進んだ距離(マス)
import { STEP, climbPhase } from '../character/hero.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export function makeTrack(input, { run = 1 / 8, h = .75, lip = null, turn = .22, pre = 0, post = 0 } = {}) {
  const segs = [], runs = [];
  let d = 0;
  for (const s of input) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const slope = Math.sign(s.b[2] - s.a[2]), last = runs[runs.length - 1];
    segs.push({ ...s, d, len, slope, dir: [dx / len, dy / len] });
    if (slope) { if (last && last.slope === slope && Math.abs(last.to - d) < 1e-6) last.to = d + len; else runs.push({ from: d, to: d + len, slope }); }
    d += len;
  }
  const total = d;

  // 高さ(始まりを 0 として、上り下りを足したもの)。line 段の角を結ぶ線、body 体(段の真ん中を結ぶ線)、ground 段の上の面
  const sum = f => d => runs.reduce((z, r) => { const n = r.to - r.from; return z + (r.slope > 0 ? f(d - r.from, n) : f(r.to - d, n) - n); }, 0);
  const line = sum((t, n) => clamp(t, 0, n)), bodyIn = sum((t, n) => clamp(t + run / 2, 0, n)), groundIn = sum((t, n) => (t <= 0 ? 0 : t >= n ? n : Math.min(n, (Math.floor(t / run + 1e-9) + 1) * run)));
  const body = d => bodyIn(d) + (lip == null ? 0 : Math.min(0, d - lip - run / 2));
  const ground = d => groundIn(d) + (lip == null || d >= lip ? 0 : -(Math.floor((lip - d) / run) + 1) * run);

  // 階段の足運びの区間:前後 2段ぶんは、平らな所でも登りの足運びのまま(character/hero.js の heroStairs と同じ決まり)
  const zones = [...(lip == null ? [] : [{ from: -Infinity, to: lip }]), ...runs].map(r => ({ o: Number.isFinite(r.from) ? r.from : r.to, lo: r.from - run * 2, hi: r.to + run * 2 }));
  const per = STEP * h, at0 = (z, x) => climbPhase(x - z.o, run);
  // 歩きの進み(0〜1 で1周)。階段では足が段の真ん中に着くように決まる。階段と階段の間は、歩幅を少しだけ変えて、次の階段に足を合わせる
  function phase(d) {
    if (!zones.length) return ((d / per) % 1 + 1) % 1;
    const i = zones.findIndex(z => d < z.hi);
    let p;
    if (i < 0) { const z = zones[zones.length - 1]; p = at0(z, z.hi) + (d - z.hi) / per; }
    else if (d >= zones[i].lo) p = at0(zones[i], d);
    else if (i === 0) p = at0(zones[0], zones[0].lo) + (d - zones[0].lo) / per;
    else { const a = zones[i - 1], b = zones[i], gap = b.lo - a.hi, p0 = at0(a, a.hi), want = at0(b, b.lo) - p0, turns = want + Math.round(gap / per - want); p = p0 + (d - a.hi) / gap * turns; }
    return p - Math.floor(p);
  }
  const climb = d => zones.reduce((c, z) => Math.max(c, smooth((d - z.lo + .2) / .2) * (1 - smooth((d - z.hi) / .2))), 0);
  const speed = d => (zones.some(z => d > z.lo && d < z.hi) ? Math.SQRT1_2 : 1);   // 階段の上は、斜めに進む速さが、歩きと同じになるように

  // 速さの変わる所で区切って、時間(歩きの速さを 1 とした、かかる長さ)と距離を行き来する
  const cuts = [...new Set([0, total, ...zones.flatMap(z => [z.lo, z.hi])].filter(v => v >= 0 && v <= total))].sort((a, b) => a - b), parts = [];
  let time = 0;
  for (let i = 1; i < cuts.length; i++) { const v = speed((cuts[i - 1] + cuts[i]) / 2); parts.push({ t: time, d: cuts[i - 1], v }); time += (cuts[i] - cuts[i - 1]) / v; }
  const atTime = t0 => { const t = clamp(t0 - pre, 0, time); let p = parts[0]; for (const q of parts) if (t >= q.t) p = q; return p ? p.d + (t - p.t) * p.v : 0; };

  // 距離 d の場所:{ x, y, z, fx, fy, key, near, edge }
  function at(d) {
    d = clamp(d, 0, total);
    let s = segs[segs.length - 1];
    for (const q of segs) if (d <= q.d + q.len) { s = q; break; }
    const k = clamp(d - s.d, 0, s.len);
    let [fx, fy] = s.dir;
    if (s.face) { const q = smooth((k - s.len + turn) / turn), a0 = Math.atan2(fy, fx), da = Math.atan2(fx * s.face[1] - fy * s.face[0], fx * s.face[0] + fy * s.face[1]); fx = Math.cos(a0 + da * q); fy = Math.sin(a0 + da * q); }
    return { x: s.a[0] + s.dir[0] * k, y: s.a[1] + s.dir[1] * k, z: s.a[2] + s.slope * k + bodyIn(d) - line(d), fx, fy, key: s.key, near: s.near, edge: s.edge };
  }
  return { segs, total, time: pre + time + post, moving: t => t > pre && t < pre + time, at, atTime, speed, phase, climb, ground: (d, dx) => ground(d + dx) - body(d) };
}
