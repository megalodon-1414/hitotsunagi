// 撮る場所の型。空間の形ごとに、手を離すと止まる画角と、そこで撮った映像の意味を決める
//   座標は、原点のマス (0,0) から -x へ歩く向き、side 'L'(塔が +y の側)で書く。side 'R' は、左右を入れ替えて使う
//   ahead 空間に本当にある続き('road' 平らな道、'stair' 上り階段、'bend' 曲がる道)
//   stops:flip 映像での左右が逆になる/up 続きが上り階段だと想像される(false は平らな道)/cam カメラの場所・見る点・画角
//     match 前の映像の、同じ名前の形と重なる(グラフィックマッチ)/meet 前の映像の主人公を、見返している(視線)
//   型を足すときは、立体を src/view/play3d/parts.js の SHAPES に、マスを src/rules/find.js の camCells に足す
export const SETS = {
  // 道だけ。教えるのは左右の向きだけ
  plain: {
    ahead: 'road',
    stops: {
      fore: { flip: false, up: false, cam: { eye: [-1.6, 4.6, 1.9], target: [-0.2, 0.5, 0.45], fov: 34 } }, // 斜め前から。人が、右の手前へ歩いてくる(面1の左の映像は、左の奥へ去る。ちょうど反対)
      rev: { flip: true, up: false, cam: { eye: [4.9, -2.6, 2.1], target: [-0.2, 0.3, 0.35], fov: 27 } }, // 反対側から
    },
  },
  // 手前に塔、その奥に上り階段。塔ごしに撮ると階段が隠れて、平らな道が続くように見える
  tower: {
    ahead: 'stair',
    stops: {
      hide: { flip: false, up: false, cam: { eye: [-0.5, 6.5, 0.9], target: [0.6663, 0.5, 0.45], fov: 30 } }, // 塔ごし
      show: { flip: false, up: true, cam: { eye: [3.4, 5.4, 4.0], target: [-0.45, 0.6, 0.6], fov: 32 } }, // 塔より右の、高い所から見下ろす。塔は手前に残り、階段が左上へ登って見える
      rev: { flip: true, up: true, cam: { eye: [1.2, -5.4, 1.9], target: [0.1, 0.6, 0.55], fov: 32 } }, // 反対側
    },
  },
  // 手前に塔、その奥で道が曲がる(side 'L' なら、塔と反対の右へ)。塔ごしに撮ると、まっすぐ続くように見える
  bend: {
    ahead: 'bend',
    stops: {
      hide: { flip: false, up: false, cam: { eye: [-0.5, 6.5, 0.9], target: [0.6663, 0.5, 0.45], fov: 30 } },
      show: { flip: false, up: false, bend: true, cam: { eye: [4.9, 3.6, 2.6], target: [-0.45, 0.35, 0.35], fov: 27 } },
      rev: { flip: true, up: false, bend: true, cam: { eye: [1.2, -5.4, 1.9], target: [0.1, 0.6, 0.55], fov: 32 } },
    },
  },
  // 道の途中に門。門は、入口のマスの、進む先の辺に立つ
  gate: {
    ahead: 'road',
    stops: {
      same: { flip: true, up: false, match: 'frame', cam: { eye: [-2.95, -0.3, 1.25], target: [0.35, 0.5, 0.6], fov: 30 } }, // 窓と同じ角度。形が重なる
      slant: { flip: true, up: false, cam: { eye: [-0.9, -3.0, 1.3], target: [0.2, 0.5, 0.6], fov: 32 } }, // 横から。門がつぶれる
      mirror: { flip: false, up: false, cam: { eye: [-2.95, 1.3, 1.25], target: [0.35, 0.5, 0.6], fov: 30 } }, // 反対の斜めから。傾きが逆
    },
  },
  // 橋の途中の、円形の広場。真上から撮ると丸、斜めからだとつぶれる。真ん中は、入口のマスの真ん中
  //   画角と離れは、崩れた壁を真横から撮るカメラと揃える(src/view/play3d/circle.js の EYE)。丸の大きさが、2つの映像で同じになる
  plaza: {
    ahead: 'road',
    stops: {
      slant: { flip: true, up: false, cam: { eye: [3.2, -2.6, 2.3], target: [0.45, 0.5, 0.05], fov: 30 } },
      top: { flip: false, up: false, match: 'circle', cam: { eye: [0.5, 0.95, 9.035], target: [0.5, 0.5, 0], fov: 19.6 } },
    },
  },
  // 歩きながら、窓の外を見る。窓は入口のマスの横の辺(side 'L' は -y、'R' は +y)
  look: {
    ahead: 'road',
    stops: {
      back: { flip: false, up: false, cam: { eye: [0.9, 4.4, 1.1], target: [0.5, 0.3, 0.6], fov: 28 } }, // 後ろから。顔が見えず、歩くだけに見える
      same: { flip: true, up: false, cam: { eye: [-1.1, -1.7, 0.85], target: [0.64, 0, 0.62], fov: 30 } }, // 主人公と同じ向きを見る
      face: { flip: true, up: false, meet: true, cam: { eye: [2.1, -1.7, 0.85], target: [0.36, 0, 0.62], fov: 30 } }, // 見返す
    },
  },
};
export const stopsOf = space => space.stops || Object.keys(SETS[space.set].stops); // stops で、使う画角を絞れる
