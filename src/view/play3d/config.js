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

// ---- 撮る場所を探す遊びの値(仮。触って決め直す) ----
export const T = {
  turn: 0.42, // 回す速さ(指1画素で何度)
  pull: 90, // スナップの広さ(度。隣の画角との真ん中まで効く)
  nudge: 25, // これより大きく回したら、元の画角へは戻らない(度)
  stick: 1.25, // スナップの粘り
  spring: 10, // スナップの速さ
  fly: 6, // 動かせるドローンが、押した所へ寄る速さ(大きいほど速い)
  trace: 18, // 指でなぞっている間に、指へ付いてくる速さ(遅れは 2÷この値 秒。18 で約0.1秒)
  near: [3.3, 4.3], // ドローンが撮る場所に近いと見なす距離(画面のマス)。ここで砂嵐が晴れきる/晴れ始める
  zoom: 0.75, // 近づく・離れる長さ(秒)
  white: 0.45, // ほかが白く消える長さ(秒)
  walk: 3, // 主人公が渡る速さ(マス/秒)
  stand: 0.8, // 重力の向きが変わって、壁の側へ起き上がる長さ(秒)
  fall: 1.3, // 崩れて落ちる長さ(秒)
  hurry: 4, // クリアの連続再生で、押している間の早送り(倍)
};
export const REACH = { back: 5, up: 8, stair: 4 }, // 待つカメラ空間の、手前と先に見える道の長さ(マス)。stair は、先が上り階段のとき
  PALE = 0.72, // その道の薄さ。カメラ空間のすぐ隣の1マスで、この薄さまで変わる
  RANGE = 2.9, // カメラ空間の人が歩く範囲(真ん中から前後に何マスか)
  PACE = 1.1, // その速さ(マス/秒)
  HOME = 15, // 全体の画面の向きでの、ドローンの方角(度)。カメラより少し右
  SMALL = { back: 3, up: 3, hex: 4.2 }, // 回す画面の、小さな箱庭の大きさ
  FAR = 3.9, // 回す画面での、見る点からドローンまでの距離(マス)
  BIG = 1.32, // 選んだときの、右の枠の大きさ(play3d/index.html の .pick と同じ値)
  VEIL = 0.4; // 箱庭(六角形)の外を白くする強さ
// 足が地の色へ溶ける [始まる深さ, 長さ, 強さ]。主人公の通る道がいちばん高く見えるよう、カメラ空間より長くする
export const LEGS = { hero: [2.3, 2.7, 1], cam: [0.55, 1.75, 1], near: [1.2, 2.6, 0.98] };
// 支柱:pale へ amount だけ寄せた色。low 待っている時の頭の低さ(道の面から)、arm 橋を受ける支えの、丸みの高さ
export const PIER = { pale: '#eef1fa', amount: 0.62, low: 1.25, arm: 0.9 };
// ドローンの色 [明, 中, 暗, 球を一周する線]。red 動かせる方、black 左の映像の方
export const DRONE = { red: ['#e88d6c', '#cd6040', '#96452f', '#33363d'], black: ['#656c77', '#40454e', '#282b31', '#cd6040'] };
// 窓と門(グラフィックマッチと視線):同じ大きさの枠で、違いは腰壁だけ。白黒の映像では、同じ明るさになる
export const FRAME = { window: '#3f78c4', gate: '#d65846' };
export const HERO_PACE = 2.2, // 主人公が、映像の終わりまで歩く速さ(マス/秒)
  HOLD = 0.475, // 道の終わりの、どれだけ手前で止まるか(マス)。左の映像も、ここで止まる
  HOLD_BEND = 0.12, // 最後のマスで曲がる道では、こちら
  STUB = 1; // 映像の中で、道の先が延びて消えるまでの長さ(マス)
export const NEXT = '#e0412f', // 次の映像の色と、今の映像の色
  INK = '#2b2a27';

// 「繋げる」の演出の、段の長さ(秒)
//   join 枠が重なる/a 左の映像/lap 窓と門だけ、左の映像が右の映像へ、溶けるように替わる(ディゾルブ)/b 右の映像/ruin カメラ空間が崩れる。その後、道が生える
export const HISS = [0.28, 0.3]; // 見返す時に挟む砂嵐 [そのままの長さ, 晴れていく長さ](秒)
export const FX = { join: 0.5, a: 0.65, lap: 1.8, ruin: 1.1, split: 0.5 };

// ---- 障害物の色 ----
export const OB = {
  wood: '#a98d78',
  iron: '#5a6488',
  roof: '#7fb0a6',
  bark: '#7d6455',
  leaf: ['#8fb075', '#a0bf84', '#7ea068'],
  cloth: ['#98a5cf', '#f3eeea', '#d9a08c'],
};
