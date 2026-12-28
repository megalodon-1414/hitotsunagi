// 箱庭の外の部品:ボタン、映像の枠の表示、順番の印(0062)
import { $, S, cvL, cvR } from './state.js';

const set = (id, v) => {
  if ($(id).textContent !== String(v)) $(id).textContent = v;
};
export function ui() {
  const turn = S.mode === 'turn',
    done = S.mode === 'done',
    next = S.shots.length,
    total = 1 + S.stage.spaces.length * 2, // スタート、空間と受け皿の組、の数
    L = cvL.parentElement,
    R = cvR.parentElement;
  $('go').disabled = !(turn && S.stop);
  $('undo').disabled = !(turn || (S.mode === 'whole' && S.history.length));
  set('undoT', turn ? 'BACK' : 'UNDO');
  $('ui').hidden = done;
  $('done').hidden = !done;
  $('next').hidden = !done || !S.order[S.order.indexOf(S.name) + 1];
  $('bottom').classList.toggle('pick', S.focus);
  $('hintTurn').toggleAttribute('hidden', !turn || S.touched);
  L.classList.toggle('past', S.see < next - 1 && !S.end && !S.recv);
  R.classList.toggle('empty', !S.recv && !(turn && S.touched));
  set('noL', S.see);
  set('noR', Math.min(next, total - 1));
  set('idL', 'CAM ' + 'AB'[S.cam]);
  set('idR', 'CAM ' + 'AB'[1 - S.cam]);
  // 順番の印。塗りは繋いだ所、赤は次、輪は見返している所
  let h = '';
  for (let i = 0; i < total; i++) {
    const on = i < next,
      cls = [on && 'on', i === next && (S.focus || S.recv) && 'next', i % 2 === 0 && 'end', i === S.see && 'see'].filter(Boolean).join(' ');
    h += (i ? `<u class="${on ? 'on' : ''}"></u>` : '') + `<i class="${cls}" data-n="${i}"></i>`;
  }
  if ($('prog').innerHTML !== h) $('prog').innerHTML = h;
}
// 右の枠が、一瞬大きくなる(映像が決まった、の合図)
export function flash() {
  const el = cvR.parentElement;
  el.classList.remove('hit');
  void el.offsetWidth;
  el.classList.add('hit');
}
