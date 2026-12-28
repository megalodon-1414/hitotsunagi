// 遊べる版(橋の形・3D)の入口。上に箱庭、下に映像の枠2つ(左:最後に繋いだ映像、右:次に繋ぐ候補)、「繋げる」「巻き戻し」(0049)。
// ・決まりの計算は src/rules、ステージを遊べる形に直すのは level.js(どちらも画面なし)
// ・中身は play3d/ に、役割ごとに分けてある(src/README.md)。ここは、始める所、操作、毎コマの順番だけ
// ・箱庭の場所は見た目の場所。歩く面を高さ 0 に置き、足は下へ伸ばして地の色に溶かす。六角形の外は見せない
// ・まだ無いこと:繋がらないときの見せ方、カメラごとの置き場所、梯子など真上・真下の動き
import { orthoVP, createRenderer } from '../bridge/gl.js';
import { gridPlane } from '../bridge/mesh.js';
import { SUN } from '../bridge/paint.js';
import { THEMES } from '../bridge/rule.js';
import { rawTex } from '../bridge/texture.js';
import { K } from '../camera-space/base.js';
import { heroWalkFrames } from '../character/hero.js';
import { buildLevel, stateOf } from './level.js';
import { OTHER, PAT, V, mixHex, INTRO, HH } from './play3d/config.js';
import { lookOf, sceneOf, drawGarden, makeEnts, makeBlocks } from './play3d/garden.js';
import { fxStep, fxHero, fxMarks, fxSwell } from './play3d/join.js';
import { marks } from './play3d/marks.js';
import { setPat } from './play3d/panel.js';
import { heroAt, peopleOf } from './play3d/people.js';
import { tick, select, connect, undo, again, setState } from './play3d/play.js';
import { $, bx, glc, S, over, size, og, toBox, P2, rectOf, eyeOf, gone, cvL, bGo, bUndo, elMsg, ent, viewKey } from './play3d/state.js';
import { drawVideos } from './play3d/video.js';

// 画面の大きさに、画布と箱庭の縮尺を合わせる
function fitScreen() {
  const [dpr, W, H] = size(bx);
  for (const c of [glc, over])
    if (c.width !== bx.width || c.height !== bx.height) {
      c.width = bx.width;
      c.height = bx.height;
    }
  // 箱庭の下に、カメラが出られる余白を空ける
  const sc = Math.min((W * (1 - 2 * PAT[S.pat].margin)) / (2 * S.N * K), (H - $('bottom').offsetHeight) / (2 * S.N + 2.6));
  S.geo = { sc, tx: W / 2, ty: (S.N + 0.8) * sc };
  return { dpr, W, H, vp: orthoVP(sc, S.geo.tx, S.geo.ty, W, H), vpt: [0, 0, glc.width, glc.height] };
}

// 重さの表示と、画面の細かさの調整(実際のコマの間隔で決める。始めの3秒は見ない。45コマの平均が毎秒30コマを切ったら 0.25 下げ、上げ直さない)
function measure(now, t0, gap) {
  S.cost = S.cost * 0.9 + (performance.now() - t0) * 0.1;
  S.fpsN++;
  if (now - S.fpsT > 1000) {
    $('fps').textContent =
      `${Math.round((S.fpsN * 1000) / (now - S.fpsT))} fps・描く時間 ${S.cost.toFixed(1)} ms・細かさ ${V.quality}${S.light ? '' : '・軽量化なし'}`;
    S.fpsN = 0;
    S.fpsT = now;
  }
  if (now - S.t00 <= 3000 || now - S.lowered <= 3000 || gap >= 3000) return;
  S.gapAvg += gap;
  S.gapN++;
  const avg = S.gapAvg / S.gapN;
  if (S.gapN < 45 && !(S.gapN >= 6 && avg > 120)) return; // とても重いときは、6コマで判断して 0.5 下げる
  if (avg > 34 && V.quality > 1) {
    V.quality = Math.max(1, V.quality - (avg > 120 ? 0.5 : 0.25));
    S.lowered = now;
  }
  S.gapAvg = 0;
  S.gapN = 0;
}

// ---- 毎コマ ----
// 軽くする作り(docs/research/web-performance.md):
//   ・動かない風景(橋、足、茂み、マス目、枠の外の白)は、下の層(#box)に1枚の絵として取っておく。描き直すのは、空間が動く間、繋がりや見え方や大きさが変わったとき、茂みが揺れる刻み(毎秒4回)
//   ・毎コマ描くのは、人物とドローンだけ(中の層。3D の画面をそのまま見せる。写し直さない)。枠・引出し線・パルス・砂嵐は、上の層に線で描く
//   ・映像は毎秒12コマ。2つあるときは、半コマずらして交代で撮る
//   ・色の調子(彩度・明るさ・コントラスト)は、画面全体のフィルターではなく、描くときに計算する
function frame(now) {
  const t0 = performance.now(),
    gap = now - S.prev,
    dt = Math.min(0.1, gap / 1000);
  S.prev = now;
  tick(now, dt);
  fxStep(now);
  if (!S.t00) S.t00 = now;
  const scr = fitScreen(),
    look = lookOf(now, scr.dpr),
    scene = sceneOf(now);
  const w = S.fx ? fxHero(now) : heroAt(),
    people = peopleOf(now, dt, w);
  drawGarden(now, scr, look, scene); // 1 風景
  drawVideos(now, w, look, scene, people); // 2 映像
  S.R.draw([...people, ...scene.cams, ...scene.frames], { vp: scr.vp, viewport: scr.vpt, look }); // 3 人物とドローン:毎コマ。ほかの物の上から、はっきり描く。窓と門の枠も、人物との前後が合うように、ここでもう1度描く
  og.setTransform(1, 0, 0, 1, 0, 0);
  og.clearRect(0, 0, over.width, over.height);
  toBox(og, scr.dpr);
  marks(og, now, scr.W);
  if (S.fx) fxMarks(og, now, scr.W);
  fxSwell(now, scr.W, scr.H); // 4 枠、引出し線、パルス、砂嵐
  measure(now, t0, gap);
  requestAnimationFrame(frame);
}

// ---- 操作 ----
bx.addEventListener('pointerdown', ev => {
  if (!S.L) return;
  const r = bx.getBoundingClientRect(),
    x = ev.clientX - r.left - S.geo.tx,
    y = ev.clientY - r.top - S.geo.ty;
  const hit = S.ents
    .filter(e => e.kind === 'space' && !S.order.includes(e.key))
    .find(e => {
      const q = rectOf(e),
        c = P2(...eyeOf(e));
      return (x > q.X0 - 6 && x < q.X1 + 6 && y > q.Y0 - 6 && y < q.Y1 + 6) || Math.hypot(x - c[0], y - c[1]) < 22;
    }); // 空間か、そのカメラを押す
  if (hit) select(hit.key);
});

cvL.parentElement.addEventListener('click', () => {
  if (S.phase === 'play' && S.walk) S.walkD = S.walk.from;
}); // 左の映像を押す:最後の映像を、もう1度だけ見る

bGo.addEventListener('click', connect);
bUndo.addEventListener('click', undo);
$('again').addEventListener('click', again);

$('pat').addEventListener('click', () => setPat(S.pat + 1));
// 数字を押すと、軽くする作りを切って、前の重さと見比べられる
$('fps').addEventListener('click', () => {
  S.light = !S.light;
});

// ---- 始める ----
const img = src =>
  new Promise((ok, ng) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ng(new Error('読み込めない:' + src));
    im.src = new URL('../../assets/tex/' + src, import.meta.url);
  });

const q = new URLSearchParams(location.search),
  stageNo = (q.get('stage') || '1').padStart(2, '0');

try {
  S.R = createRenderer(glc);
  const [stage, ao, nrm, metal] = await Promise.all([
    fetch(new URL(`../data/stages/${stageNo}.json`, import.meta.url)).then(r => r.json()),
    img('paving-ao.jpg'),
    img('paving-normal.jpg'),
    img('metal-mix.jpg'),
  ]);
  S.R.texture('stone', rawTex(ao).light);
  S.R.texture('stoneN', nrm);
  S.R.texture('metal', rawTex(metal).light);
  Object.assign(THEMES.arch.col, {
    walk: V.walk,
    cap: V.side,
    side: V.side,
    sideD: mixHex(V.side, V.shade, V.shadeAmount),
    rail: V.side,
    railD: mixHex(V.side, V.shade, V.shadeAmount),
  });
  THEMES.arch.ins = V.legIn;
  THEMES.arch.rh = V.rail.h;
  THEMES.arch.rt = V.rail.t;
  const an = ((-45 + V.shadow.angle) * Math.PI) / 180;
  SUN[0] = V.shadow.len * Math.cos(an);
  SUN[1] = V.shadow.len * Math.sin(an);
  S.R.setSun();
  setPat(+(q.get('look') || 2));
  S.L = buildLevel(stage);
  S.N = S.L.size;
  S.R.setLight([0, 0, -2], S.N * 2);
  S.M.other = heroWalkFrames(OTHER, HH, 16).map(d => S.R.mesh(d));
  S.M.grid = S.R.mesh(gridPlane(0.004, [-S.N, S.N, -S.N, S.N]));
  S.ents = makeEnts();
  S.M.blocks = makeBlocks();
  S.walkD = -INTRO;
  if (S.L.problems.length) {
    elMsg.textContent = 'このステージは、まだ遊べません:' + S.L.problems.join(' / ');
    elMsg.hidden = false;
  }
  setState(stateOf(S.L, S.order), false);
  S.prev = performance.now();
  requestAnimationFrame(frame);
  // 確かめ用(tools/check):空間の画面上の場所、今の状態。前の見た目の遊べる版と同じ形
  window.__play = {
    ready: true,
    at: key => {
      const r = bx.getBoundingClientRect(),
        b = rectOf(ent(key));
      return [r.left + S.geo.tx + (b.X0 + b.X1) / 2, r.top + S.geo.ty + (b.Y0 + b.Y1) / 2];
    },
    state: () => ({
      order: S.order.slice(),
      cand: S.cand,
      phase: S.phase,
      fails: S.fails,
      goal: S.st.goal,
      problems: S.L.problems,
      spaces: S.ents.filter(e => e.kind === 'space').length,
    }),
    select,
    connect,
    undo,
    again,
    view: viewKey,
    gone: () => S.ents.filter(gone).map(e => e.key),
    fx: () => (S.fx ? S.fx.stage : -1),
  };
} catch (e) {
  elMsg.textContent = 'この端末では表示できません:' + e.message;
  elMsg.hidden = false;
  console.error('新しい見た目の遊べる版:', e.message);
}
