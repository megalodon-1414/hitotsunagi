// 変わる値の置き場(S)と、画面の要素、どの部品も使う小さな計算
import { makeTextures } from '../../bridge/texture.js';
import { K } from '../../camera-space/base.js';
import { V, LG, FRAME, FX, G } from './config.js';

export const $ = id => document.getElementById(id),
  bx = $('box'),
  g = bx.getContext('2d'),
  cvL = $('camL'),
  cvR = $('camR'),
  bGo = $('go'),
  bUndo = $('undo'),
  elDone = $('done'),
  elMsg = $('msg');

export const tex = makeTextures(),
  glc = document.createElement('canvas');

export const ent = key => S.ents.find(e => e.key === key),
  lastEnt = () => (S.order.length ? ent(S.order[S.order.length - 1]) : ent('start'));

export const viewKey = () => ((S.phase === 'clear' || S.phase === 'done') && S.follow ? S.follow : lastEnt()).key; // いま左の枠に映しているカメラ

export const connected = e =>
  e.kind === 'start' ||
  (e.kind === 'space' && S.order.includes(e.key)) ||
  (e.kind === 'goal' && (S.phase === 'clear' || S.phase === 'done'));

// グラフィックマッチで、今は箱庭に無い空間か。窓が門に上書きされると、窓は消える(0055)
//   「繋げる」の演出では、門が書き込まれる所で入れ替わる。クリアの通しでは、主人公が窓の前に着くまでは窓があり、着いたら門に切り替わる(0040)
export function gone(e) {
  const st = S.st;
  if (!st || e.kind !== 'space') return false;
  const by = st.over[e.key],
    was = Object.keys(st.over).find(k => st.over[k] === e.key),
    clear = S.phase === 'clear';
  if (was !== undefined && clear && !passed(+was)) return true;
  if (by === undefined) return false;
  if (clear) return passed(e.key);
  if (S.fx && S.fx.key === by) return S.fx.stage > G.write || (S.fx.stage === G.write && (FX.kind === 'a' || S.fx.k >= 0.3)); // 砂嵐が枠いっぱいに広がったとき
  return true;
}
// クリアの通しで、空間 key の映像から次の映像へ、もう切り替わったか
const passed = key => {
  const i = S.walk.cuts.findIndex(q => q.cut === key);
  return i >= 0 && i < S.cutN;
};

// 重ねた画布:下の層 bx(風景)、中の層 glc(3D。人物とドローン)、上の層 over(枠と線)
export const main = document.querySelector('main'),
  over = document.createElement('canvas'),
  og = over.getContext('2d');

for (const c of [glc, over]) c.className = 'layer';
bx.after(glc, over); // 箱庭のすぐ上に重ねる(ほかの部品の並びに頼らない)

export function size(c, sq) {
  const dpr = Math.min(devicePixelRatio || 1, V.quality),
    W = c.clientWidth,
    H = sq ? W : c.clientHeight;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
  }
  return [dpr, W, H];
}

export function grain(c, ctx) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = V.screenStr;
  ctx.fillStyle = ctx.createPattern(tex.laid.light, 'repeat');
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.restore();
}

export const P2 = (x, y, z) => [(x - y) * K * S.geo.sc, ((x + y) / 2 - z) * S.geo.sc];

// 空間を囲む四角(画面の上)。階段のある空間は、床の全部を囲む
export function rectOf(e) {
  const pts = [],
    pad = V.frame.pad * S.geo.sc;
  for (const f of e.floors)
    for (const x of [e.pos[0] + f.a, e.pos[0] + f.a + 1])
      for (const y of [e.pos[1] + f.b, e.pos[1] + f.b + 1]) for (const z of [f.z, f.z + (e.frame ? FRAME.rect : V.frame.h)]) pts.push(P2(x, y, z));
  return {
    X0: Math.min(...pts.map(p => p[0])) - pad,
    X1: Math.max(...pts.map(p => p[0])) + pad,
    Y0: Math.min(...pts.map(p => p[1])) - pad,
    Y1: Math.max(...pts.map(p => p[1])) + pad,
  };
}

export const eyeOf = e => [e.cam.info.eye[0] + e.pos[0] - e.ref[0], e.cam.info.eye[1] + e.pos[1] - e.ref[1], e.cam.info.eye[2] - LG];

export const toBox = (c, dpr) => {
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.translate(S.geo.tx, S.geo.ty);
}; // 描く先の座標を、箱庭の座標に合わせる

// 変わる値は、全部ここに置く
export const S = {
  // ステージと、解いている途中の状態
  R: null, // 3D を描く係(bridge/gl.js)
  L: null, // ステージ(level.js の形)
  N: 6, // 箱庭の広さ
  order: [], // 繋いだ順
  st: null, // 今の順での、置き場所・道・道筋(level.js の stateOf)
  stN: 0, // 状態が変わった回数
  cand: null, // 右の枠の候補
  phase: 'play', // play 選んでいる / fx 繋げる演出 / fail 繋がらない / clear 通しで歩く / done 終わり
  phaseT0: 0,
  selT0: 0,
  fails: 0, // 繋がらなかった回数
  // 箱庭
  ents: [], // 空間(スタートとゴールを含む)
  roads: [],
  pool: [], // 道の立体の使い回し
  ext: {}, // まだ繋いでいない空間から延びる道(空間ごとに、入口の側 back と出口の側 fwd)。その映像の人物が歩く
  M: {}, // そのほかの立体(人物、マス目)
  // 主人公
  walk: null, // 歩く道筋(track.js)
  walkD: 0, // 道筋を進んだ距離。マイナスは、始まりの階段の上
  poseD: null, // 演出の間の、歩き方の距離と、その道筋
  poseTrack: null,
  selSnow: false, // 選んでいる映像が、繰り返しの切れ目(砂嵐)か
  follow: null, // クリアの通し再生で、今映しているカメラの空間
  cutN: 0, // クリアの通しで、グラフィックマッチの切り替わりをいくつ過ぎたか
  cutT: 0, // 切り替わりの前で立ち止まった時刻
  cutAt: 0, // 最後に切り替わった時刻と、その空間
  cutE: null,
  // 演出
  fx: null,
  fxTop: null,
  fxOff: null,
  // 描き方
  geo: { sc: 20, tx: 0, ty: 0 }, // 箱庭の縮尺と、画面上の原点
  pat: 2, // 見え方の案(PAT)
  light: true, // 軽くする作りを使う
  prev: 0,
  shKey: null, // 影と風景を描き直すかの目印
  sceneKey: null,
  lastBase: null,
  vidT: 0, // 映像を最後に撮った時刻と、回数
  vidN: 0,
  blankR: true,
  // 重さの計測
  cost: 0,
  rbCost: 0,
  lowered: 0,
  fpsN: 0,
  fpsT: 0,
  gapAvg: 0,
  gapN: 0,
  t00: 0,
};
