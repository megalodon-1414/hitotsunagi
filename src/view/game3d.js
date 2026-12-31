// 遊べる版の入口:撮る場所を探す → 繋ぐ(0063)
//   全体の画面でドローンをカメラ空間へ飛ばす → 右の映像の枠を押して近づく → 左右に回して画角を探す → 「繋げる」→ 映った続きが本当の道になる
// ・決まりの計算は src/rules/find.js、面は src/data/find/(どちらも画面なし)
// ・中身は play3d/ に、役割ごとに分けてある(src/README.md)。ここは、始める所、操作、毎コマの順番だけ
// ・前の形(用意された2つの映像を選んで繋ぐ)は frozen/2026-12-28/ に残してある
import { createRenderer } from '../bridge/gl.js';
import { rawTex } from '../bridge/texture.js';
import { PACE, PACE_OUT, T, V, toneCss } from './play3d/config.js';
import { drawTurn, drawWhole } from './play3d/garden.js';
import { join } from './play3d/join.js';
import { beam, fans, framing, impacts, leads, pinAt, spots } from './play3d/marks.js';
import { live, ui } from './play3d/panel.js';
import { createParts } from './play3d/parts.js';
import { acting, sendTo, stepDrone, stepLap } from './play3d/people.js';
import { aim, back, load, see } from './play3d/play.js';
import { $, S, Z, box, cur, cvL, cvR, g, glc, groundAt, idle, lerp, main, poseOf, rectOf, resize, spaceOf, stepTweens, wrap } from './play3d/state.js';
import { enter, settle, turning } from './play3d/turn.js';
import { drawVideos } from './play3d/video.js';

// ---- 毎コマ ----
let last = 0,
  fps = 60,
  lowered = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const gap = Math.max(1, now - last),
    dt = Math.min(0.05, gap / 1000) * S.rate * (S.hurry && S.fx?.g === 'clear' ? T.hurry : 1);
  last = now;
  fps = lerp(fps, 1000 / gap, 0.05);
  // 遅い端末では、画面の細かさを下げる(上げ直さない)
  if ((S.mode === 'turn' || S.moving) && fps < 38 && Z.quality > 1 && now - lowered > 1500) {
    Z.quality = Math.max(1, Math.min(Z.quality, Z.dpr) - 0.5);
    lowered = now;
    resize();
  }
  S.time += dt;
  S.walk += dt * PACE * (S.out && S.mode === 'turn' && S.stop ? PACE_OUT : 1);
  stepTweens(dt);
  stepLap(dt);
  if (S.mode === 'turn') turning(dt);
  if (S.mode === 'whole') stepDrone(dt);
  live();
  drawVideos(now);
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (S.open) drawTurn(framing);
  else drawWhole();
  g.setTransform(Z.dpr, 0, 0, Z.dpr, 0, 0);
  impacts();
  beam();
  if (!S.open) fans();
  g.fillStyle = floor();
  g.fillRect(0, Z.use - 111, Z.W, Z.H);
  leads();
  if (!S.open && S.mode === 'whole') spots();
  if (S.dim > 0.01) {
    g.globalAlpha = 0.62 * S.dim;
    g.fillStyle = toneCss(V.bg);
    g.fillRect(0, 0, Z.W, Z.H);
    g.globalAlpha = 1;
  }
}
// 箱庭は、映像の枠の手前で、紙の色へ消えていく
function floor() {
  const k = g.createLinearGradient(0, Z.use - 111, 0, Z.use - 45),
    c = toneCss(V.bg);
  k.addColorStop(0, c.replace('rgb(', 'rgba(').replace(')', ',0)'));
  k.addColorStop(1, c);
  return k;
}

// ---- 操作 ----
// 押した所に、ほんのり波を出す。どこを押しても出る
main.addEventListener('pointerdown', e => {
  const el = document.createElement('i'),
    r = main.getBoundingClientRect();
  el.className = 'tap';
  el.style.left = e.clientX - r.left + 'px';
  el.style.top = e.clientY - r.top + 'px';
  el.onanimationend = () => el.remove();
  main.append(el);
  S.hurry = true;
}, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => (S.hurry = false), true);
let drag = null;
box.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, x0: e.clientX, y0: e.clientY, raw: S.raw, t: performance.now(), v: 0 };
  try {
    box.setPointerCapture(e.pointerId);
  } catch (_) {
    // 作り物の指(自動の確かめ)では、つかめないことがある
  }
});
box.addEventListener('pointermove', e => {
  if (!drag) return;
  if (S.mode === 'whole') {
    // 指でなぞると、ドローンがついてくる。指で隠れないよう、少し上を飛ぶ
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 12) return;
    drag.moved = true;
    const r = box.getBoundingClientRect();
    return send(e.clientX - r.left, e.clientY - r.top - 34, T.trace);
  }
  if (S.mode !== 'turn') return;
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
  } else if (S.mode === 'whole' && !d.moved) {
    const r = box.getBoundingClientRect();
    tap(e.clientX - r.left, e.clientY - r.top);
  }
});
box.addEventListener('pointercancel', () => (drag = null));
// 画面の点 (x, y) へ、ドローンを飛ばす。映像の枠の後ろには行かない
const send = (x, y, pace) => sendTo(groundAt(Math.max(16, Math.min(Z.W - 16, x)), Math.max(96, Math.min(Z.use - 70, y)), 1.4), pace);
// 全体の画面を押す:そこへドローンが飛ぶ。カメラ空間なら、その横へ。立っているピンなら、右の枠と同じで、近づく(仮)
function tap(x, y) {
  if (S.aim) {
    const [px, py] = pinAt(spaceOf(S.aim));
    if (Math.hypot(x - px, y - (py - 22)) < 28) return enter(S.aim);
  }
  const mid = r => Math.hypot(x - (r[0] + r[2]) / 2, y - (r[1] + r[3]) / 2);
  const hit = idle()
    .map(s => ({ s, r: rectOf(s, poseOf(s), cur.view), p: pinAt(s) }))
    .filter(({ r, p }) => (x > r[0] && x < r[2] && y > r[1] && y < r[3]) || Math.hypot(x - p[0], y - p[1] + 6) < 28)
    .sort((a, b) => mid(a.r) - mid(b.r))[0];
  if (hit) return aim(hit.s.id);
  send(x, y);
}
// 左の枠を押すと、その映像を始めから見る。箱庭の主人公も、一緒に歩き直す
cvL.parentElement.onclick = () => {
  if (S.mode === 'whole' || (S.mode === 'turn' && S.lap)) see(S.see);
};
// 右の枠を押すと、映っているカメラ空間へ近づく
cvR.parentElement.onclick = () => {
  if (S.mode === 'whole' && S.aim) enter(S.aim);
};
// 順番の印を押すと、その映像を見返す
$('prog').onclick = e => {
  const n = e.target.dataset?.n;
  if (n !== undefined && S.mode === 'whole' && +n < S.shots.length) see(+n);
};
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
  };
$('gear').onclick = () => sheet(true);
$('close').onclick = $('shade').onclick = () => sheet(false);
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
    n = [...S.order, ...S.later].indexOf(name) + 1;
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
  S.later = index.later || [];
  document.documentElement.style.setProperty('--paper', toneCss(V.bg));
  S.short = $('short').checked = kept('hito-find-short') === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : kept('hito-find-short') === '1';
  addEventListener('resize', resize);
  resize();
  await open(/^\d+$/.test(ask) ? [...S.order, ...S.later][ask - 1] || S.order[0] : ask);
  // 自動の確かめと、撮影のための入口
  window.__play = {
    ready: true,
    S,
    rate: v => (S.rate = v),
    state: () => ({ mode: S.mode, open: S.open, stop: S.stop, used: S.st.used, shots: S.shots.length, see: S.see, fails: S.fails, sig: S.sig, fx: S.fx && S.fx.g, gone: !!S.hero?.gone, busy: S.tweens.length, acting: acting(), aim: S.aim, stay: S.stay.length, fps: Math.round(fps) }),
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
