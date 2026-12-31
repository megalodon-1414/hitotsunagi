// 変わる値の置き場(S)と、画面の要素、どの部品も使う小さな計算
import { makeTextures } from '../../bridge/texture.js';
import { hasTower, isStair, targets } from '../../rules/find.js';
import { V, BIG, RANGE } from './config.js';
import { ANG, toWorld } from './space.js';

export const $ = id => document.getElementById(id),
  main = document.querySelector('main'),
  box = $('box'),
  g = box.getContext('2d'),
  cvL = $('camL'),
  cvR = $('camR'),
  glc = document.createElement('canvas'), // 3D を描く所。画面には出さず、ほかの画布へ写す
  tex = makeTextures();

export const lerp = (a, b, k) => a + (b - a) * k,
  mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)),
  clamp = v => Math.max(0, Math.min(1, v)),
  ease = k => k * k * (3 - 2 * k),
  out = k => 1 - (1 - k) ** 3,
  line = k => k,
  wrap = d => ((((d + 180) % 360) + 360) % 360) - 180;

// 変わる値は、全部ここに置く
export const S = {
  R: null, // 3D を描く係(bridge/gl.js)
  P: null, // 立体の部品(parts.js)
  rate: 1, // 時間の進む速さ(自動の確かめで使う)
  time: 0,
  tweens: [], // 動いている途中のもの
  short: false, // 演出を短くする
  // 面
  order: [], // 教える順(data/find/index.json)
  later: [], // 順番の後ろの番号で開けるが、NEXT では進まない面
  name: '',
  stage: null,
  board: [], // 盤面に最初からある物
  // 解いている途中
  mode: 'whole', // whole 全体の画面 / turn 回している / fx 動いている途中 / done 終わり
  st: null, // 決まりの計算の状態(rules/find.js)
  history: [],
  placed: [], // 繋いで置いた空間
  ext: {}, // 待つ空間の、道と階段の長さ
  fails: 0,
  retry: null, // 間違えたばかりの空間。もう一度繋ぐときは、演出を短くする
  // 映像:shots は繋いだ順。{ road 盤面の道の名前 } か { space, stop, m 置いた所 }
  shots: [],
  see: 0, // 左の枠に映している、何本目か
  recv: null, // 右の枠に映している受け皿
  follow: false, // 映像に、箱庭の主人公をそのまま映しているか
  // 回す画面
  open: null, // 開いている空間
  focus: false, // 右の枠を大きくしているか
  stops: [],
  stop: null, // 止まっている画角
  d: 0, // 向き(度)と、指の動きだけで決まる向き
  raw: 0,
  touched: false, // 指で回したか
  clear: 0, // 映像の写り具合
  near: null, // 近づいていく途中の、道の長さと薄さ
  ghost: null, // 白く消えていく、ほかの物の絵
  view: null, // 箱庭のカメラ
  whole: null, // 移り変わりの間の、全体の画面のカメラ
  zoom: 0, // 近づき具合
  // 動いている物
  moving: null, // 繋いでいる途中の空間
  hidden: null, // 箱庭から消えている空間
  ruin: null, // 崩れていくカメラ空間 { s, k, parts, chunks }(join.js)
  shed: {}, // 道の崩れた端のうち、落ちていくか、もう落ちた物。{ 道の名前+側: 下がった量(null なら無い)}
  rise: null, // 元の場所へ戻る途中の空間
  hero: null,
  extra: null, // ぶつかる相手か、窓の向こうの人
  legs: [], // 主人公の道筋。[{ n 何本目の映像, pts }]。視線で別の人に移った所では、道筋が途切れる
  leg: 0, // 今歩いている、道筋の番号
  stay: [], // 視線で移った後に、残った人。[{ leg 移った先の道筋の番号, h 人物 }]
  lap: null, // 映像の始めから、終わりのコマまで歩く主人公 { d 今の道のり, to 止まる所 }(people.js の act)
  now: null, // 左の映像を撮っているドローン(黒)と、動かせるドローン(赤橙){ p, a, t }
  dr: null,
  goal: null, // 動かせるドローンが向かう所と、その速さ
  vel: [0, 0, 0],
  pace: 0, // goal へ寄る速さ(config.js の T.fly か T.trace)
  close: null, // 動かせるドローンに近いカメラ空間と、近さ(0〜1。1 で砂嵐が晴れきる)
  sig: 0,
  aim: null, // ピンが立ち、右の枠から寄れる空間
  dim: 0, // 箱庭を薄くする強さ(映像が流れている間)
  end: false, // ゴールに着いた
  gone: false, // クリアで、ドローンが飛び去った
  fx: null, // 「繋げる」の演出の段 { g, k, ... }
  lift: 0, // 橋を支える支柱の、伸びた割合
  spark: null,
  hiss: -9, // 左の映像の砂嵐が、晴れ始める時(S.time)
  solo: null, // 映像の枠を1枚だけ出している間。'R' 撮った映像 / 'L' その続き
  hole: 0, // 主人公を隠している障害物の、透け具合
  walk: RANGE - 1, // カメラ空間の人が、歩いた長さ
  gap: RANGE * 2, // 次の人までの間(マス)
  clip: null, // 右の映像のうち、「繋げる」で使う所 [始まり, 終わり](道のり)
  hurry: false, // 押している間の早送り
  beam: null, // 視線の線
};
export const cur = { view: null }; // 最後に描いた、箱庭のカメラ

export const spaceOf = id => S.stage.spaces.find(s => s.id === id),
  roadOf = id => (id === 'start' ? S.stage.start : targets(S.stage).find(t => t.id === id) || [...S.placed, S.moving].find(m => m?.r.join?.id === id)?.r.join),
  idle = () => S.stage.spaces.filter(s => !S.st.used.includes(s.id)),
  poseOf = s => ({ at: [...s.at, 0], ang: ANG[s.dir] });

// ---- 動き ----
// sec 秒かけて f(0〜1) を呼ぶ。面を読み直すと、途中の約束は、戻らないまま捨てられる
export function tween(sec, f, e = ease, key) {
  if (key) S.tweens = S.tweens.filter(t => t.key !== key); // 同じ物を動かす、前の動きは捨てる
  return new Promise(done => S.tweens.push({ t: 0, sec: Math.max(0.001, sec), f, e, done, key }));
}
export function stepTweens(dt) {
  for (const t of [...S.tweens]) {
    if (!S.tweens.includes(t)) continue;
    t.t += dt;
    const k = Math.min(1, t.t / t.sec);
    t.f(t.e(k));
    if (k < 1) continue;
    S.tweens.splice(S.tweens.indexOf(t), 1);
    t.done();
  }
}

// ---- 画面の大きさ ----
export const Z = { W: 0, H: 0, use: 0, dpr: 1, vid: 400, frame: 160, quality: V.quality }; // use 映像の枠より上の高さ、vid 映像の画素、frame 映像の枠の大きさ
export function resize() {
  Z.dpr = Math.min(Z.quality, devicePixelRatio || 1);
  Z.W = box.clientWidth;
  Z.H = box.clientHeight;
  Z.use = $('cams').getBoundingClientRect().top - main.getBoundingClientRect().top;
  box.width = Math.round(Z.W * Z.dpr);
  box.height = Math.round(Z.H * Z.dpr);
  Z.frame = Math.min((Math.min(innerWidth, 480) - 56) / 2, innerHeight * 0.21);
  Z.vid = Math.round(Z.frame * BIG * Z.dpr); // 枠の大きさが変わっても、いちばん大きいときに合わせておく
  glc.width = Math.max(box.width, Z.vid);
  glc.height = Math.max(box.height, Z.vid);
  if (S.stage && !S.open) S.view = wholeView();
}
export const wholeView = () => ({ az: 0, c: [0, 0, 0], sc: Math.min(Z.W * 0.075, Z.use * 0.058), cy: Z.use * 0.5 }),
  smallView = az => ({ az, c: [0.5, 0.5, 0.3], sc: Math.min(Z.W * 0.122, Z.use * 0.082), cy: Z.use * 0.487 });

export const copy = () => {
    const c = document.createElement('canvas');
    c.width = box.width;
    c.height = box.height;
    return c;
  },
  blit = c => c.drawImage(glc, 0, glc.height - box.height, box.width, box.height, 0, 0, box.width, box.height);

// 紙のざらつきを、四角の中に重ねる
export function grain(ctx, x, y, w, h) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = V.screenStr;
  ctx.fillStyle = ctx.createPattern(tex.laid.light, 'repeat');
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// 画面の点 (x, y) に見える、高さ z の場所
export function groundAt(x, y, z, v = cur.view) {
  const o = v.pr([0, 0, z]),
    a = v.pr([1, 0, z]).map((n, i) => n - o[i]),
    b = v.pr([0, 1, z]).map((n, i) => n - o[i]),
    d = a[0] * b[1] - a[1] * b[0],
    [dx, dy] = [x - o[0], y - o[1]];
  return [(dx * b[1] - dy * b[0]) / d, (dy * a[0] - dx * a[1]) / d, z];
}

// 撮る所(2マスと塔)を囲む四角。画面の上。q は置いた所、v は箱庭のカメラ
export function rectOf(s, q, v) {
  const t = s.side === 'L' ? 1 : -1,
    b = t > 0 ? 2 : -1,
    tall = ['plain', 'plaza'].includes(s.set) ? 0.75 : 1.2, // 人の背か、枠の高さ
    corners = hasTower(s)
      ? [[1, 0, 0], [1, 1, 0], [-1, 0, 1], [-1, 1, 1], [-1, b, 1.6], [0, b, 1.6], [0, b, 0]]
      : [[1, 0, 0], [1, 1, 0], [-1, 0, 0], [-1, 1, 0], [0.5, 0, tall], [0.5, 1, tall], [0, 0, tall], [0, 1, tall]],
    pts = corners.map(p => v.pr(toWorld(p, q))),
    x = pts.map(p => p[0]),
    y = pts.map(p => p[1]);
  return [Math.min(...x) - 5, Math.min(...y) - 5, Math.max(...x) + 5, Math.max(...y) + 5];
}
