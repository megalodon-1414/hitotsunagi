// 箱庭の外の部品のうち、ボタンと枠の出し方、見え方の切り替え(番号や設定の紙は、ページ play3d/index.html の側)
import { PAT } from './config.js';
import { $, cvL, cvR, bGo, bUndo, elDone, S, main } from './state.js';

// ボタンと枠の出し方を、今の状態に合わせる
export function ui() {
  const playing = S.phase === 'play' || S.phase === 'fail' || S.phase === 'fx';
  $('ui').hidden = S.phase === 'done';
  elDone.hidden = S.phase !== 'done';
  bGo.disabled = S.phase !== 'play' || S.cand == null;
  bUndo.disabled = S.phase !== 'play' || !S.order.length;
  cvL.parentElement.className = 'cam' + (S.phase === 'fail' ? ' shake' : '');
  cvR.parentElement.className = 'cam' + (S.phase === 'fail' ? ' shake' : !playing ? ' off' : S.cand == null ? ' empty' : '');
}
export const setPat = i => {
  S.pat = (i + PAT.length) % PAT.length;
  main.classList.toggle('panel', PAT[S.pat].panel);
  $('pat').textContent = '見え方 ' + PAT[S.pat].name;
};
