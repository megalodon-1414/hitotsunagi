// 手触りの値。画面の右上のボタンから変えられる(端末に覚える)。どれも仮
//   [名前, 初めの値, 最小, 最大, 刻み]
export const TUNE = {
  turn: ['回す速さ(指1画素で何度)', 0.42, 0.15, 1, 0.01],
  pull: ['スナップが効く幅(度)', 24, 6, 50, 1],
  stick: ['スナップの粘り', 2, 0, 5, 0.25],
  spring: ['スナップの速さ', 13, 4, 30, 1],
  zoom: ['近づく・離れる長さ(秒)', 0.75, 0.2, 2, 0.05],
  white: ['白く消える長さ(秒)', 0.45, 0.1, 1.5, 0.05],
  land: ['空間が動いて着く長さ(秒)', 0.8, 0.2, 2, 0.05],
  walk: ['主人公が渡る速さ(マス/秒)', 3, 1, 8, 0.25],
  fall: ['崩れる長さ(秒)', 1.1, 0.3, 3, 0.1],
  reach: ['待つ空間の道が見える長さ(マス)', 2.2, 1.2, 6, 0.1],
  guide: ['次の行き先を光らせる', 1, 0, 1, 1],
};
const KEY = 'hito-angle-play';
export const T = Object.fromEntries(Object.entries(TUNE).map(([k, v]) => [k, v[1]]));
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k in T) if (Number.isFinite(saved[k])) T[k] = saved[k];
} catch (e) {
  // 覚えた値が読めないときは、初めの値のまま
}
export const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(T));
  } catch (e) {
    // 覚えられない端末では、その場だけ効く
  }
};
export const reset = () => {
  for (const k in T) T[k] = TUNE[k][1];
  save();
};
