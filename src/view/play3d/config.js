// 見た目と動きの、決まった値。見た目の値(V)は、実験ページ prototypes/bridge-3d でユーザーが決めた設定の写し
// ほかの空間の人物の色(0060)。白黒にすると、主人公と同じ明るさになる
export const OTHER = { red: '#5a7986', part: '#445c66', black: '#242326' };

export const V = {
  walk: '#ffffff',
  side: '#ecaf99',
  shade: '#00171a',
  shadeAmount: 0.5,
  strength: 0.5,
  texScale: 1.5,
  bushAmount: 1,
  bump: 0.35,
  bg: '#e2e5ff',
  rail: { h: 0.1875, t: 0.0625 },
  legIn: 0.0625,
  period: 2,
  chip: 1,
  shadow: { color: '#006e73', alpha: 0.46, walk: 0.2, len: 0.76, angle: 11, soft: 2.3 },
  grain: 0.08,
  grainDark: 0.2,
  screenStr: 0.4,
  stain: { color: '#5f7f86', low: 0.45, lowH: 0.7, top: 0.3, topH: 0.8, step: 0.0625 },
  veg: { color: '#6f9a4c', amount: 0.3, size: 0.045, alpha: 0.6 },
  bush: { color: '#5f9440', size: 0.07, alpha: 0.8, speed: 1, amp: 0.012 },
  cell: { mode: 6, strength: 0.5, color: '#8a8f96', len: 0.34 },
  grid: { mode: 1, alpha: 0.2, len: 0.09, color: '#6f7890', w: 0.001 },
  leg: [0.5, 2.5, 0.9],
  frame: { color: '#e0412f', w: 1.5, pad: 0.04, h: 0.8, fan: 0.4 },
  cam: { color: '#ffc21a', size: 1.4 },
  video: { fov: 52, fade: 0.9, lift: 0.45 },
  quality: 2,
};

export const LG = 14; // 足の長さ

export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255),
  mixHex = (a, b, t) =>
    '#' +
    [1, 3, 5]
      .map(i =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');

// スタートとゴールは、扉ではなく階段(0059)。階段は、画面の真下(スタート)・真上(ゴール)へ延びる=マスの対角の向き。スタートは画面の外の下から上ってくる。ゴールは浮いたまま、階段が画面の外の上へ続く。スタートだけ、階段の始まりに門が立つ
//   地面の整え方:マスの角(階段の側)を、階段と同じ幅の踊り場で包む。マスの辺の残り(角から踊り場まで)に手すりを足して、階段の手すりへ繋ぐ
export const S2 = Math.SQRT1_2,
  RT = 1 / 16,
  RH = 3 / 16,
  CUT = 1 - S2,
  X0 = 0.75; // CUT:踊り場の辺が、マスの辺と出会う所(角から .707)

export const HH = 0.75; // 人物の背の高さ

export const TONE = [1.25, 0.98, 1.18],
  toneCss = hex => {
    const c = rgb(hex),
      l = c[0] * 0.213 + c[1] * 0.715 + c[2] * 0.072;
    return (
      'rgb(' +
      c.map(v => Math.round(255 * Math.max(0, Math.min(1, ((l + (v - l) * TONE[0]) * TONE[1] - 0.5) * TONE[2] + 0.5)))).join(',') +
      ')'
    );
  };

export const SNOWK = +(new URLSearchParams(location.search).get('snow') ?? localStorage.getItem('hito-snow') ?? 3); // 砂嵐の見え方(prototypes/snow/ で選ぶ)

// ---- 撮る場所を探す遊びの値(どれも仮。試作 prototypes/angle-play/ の tune.js で触って決めた初めの値) ----
export const T = {
  turn: 0.42, // 回す速さ(指1画素で何度)
  pull: 90, // スナップの広さ(度。隣の画角との真ん中まで効く)
  nudge: 25, // これより大きく回したら、元の画角へは戻らない(度)
  stick: 1.25, // スナップの粘り
  spring: 10, // スナップの速さ
  fly: 0.5, // 次を撮るドローンが、押した所へ飛ぶ長さ(秒)
  hint: 5, // 何も押さないとき、ドローンが次の撮る場所を示しに行くまで(秒)
  zoom: 0.75, // 近づく・離れる長さ(秒)
  white: 0.45, // ほかが白く消える長さ(秒)
  walk: 3, // 主人公が渡る速さ(マス/秒)
  fall: 1.3, // 崩れて落ちる長さ(秒)
  reach: 2, // 待つ空間の道が見える長さ(マス)
  pale: 0.5, // 余った道の薄さ
  clear: 6, // クリアで通して歩く速さ(マス/秒)
};
export const GAP = 4.5, // 空間を歩く人の間隔(マス)。どの画角でも、2人が同時に映らない
  PACE = 1.1, // その速さ(マス/秒)
  HOME = 15, // 全体の画面の向きでの、ドローンの方角(度)。カメラより少し右
  SMALL = { back: 3, up: 3, hex: 4.2 }, // 回す画面の、小さな箱庭の大きさ
  FAR = 3.6, // 回す画面での、見る点からドローンまでの距離(マス)
  BIG = 1.32, // 選んだときの、右の枠の大きさ(play3d/index.html の .pick と同じ値)
  VEIL = 0.4; // 箱庭(六角形)の外を白くする強さ
// 窓と門(グラフィックマッチと視線):同じ大きさの枠で、違いは腰壁だけ。白黒の映像では、同じ明るさになる
export const FRAME = { window: '#3f78c4', gate: '#d65846' };
export const HERO_PACE = 2.2, // 主人公が、スタートから道の先まで歩く速さ(マス/秒)
  CROWD = 5, // 次の主人公が来るまでの間隔(マス)。左の映像に、2人が同時に映らない広さ
  STUB = 1, // 道の先が、延びて消えるまでの長さ(マス)
  DROP = 1.2; // その先で小さく跳ねて落ち、見えなくなるまで(秒)
export const NEXT = '#e0412f', // 次の映像の色と、今の映像の色
  INK = '#2b2a27';

// 「繋げる」の演出(0061)の、段の長さ(秒)
//   join 枠が重なる/a 左の映像/lap 窓と門だけ、2つの映像を透かして重ねる/b 右の映像/sig 信号がドローンへ/absorb 空間が吸い込まれる/fly 飛ぶ/write 書き込む/back 信号が左の枠へ帰る
export const FX = { join: 0.5, a: 1.1, lap: 1.1, b: 1.9, sig: 0.7, absorb: 0.8, fly: 0.8, write: 0.8, back: 0.7 };
