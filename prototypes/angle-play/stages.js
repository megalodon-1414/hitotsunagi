// 画角を探す試作の面。ここを書き換えると、別の面になる(決まりの計算は rules.js、立体は build.js、流れは game.js)
//
// 座標:x が右下、y が左下、z が上。歩く向きは 'x'(-x、画面の左上へ)か 'y'(-y、画面の右上へ)。映像の左右は 'L' か 'R'
//   start・fixed の道:cells を順に歩く。in・out は、最初のマスに入る向きと、最後のマスから出る向き。z は高さ
//     exit は、その道の先に続く空間の置き場所。lr は、その道のカメラに映る主人公の向き(次の映像は、これと同じ向きでないと繋がらない)
//     cam は、その道を撮るカメラ(左の枠に出る)
//     最初のマスの入口に、受け皿が立つ。繋いだ道は、受け皿に届けばその道に乗り、届かなければ箱庭の壁に当たって崩れる
//   goal:道(cells)の先に、ゴールの階段(end のマス)が付く。入口は同じく受け皿
//   spaces:真っすぐな道と上り階段の空間。at は入口のマス、dir は歩く向き、side は塔ごしに撮ったときに歩く向き(塔はそのカメラの側に立つ)。箱庭から少しはみ出してもよい。伸びる道の通り道には置かない
//     stops は止まる画角。hide 塔で階段が隠れる(平らな道)/show 階段が映る(上り階段)/rev 反対側(左右が逆)
//   hint:次に押す空間を、この順に光らせる
const STOPS = ['hide', 'show', 'rev'];
const START = {
  end: [5, 5],
  cells: [[5, 4], [5, 3], [5, 2]],
  in: 'y',
  out: 'x',
  z: 0,
  exit: { at: [4, 2, 0], dir: 'x', lr: 'L' },
  cam: { eye: [7.4, 6.4, 1.9], target: [5.1, 2.6, 0.35], fov: 32 },
};

export const STAGES = {
  // 階段を隠す → 階段を見せる
  2: {
    name: 'A-02',
    start: START,
    fixed: [
      {
        id: 'low',
        cells: [[-2, 2], [-3, 2]],
        in: 'x',
        out: 'y',
        z: 0,
        exit: { at: [-3, 1, 0], dir: 'y', lr: 'R' },
        cam: { eye: [1.2, 4.1, 1.9], target: [-2.5, 1.9, 0.35], fov: 32 },
      },
    ],
    goal: { cells: [[-3, -2]], in: 'y', z: 2, end: [-3, -3] },
    spaces: [
      { id: 'A', at: [2, 6], dir: 'x', side: 'L', stops: STOPS },
      { id: 'B', at: [2, -2], dir: 'x', side: 'R', stops: STOPS },
    ],
    hint: ['A', 'B'],
  },
  // 例:1手だけの面(配置を差し替えられることの確かめ)。階段を隠して渡ると、低い道がそのままゴールへ続く
  1: {
    name: 'A-01',
    start: START,
    fixed: [],
    goal: { cells: [[-2, 2], [-3, 2]], in: 'x', out: 'y', z: 0, end: [-3, 1] },
    spaces: [{ id: 'A', at: [2, 6], dir: 'x', side: 'L', stops: STOPS }],
    hint: ['A'],
  },
};
