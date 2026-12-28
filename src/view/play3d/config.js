// 見た目と動きの、決まった値。見た目の値(V)は、実験ページ prototypes/bridge-3d でユーザーが決めた設定の写し
// ほかの空間の人物の色(0060)。白黒にすると、主人公と同じ明るさになる
export const OTHER = { red: '#5a7986', part: '#445c66', black: '#242326' };

export const CLEARV = 2; // クリアで通して歩く速さ(歩きの何倍か)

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

// 階段の空間のカメラ(仮):床の真ん中から離す長さ(縦と横に、それぞれ)、浮く高さ、見る高さ(どちらも、床の高さの真ん中に応じて上がる)、画角
export const CAMT = { far: 2.5, z: 0.5, look: 0.15, fov: 46 };

// 窓と門(グラフィックマッチ。どれも仮):同じ大きさの枠で、違いは腰壁だけ。箱庭では色が違い、白黒の映像では同じ明るさになる
//   cam は、枠の内側のマスの角を原点に、枠が奥(-y)の辺に付くとしたときの、カメラの場所・見る点・画角。窓も門も同じ値なので、映像で枠が重なる
//   rect は、箱庭で空間を囲む枠の高さ。turn は、窓の前で枠の方へ向き直るのに使う距離(マス)
export const FRAME = {
  color: { window: '#3f78c4', gate: '#d65846' },
  cam: { eye: [1.12, -1.35, 0.78], target: [0.5, 0.05, 0.745], fov: 33 },
  rect: 1.22,
  turn: 0.22,
};
// 立ち止まる時間(秒):look 窓の映像の終わり、begin 門の映像の始まり、before・after クリアの通しで、窓が門に切り替わる前と後。snow 切り替わる所の砂嵐
export const HOLD = { look: 0.9, begin: 0.45, before: 0.6, after: 0.4, snow: 0.3 };

export const SLIDE = 520,
  WALK = 1.1,
  FAIL = 700,
  LG = 14; // 空間が動く時間(ミリ秒)、歩く速さ(マス/秒)、繋がらないときに揺れる時間、足の長さ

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

export const nameOf = v => (v[0] > 0 ? 'px' : v[0] < 0 ? 'nx' : v[1] > 0 ? 'py' : 'ny'),
  HVEC = { R: [0, -1], L: [-1, 0], r: [1, 0], l: [0, 1] };

// スタートとゴールは、扉ではなく階段(0059)。階段は、画面の真下(スタート)・真上(ゴール)へ延びる=マスの対角の向き。スタートは画面の外の下から上ってくる。ゴールは浮いたまま、階段が画面の外の上へ続く。スタートだけ、階段の始まりに門が立つ
//   地面の整え方:マスの角(階段の側)を、階段と同じ幅の踊り場で包む。マスの辺の残り(角から踊り場まで)に手すりを足して、階段の手すりへ繋ぐ
export const S2 = Math.SQRT1_2,
  RT = 1 / 16,
  RH = 3 / 16,
  CUT = 1 - S2,
  X0 = 0.75,
  INTRO = 2.6; // CUT:踊り場の辺が、マスの辺と出会う所(角から .707)

export const stairZ = (x, up) => (x > X0 ? ((up ? 1 : -1) * (Math.floor((x - X0) * 8) + 1)) / 8 : 0),
  stairEdge = t => [t.at[0] + t.dir[0] * 1.7, t.at[1] + t.dir[1] * 1.7, t.dir[0] / 1.8, t.dir[1] / 1.8]; // 階段の上での足の高さ(段ごと)、階段が先へ溶ける所

// 階段を上る(スタートは、階段の終わりを s=0 として s<0 が階段。ゴールは、階段の始まりを s=0 として s>0 が階段。s は水平に進んだ距離)。体は、段の真ん中を結んだ斜めの線に沿って上がり、足だけが段に着く
export const RUN = 1 / 8,
  HH = 0.75,
  rootZ = (s, up) => (up ? Math.max(0, s + RUN / 2) : Math.min(0, s - RUN / 2));

export const DOWN = { from: -Infinity, to: 0, run: RUN, h: HH },
  UP = { from: 0, to: Infinity, run: RUN, h: HH };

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

// 見え方の案(右上のボタンで切り替え):余白の広さ、六角形の線、枠の外を白くする強さ、映像の下に帯を敷くか
export const PAT = [
  { name: 'A 線あり・帯あり', margin: 0.03, line: true, veil: 0.65, panel: true },
  { name: 'B 線なし・映像が浮く', margin: 0.08, line: false, veil: 0.65, panel: false },
  { name: 'C 風景を濃く残す', margin: 0.08, line: false, veil: 0.4, panel: false },
  { name: 'D 線あり・映像が浮く', margin: 0.08, line: true, veil: 0.65, panel: false },
];

// 選択中の空間の人物:空間の中だけを繰り返し歩く(入口の辺の少し手前 → 出口の辺の少し先)。繰り返すたびに、一瞬の砂嵐を挟む
export const LOOPM = 0.25,
  SNOW = 0.28;

// 「繋げる」の演出の段(join.js)。名前と番号
export const G = { join: 0, a: 1, b: 2, sig: 3, absorb: 4, fly: 5, write: 6, grow: 7, back: 8, end: 9 };

// 演出の設定(0061)。window.__fx に先に入れた値を優先し、無い所だけを埋める。ページの側(設定の「Short FX」、見本 prototypes/connect-fx/ のつまみ)が後から変えても、そのまま効く
//   kind:a 消えて現れる / b ドローンが運ぶ。look:信号の膨らみの中身。a 墨のまま / b 砂嵐 / c 黄色に、ざらつき。sig1・sig2:信号の行き・帰り。dim:ほかを薄くする。t:各段の長さ(秒)
const fill = (o, d) => {
  for (const k in d) if (!(k in o)) o[k] = d[k];
  return o;
};
export const FX = (window.__fx = window.__fx || {});
fill(FX, { kind: 'b', look: 'b', sig1: true, sig2: true, dim: true, t: {} });
fill(FX.t, { join: 0.5, a: 1.1, b: 1.4, sig: 0.7, absorb: 0.8, fly: 0.9, write: 0.8, grow: 0.9, back: 0.7 });
