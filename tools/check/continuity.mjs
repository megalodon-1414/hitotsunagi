// 隣どうしの映像で、歩く向き(画面の左右)が合っているかの確かめ(画面なし。0067)
//   決まりの lr はデータに手で書いた値なので、本当のカメラで撮った向きと食い違うことがある。ここでは、カメラから計算し直して比べる
//   見る所:前の道 → 撮った空間 → 受け皿(ゴールと支柱の上も)。形の重なり(match)と見返し(gaze)の境目では、左右を比べない
import { readdirSync, readFileSync } from 'node:fs';
import { HEAD, begin, camCells, connect, isBend, isStair } from '../../src/rules/find.js';
import { stopsOf } from '../../src/data/find/sets.js';
import { camOf, cellDirs, pathPoints, roadCam, videoVP } from '../../src/view/play3d/space.js';

const mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const LEAST = 0.09; // 1マス歩いた時に、映像の幅のこれだけは横へ動く。小さいと、奥か手前へ歩いて見え、左右が分からない
// 場所 p を向き d へ歩く時の、映像での横の動き(映像の幅が 1。左へなら負)
export function drift(cam, p, d) {
  const vp = videoVP(cam),
    x = q => {
      const [a, w] = [0, 3].map(r => vp[r] * q[0] + vp[4 + r] * q[1] + vp[8 + r] * q[2] + vp[12 + r]);
      return a / w / 2;
    };
  return (x(p.map((v, i) => v + (d[i] || 0) * 0.2)) - x(p.map((v, i) => v - (d[i] || 0) * 0.2))) / 0.4;
}
// 箱庭で、高さ z の点が見える所(マス。右・下が正)
const flat = ([x, y, z]) => [(x - y) * 0.866, (x + y) / 2 - z];
const HOLD = 0.475; // 道の終わりの、どれだけ手前で止まるか(src/view/play3d/config.js と同じ)
// 道 r で止まっている主人公が、塔(マス c)の裏に隠れる割合
function hidden(r, c) {
  const pts = pathPoints(r, true),
    [a, b] = [pts.at(-2), pts.at(-1)],
    n = Math.hypot(b[0] - a[0], b[1] - a[1]),
    p = r.exit.match || r.exit.gaze ? b : mid(b, a, HOLD / n);
  if (p[0] + p[1] > c[0] + c[1] + 1) return 0; // 塔より手前にいる
  const [hx, hy] = flat(p),
    x = (c[0] - c[1]) * 0.866,
    top = (c[0] + c[1] + 0.1) / 2 - c[2] - 1.6,
    over = Math.min(hx + 0.2, x + 0.8) - Math.max(hx - 0.2, x - 0.8);
  return hy < top ? 0 : Math.max(0, over / 0.4);
}

// 道の映像の、入る所と出る所
export function roadEnds(r) {
  const pts = pathPoints(r, true).map(p => [p[0], p[1], 0]),
    dirs = cellDirs(r),
    cam = roadCam(r);
  return { in: drift(cam, mid(pts[0], pts[1], 0.5), HEAD[r.in]), out: drift(cam, mid(pts.at(-2), pts.at(-1), 0.5), HEAD[dirs.at(-1)[1]]) };
}
// 撮った空間の映像の、入る所と出る所(空間の中。-x へ歩く)
export function spaceEnds(s, stop) {
  const cam = camOf(s, stop),
    bend = isBend(s) && stop !== 'hide';
  return { in: drift(cam, [0.75, 0.5, 0], [-1, 0]), out: bend ? drift(cam, [-0.5, 0.5, 0], [0, s.side === 'L' ? -1 : 1]) : drift(cam, [-0.25, 0.5, isStair(s) && stop !== 'hide' ? 0.25 : 0], [-1, 0]) };
}
const lr = v => (v < 0 ? 'L' : 'R');

// notes には、落とすほどではない注意(支柱の上で隠れる所)を入れる
export function continuity(stage, notes = []) {
  const out = new Set(),
    roads = new Map([['start', stage.start], ...stage.fixed.map(f => [f.id, f])]),
    say = v => `${lr(v)}${Math.abs(v).toFixed(2)}`,
    weak = (name, v) => Math.abs(v) < LEAST && out.add(`${name} の左右が分かりにくい(${say(v)})`);
  const go = (st, cur, name) => {
    const a = roadEnds(cur).out,
      { match } = cur.exit;
    if (!match) {
      if (lr(a) !== cur.exit.lr) out.add(`${name} の lr は ${cur.exit.lr}、映像は ${say(a)}`);
      weak(`${name} の出る所`, a);
    }
    for (const s of stage.spaces.filter(s => !st.used.includes(s.id)))
      for (const p of stopsOf(s)) {
        const r = connect(stage, st, s.id, p),
          e = spaceEnds(s, p),
          at = `${name} → ${s.id}:${p}`;
        if (r.by === 'walk' && !r.off) {
          if ((lr(a) !== lr(e.in)) !== !!r.mirror) out.add(`${at} は${r.mirror ? 'ぶつかる' : '繋がる'}のに、映像は ${say(a)} → ${say(e.in)}`);
          weak(`${s.id}:${p} の入る所`, e.in);
        }
        if (!r.ok || r.wall != null) continue;
        const next = r.goal ? stage.goal : roads.get(r.join.id) || r.join,
          b = roadEnds(r.goal ? { ...next, exit: undefined } : next).in,
          to = r.join.id;
        if (lr(e.out) !== lr(b)) out.add(`${s.id}:${p} → ${to} の向きが逆(${say(e.out)} → ${say(b)})`);
        const { tower } = camCells(s, r.entry, r.dir);
        if (tower && !r.goal && hidden(next, tower) > 0.3) {
          const m = `${s.id}:${p} の塔に、${to} で止まる主人公が隠れる`;
          if (next.pier) notes.includes(m) || notes.push(m);
          else out.add(m);
        }
        weak(`${to} の入る所`, b);
        weak(`${s.id}:${p} の出る所`, e.out);
        if (!r.goal) go(r.next, next, to);
      }
  };
  go(begin(stage), stage.start, 'スタート');
  return [...out];
}

if (process.argv[1]?.endsWith('continuity.mjs')) {
  const DIR = 'src/data/find/',
    notes = [],
    problems = readdirSync(DIR)
      .filter(f => f.endsWith('.json') && f !== 'index.json')
      .flatMap(f => {
        const n = [],
          name = m => `${f.slice(0, -5)}:${m}`,
          bad = continuity(JSON.parse(readFileSync(DIR + f, 'utf8')), n);
        notes.push(...n.map(name));
        return bad.map(name);
      });
  notes.forEach(n => console.log('   注意 ' + n));
  if (problems.length) {
    console.log('隣どうしの映像で、歩く向きが合わない所があります。');
    problems.forEach(p => console.log('  ' + p));
    process.exit(1);
  }
  console.log('OK  隣どうしの映像の、歩く向きが合っている');
}
