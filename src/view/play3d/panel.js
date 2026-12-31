// 箱庭の外の部品:ボタン、映像の枠の表示、順番の印
import { acting } from './people.js';
import { $, S, cvL, cvR, main } from './state.js';

const set = (id, v) => {
  if ($(id).textContent !== String(v)) $(id).textContent = v;
};
// 映像の枠の右上の印
const ICONS = {
  play: '<path d="M6 4.2v11.6L16 10z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  fast: '<path d="M2.5 4.6v10.8L10 10zM10 4.6v10.8L17.5 10z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>',
  pause: '<rect x="5" y="4" width="3.6" height="12" rx="1" fill="currentColor"/><rect x="11.4" y="4" width="3.6" height="12" rx="1" fill="currentColor"/>',
  rec: '<circle cx="10" cy="10" r="7.6" fill="none" stroke="var(--next)" stroke-width="1.6"/><circle cx="10" cy="10" r="4.4" fill="var(--next)"/>',
};
const icon = (id, name) => {
  const el = $(id);
  if (el.dataset.n === String(name)) return;
  el.dataset.n = name;
  el.innerHTML = name ? `<svg viewBox="0 0 20 20">${ICONS[name]}</svg>` : '';
};
// 毎コマ:映像が動いているか、ドローンが近いかで変わる所だけ
export function live() {
  const fx = S.fx && S.fx.g,
    R = cvR.parentElement,
    near = S.mode === 'whole' && !!S.aim,
    shown = S.recv || S.open || near || (S.mode === 'fx' && S.close); // 演出の間も、映像が出ていれば砂嵐の表示にしない
  icon('icL', fx === 'clear' && S.hurry ? 'fast' : fx === 'a' || (S.solo && S.hero?.walking) || S.end || acting() ? 'play' : 'pause');
  icon('icR', fx === 'b' ? 'play' : S.solo ? 'pause' : !S.recv && shown ? 'rec' : '');
  R.classList.toggle('empty', !shown && !S.end);
}
export function ui() {
  const turn = S.mode === 'turn',
    done = S.mode === 'done',
    fx = S.fx && S.fx.g,
    next = S.shots.length,
    total = 1 + S.stage.spaces.length * 2; // スタート、空間と受け皿の組、の数
  $('go').disabled = !turn; // 寄った最初の画角でも押せる。失敗を見てから回す流れにするため
  $('undo').disabled = !(turn || (S.mode === 'whole' && S.history.length));
  set('undoT', turn ? 'BACK' : 'UNDO');
  $('ui').hidden = done;
  $('done').hidden = !done;
  $('hold').hidden = !(S.end && !done);
  main.classList.toggle('end', S.end && !done);
  $('next').hidden = !done || !S.order.includes(S.name) || S.name === S.order.at(-1);
  $('bottom').classList.toggle('pick', S.focus);
  main.classList.toggle('calm', fx === 'ruin' || fx === 'grow'); // 箱庭を見せる間は、映像とボタンを薄くする
  $('hintTurn').toggleAttribute('hidden', !turn || S.touched);
  cvL.parentElement.classList.toggle('past', S.see < next - 1 && !S.end && !S.recv);
  set('noL', S.see);
  set('noR', Math.min(next, total - 1));
  live();
  // 順番の印。塗りは繋いだ所、赤は次、輪は見返している所
  let h = '';
  for (let i = 0; i < total; i++) {
    const on = i < next,
      cls = [on && 'on', i === next && (S.focus || S.recv) && 'next', i % 2 === 0 && 'end', i === S.see && 'see'].filter(Boolean).join(' ');
    h += (i ? `<u class="${on ? 'on' : ''}"></u>` : '') + `<i class="${cls}" data-n="${i}"></i>`;
  }
  if ($('prog').innerHTML !== h) $('prog').innerHTML = h;
  $('prog').classList.toggle('long', S.stage.spaces.length > 2);
}
// 右の枠が、一瞬大きくなる(映像が決まった、の合図)
export function flash() {
  const el = cvR.parentElement;
  el.classList.remove('hit');
  void el.offsetWidth;
  el.classList.add('hit');
}
