// 遊べる版の入口:撮る場所を探す → 繋ぐ(0063)
//   全体の画面で空間を押す → 近づいて、左右に回して画角を探す → 「繋げる」→ 映った続きが本当の道になる
// ・決まりの計算は src/rules/find.js、面は src/data/find/(どちらも画面なし)
// ・中身は play3d/ に、役割ごとに分けてある(src/README.md)。ここは、始める所、操作、毎コマの順番だけ
// ・前の形(用意された2つの映像を選んで繋ぐ)は frozen/2026-12-28/ に残してある
import { createRenderer } from '../bridge/gl.js';
import { rawTex } from '../bridge/texture.js';
import { T, V, toneCss } from './play3d/config.js';
import { drawTurn, drawWhole } from './play3d/garden.js';
import { fxMarks, fxSwell, join } from './play3d/join.js';
import { MARKS, frustum, highlights, impacts, leads, tags, views } from './play3d/marks.js';
import { ui } from './play3d/panel.js';
import { createParts } from './play3d/parts.js';
import { stepLap } from './play3d/people.js';
import { aim, back, load, see } from './play3d/play.js';
import { pathPoints, toWorld } from './play3d/space.js';
import { $, S, Z, box, cur, cvL, g, glc, groundAt, idle, lerp, poseOf, rectOf, resize, roadOf, spaceOf, stepTweens, wrap } from './play3d/state.js';
import { enter, settle, turning } from './play3d/turn.js';
import { drawVideos } from './play3d/video.js';

// ---- 毎コマ ----
let last = 0,
  fps = 60,
  lowered = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const gap = Math.max(1, now - last),
    dt = Math.min(0.05, gap / 1000) * S.rate;
  last = now;
  fps = lerp(fps, 1000 / gap, 0.05);
  // 遅い端末では、画面の細かさを下げる(上げ直さない)
  if ((S.mode === 'turn' || S.moving) && fps < 38 && Z.quality > 1 && now - lowered > 1500) {
    Z.quality = Math.max(1, Math.min(Z.quality, Z.dpr) - 0.5);
    lowered = now;
    resize();
  }
  S.time += dt;
  stepTweens(dt);
  stepLap(dt);
  if (S.mode === 'turn') turning(dt);
  drawVideos(now);
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (S.open) drawTurn(frustum);
  else drawWhole();
  g.setTransform(Z.dpr, 0, 0, Z.dpr, 0, 0);
  if (S.mode === 'whole') {
    highlights();
    // しばらく何も押さないと、次を撮るドローンが、次の撮る場所を自分で示しに行く
    S.quiet = S.aim ? 0 : S.quiet + dt;
    if (S.quiet > T.hint) aim(S.stage.hint.find(id => !S.st.used.includes(id)));
  }
  if (!S.open && (!S.fx || ['back', 'clear'].includes(S.fx.g))) views();
  if (S.fx && S.fx.id) fxMarks(dt, now);
  impacts();
  leads();
  tags();
  fxSwell(now);
}

// ---- 操作 ----
let drag = null;
box.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, x0: e.clientX, raw: S.raw, t: performance.now(), v: 0 };
  S.quiet = 0;
  try {
    box.setPointerCapture(e.pointerId);
  } catch (_) {
    // 作り物の指(自動の確かめ)では、つかめないことがある
  }
});
box.addEventListener('pointermove', e => {
  if (!drag || S.mode !== 'turn') return;
  const dx = e.clientX - drag.x,
    t = performance.now();
  if (!dx) return;
  if (!S.touched) {
    S.touched = true;
    ui();
  }
  S.raw += dx * T.turn; // 指を右へ動かすと、空間の手前側も右へ回る
  drag.v = lerp(drag.v, (dx * T.turn) / Math.max(8, t - drag.t), 0.5);
  drag.x = e.clientX;
  drag.t = t;
});
box.addEventListener('pointerup', e => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (S.mode === 'turn' && S.touched) {
    if (performance.now() - d.t < 80) S.raw += Math.max(-60, Math.min(60, d.v * 160)); // 払うと、少し先まで回る
    S.raw = settle(d.raw, S.raw); // どこで離しても、どれかの画角に止まる
  } else if (S.mode === 'whole' && Math.abs(e.clientX - d.x0) <= 12) {
    const r = box.getBoundingClientRect();
    tap(e.clientX - r.left, e.clientY - r.top);
  }
});
box.addEventListener('pointercancel', () => (drag = null));
// 空間 id へ:ドローンが飛んで行き、撮る範囲の枠を出してから、近づく
async function go(id) {
  S.mode = 'fx';
  ui();
  if (S.aim !== id) await aim(id);
  await enter(id);
}
// 全体の画面を押す:空間なら近づく。通った所なら、その映像を見返す。ほかの所なら、次を撮るドローンがそこへ飛び、近くに撮る場所があれば、そこを示す
function tap(x, y) {
  const mid = r => Math.hypot(x - (r[0] + r[2]) / 2, y - (r[1] + r[3]) / 2);
  const hit = idle()
    .map(s => ({ s, r: rectOf(s, poseOf(s), cur.view) }))
    .filter(({ r }) => x > r[0] - 12 && x < r[2] + 12 && y > r[1] - 12 && y < r[3] + 12)
    .sort((a, b) => mid(a.r) - mid(b.r))[0];
  if (hit) return go(hit.s.id);
  const spots = ({ road, m }) => (road ? pathPoints(roadOf(road)) : [0.5, -0.5].map(v => toWorld([v, 0.5, 0], m))),
    far = p => Math.hypot(...cur.view.pr(p).map((v, i) => v - [x, y][i])),
    near = S.shots.map((shot, i) => ({ i, d: Math.min(...spots(shot).map(far)) })).sort((a, b) => a.d - b.d)[0];
  if (near.d < 30) return see(near.i);
  const close = idle()
    .map(s => ({ id: s.id, d: mid(rectOf(s, poseOf(s), cur.view)) }))
    .sort((a, b) => a.d - b.d)[0];
  aim(close && close.d < S.view.sc * 4 ? close.id : null, groundAt(x, y, 1.2));
}
cvL.parentElement.onclick = () => {
  if (S.mode === 'whole') see(S.see ? S.see - 1 : S.shots.length - 1);
}; // 左の枠を押すと、1本ずつ前へ
$('go').onclick = join;
$('undo').onclick = back;
$('again').onclick = () => load(S.name, S.stage);
$('next').onclick = () => open(S.order[S.order.indexOf(S.name) + 1]);

// 設定の紙
const keep = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {
      // 覚えられない端末では、その場だけ効く
    }
  },
  kept = k => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  sheet = on => {
    $('sheet').hidden = $('shade').hidden = !on;
    $('fps').textContent = `${Math.round(fps)} / ×${Z.dpr}`;
  },
  markAs = n => {
    S.mark = MARKS[n] ? n : 0;
    $('mark').textContent = MARKS[S.mark][0];
  };
$('gear').onclick = () => sheet(true);
$('close').onclick = $('shade').onclick = () => sheet(false);
$('mark').onclick = () => {
  markAs((S.mark + 1) % MARKS.length);
  keep('hito-find-mark', S.mark);
};
$('short').onchange = e => {
  S.short = e.target.checked;
  keep('hito-find-short', S.short ? 1 : 0);
};

// ---- 始める ----
const data = f => fetch(new URL('../data/find/' + f + '.json', import.meta.url)).then(r => (r.ok ? r.json() : Promise.reject(new Error('面が読み込めない:' + f)))),
  img = src =>
    new Promise((ok, ng) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => ng(new Error('読み込めない:' + src));
      im.src = new URL('../../assets/tex/' + src, import.meta.url);
    });
async function open(name) {
  const stage = await data(name),
    n = S.order.indexOf(name) + 1;
  $('stage').textContent = n ? 'Stage ' + String(n).padStart(2, '0') : 'Test';
  load(name, stage);
}
try {
  S.R = createRenderer(glc);
  if (!S.R) throw new Error('3Dの表示(WebGL2)が使えません');
  const q = new URLSearchParams(location.search),
    ask = q.get('stage') || '1',
    [index, ao, nrm, metal] = await Promise.all([data('index'), ...['paving-ao.jpg', 'paving-normal.jpg', 'metal-mix.jpg'].map(img)]);
  S.R.texture('stone', rawTex(ao).light);
  S.R.texture('stoneN', nrm);
  S.R.texture('metal', rawTex(metal).light);
  S.P = createParts(S.R);
  S.order = index.order;
  document.documentElement.style.setProperty('--paper', toneCss(V.bg));
  const m = MARKS.findIndex(([k]) => k === (q.get('mark') || '').toUpperCase());
  markAs(m >= 0 ? m : +(kept('hito-find-mark') ?? 0));
  S.short = $('short').checked = kept('hito-find-short') === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : kept('hito-find-short') === '1';
  addEventListener('resize', resize);
  resize();
  await open(/^\d+$/.test(ask) ? S.order[ask - 1] || S.order[0] : ask);
  // 自動の確かめと、撮影のための入口
  window.__play = {
    ready: true,
    S,
    rate: v => (S.rate = v),
    state: () => ({ mode: S.mode, open: S.open, stop: S.stop, used: S.st.used, shots: S.shots.length, see: S.see, fails: S.fails, fx: S.fx && S.fx.g, gone: !!S.hero?.gone, busy: S.tweens.length, aim: S.aim, stay: S.stay.length, fps: Math.round(fps) }),
    at: id => {
      const [x0, y0, x1, y1] = rectOf(spaceOf(id), poseOf(spaceOf(id)), cur.view),
        r = box.getBoundingClientRect();
      return [r.left + (x0 + x1) / 2, r.top + (y0 + y1) / 2];
    },
    toStop: k => wrap(S.stops.find(s => s.k === k).d - S.raw) / T.turn, // その画角まで、指を何画素動かすか
  };
  requestAnimationFrame(frame);
} catch (e) {
  $('msg').textContent = 'この端末では表示できません:' + e.message;
  $('msg').hidden = false;
  console.error('遊べる版:', e.message);
}
