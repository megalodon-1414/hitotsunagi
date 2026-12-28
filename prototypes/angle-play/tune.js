// 手触りの値。画面の右上のボタンから変えられる(端末に覚える)。どれも仮
//   [名前, 初めの値, 最小, 最大, 刻み]
export const TUNE = {
  turn: ['回す速さ(指1画素で何度)', 0.42, 0.15, 1, 0.01],
  pull: ['スナップの広さ(度。隣の画角との真ん中まで効く)', 90, 10, 90, 1],
  stick: ['スナップの粘り', 1.25, 0, 4, 0.25],
  spring: ['スナップの速さ', 10, 4, 30, 1],
  zoom: ['近づく・離れる長さ(秒)', 0.75, 0.2, 2, 0.05],
  white: ['白く消える長さ(秒)', 0.45, 0.1, 1.5, 0.05],
  land: ['空間が動いて着く長さ(秒)', 0.8, 0.2, 2, 0.05],
  walk: ['主人公が渡る速さ(マス/秒)', 3, 1, 8, 0.25],
  gap: ['主人公が続いて来る間隔(マス。0 は1人だけ)', 5, 0, 12, 0.5],
  fall: ['崩れて落ちる長さ(秒)', 1.3, 0.3, 3, 0.1],
  reach: ['待つ空間の道が見える長さ(マス)', 2, 1, 4, 0.25],
  pale: ['余った道の薄さ', 0.5, 0, 0.9, 0.05],
  guide: ['待っていると、ドローンが次の場所を示す(0 なし)', 1, 0, 1, 1],
  frame: ['撮る範囲の立体の枠(0 なし)', 1, 0, 1, 1],
  grid: ['マス目(0 なし)', 0, 0, 1, 1],
};
const KEY = 'hito-angle-play-3';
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
