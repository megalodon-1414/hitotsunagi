// 各ページをスマホの縦向きの大きさで開き、エラー・fps・画面を確かめる。
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { startServer } from './server.mjs';

const OUT = 'check-output';
const VIEW = { width: 390, height: 844 };   // スマホの縦向き
const CPU_SLOWDOWN = 4;                       // CPUを遅くする倍率
const FPS_MIN = Number(process.env.FPS_MIN || 0); // 0なら記録だけ

// 確かめるページ。試作やゲーム本体ができたら、ここに足す。
// play:'none' は開いて待つだけ。遊ばせる動きは、試作ができたときに PLAYERS に足す。
const PAGES = [
  { name: 'top', file: 'index.html', play: 'none', seconds: 2 },
  { name: 'box-size', file: 'prototypes/box-size/index.html', play: 'none', seconds: 2 },
  { name: 'routes', file: 'prototypes/routes/index.html', play: 'none', seconds: 3 },
  { name: 'camera', file: 'prototypes/camera/index.html', play: 'none', seconds: 3 },
  { name: 'link', file: 'prototypes/link/index.html', play: 'none', seconds: 3 },
  { name: 'sketch', file: 'prototypes/sketch/index.html', play: 'sketch', seconds: 2 },
  { name: 'play', file: 'play/index.html', play: 'play', seconds: 2 },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ name: 'find-' + n, file: `play3d/index.html?stage=${n}`, play: 'find', seconds: 1 })),
  { name: 'frozen', file: 'frozen/2026-12-28/play3d/index.html', play: 'play3d', seconds: 2 },
  { name: 'frozen-2', file: 'frozen/2026-12-28/play3d/index.html?stage=2', play: 'stairs3d', seconds: 1 },
  { name: 'frozen-4', file: 'frozen/2026-12-28/play3d/index.html?stage=4', play: 'match3d', seconds: 1 },
  { name: 'snow', file: 'prototypes/snow/index.html', play: 'none', seconds: 2 },
  { name: 'connect-fx', file: 'prototypes/connect-fx/index.html', play: 'none', seconds: 2 },
  { name: 'bridge-look', file: 'prototypes/bridge-look/index.html', play: 'look', seconds: 2 },
  { name: 'bridge-3d', file: 'prototypes/bridge-3d/index.html', play: 'look3d', seconds: 2 },
  { name: 'hero', file: 'prototypes/hero/index.html', play: 'none', seconds: 3 },
  { name: 'angle-play', file: 'prototypes/angle-play/index.html', play: 'angle', seconds: 1 },
  { name: 'bridge-set', file: 'prototypes/bridge-look/set.html', play: 'none', seconds: 2 },
];

// GitHub の機械で1ページにかかった秒数(2026-12-30 の記録)。組分けの重さにだけ使う。ずれていても、確かめる中身は変わらない
const SECONDS = {
  top: 4, 'box-size': 4, routes: 5, camera: 5, link: 5, sketch: 9, play: 25,
  'find-1': 119, 'find-2': 122, 'find-3': 81, 'find-4': 235, 'find-5': 160, 'find-6': 161, 'find-7': 200, 'find-8': 300, 'find-9': 110,
  frozen: 103, 'frozen-2': 356, 'frozen-4': 128,
  snow: 4, 'connect-fx': 26, 'bridge-look': 12, 'bridge-3d': 155, hero: 15, 'angle-play': 226, 'bridge-set': 5,
};

// ページごとの遊ばせ方。(page, seconds, shot) を受け取る。shot(名前) で画面を撮れる。
const PLAYERS = {
  none: async (page, seconds) => { await page.waitForTimeout(seconds * 1000); },
  // 画角を探す試作:空間を押す → 指で回して止める → 間違えると崩れて戻る → 左右が逆だとぶつかって崩れる → 正しく繋いでゴール → もう一度
  angle: async (page, seconds, shot) => {
    await page.waitForFunction(() => window.__angle && window.__angle.ready);
    const state = () => page.evaluate(() => window.__angle.state()), until = f => page.waitForFunction(f, null, { timeout: 90000 });
    const want = async (what, f) => { const st = await state(); if (!f(st)) await page.evaluate(m => console.error(m), `画角を探す試作:${what}。今の状態 ${JSON.stringify(st)}`); };
    const turning = () => until(() => window.__angle.state().mode === 'turn'), whole = () => until(() => window.__angle.state().mode === 'whole');
    const tap = async id => { const [x, y] = await page.evaluate(k => window.__angle.at(k), id); await page.mouse.click(x, y); await turning(); };
    const turn = async k => {
      for (let i = 0; i < 8; i++) {
        const dx = await page.evaluate(k => window.__angle.toStop(k), k); if (Math.abs(dx) < 2) break;
        const m = Math.max(-150, Math.min(150, dx)); await page.mouse.move(195 - m / 2, 300); await page.mouse.down(); await page.mouse.move(195 + m / 2, 300, { steps: 3 }); await page.waitForTimeout(120); await page.mouse.up();
      }
      await page.waitForFunction(k => window.__angle.state().stop === k, k, { timeout: 30000 });
    };
    await until(() => window.__angle.state().busy === 0); await page.evaluate(() => window.__angle.rate(3)); await shot('start');
    await page.evaluate(() => { window.__angle.S.lonely = 99; }); await until(() => window.__angle.state().point === 'A' && window.__angle.state().busy === 0); await shot('point');   // 待っていると、ドローンが次の場所を示す
    await tap('A');
    for (const dx of [60, 130, 130, -90]) { await page.mouse.move(195, 300); await page.mouse.down(); await page.mouse.move(195 + dx, 300, { steps: 3 }); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForFunction(() => window.__angle.state().stop, null, { timeout: 30000 }); }   // どこで離しても、どれかの画角に止まる
    await turn('show'); await shot('show'); await page.click('#go'); await until(() => window.__angle.state().mode === 'fx'); await turning();
    await want('間違えると、崩れて、回す画面へ戻る', st => st.open === 'A' && st.used.length === 0);
    await turn('hide'); await shot('hide'); await page.click('#go'); await whole(); await want('階段を隠すと、低い道に届く', st => st.used.join() === 'A' && st.shots === 3 && st.see === 2); await shot('low');
    await page.click('#wrapL'); await until(() => window.__angle.state().busy === 0); await want('左の枠を押すと、前の映像を見返す', st => st.see === 1); await shot('past');
    await page.click('#undo'); await want('巻き戻せる', st => st.used.length === 0); await tap('A'); await turn('hide'); await page.click('#go'); await whole();
    await tap('B'); await turn('rev'); await page.click('#go'); await until(() => window.__angle.S.spark); await shot('meet'); await turning(); await want('左右が逆だと、ぶつかって崩れ、回す画面へ戻る', st => st.used.length === 1 && st.open === 'B' && !st.gone);
    await turn('show'); await page.click('#go'); await until(() => window.__angle.state().mode === 'done'); await want('ゴールに着く', st => st.used.join() === 'A,B'); await shot('done');
    await page.evaluate(() => window.__angle.rate(1)); await page.click('#again'); await whole(); await want('もう一度遊べる', st => st.used.length === 0);
    await page.waitForTimeout(seconds * 1000);
  },
  // 遊べる版(撮る場所を探す → 繋ぐ):面ごとに、間違いと正解を、画面を押して最後まで通す。[空間, 画角, 起きること]
  //   fail ぶつかるか壁に当たって崩れ、回す画面へ戻る/off 形が重ならず、回す画面へ戻る/ok 受け皿に届く/done ゴールに着く
  find: async (page, seconds, shot) => {
    await page.waitForFunction(() => window.__play && window.__play.ready);
    const FLOWS = {
      turn: [['A', 'fore', 'fail'], ['A', 'rev', 'done']],
      hide: [['A', 'show', 'fail'], ['A', 'hide', 'done']],
      both: [['A', 'hide', 'fail'], ['A', 'show', 'ok'], 'see', ['B', 'hide', 'done']],
      bend: [['B', 'hide', 'ok'], 'undo', ['A', 'hide', 'ok'], ['B', 'show', 'done']],
      match: [['A', 'fore', 'ok'], ['B', 'slant', 'fail'], ['B', 'same', 'done']],
      pier: [['A', 'hide', 'fail'], ['A', 'show', 'ok'], ['B', 'rev', 'fail'], ['B', 'fore', 'done']],
      usual: [['A', 'hide', 'ok'], 'undo', ['A', 'show', 'ok'], ['B', 'show', 'ok'], ['C', 'show', 'fail'], ['C', 'hide', 'done']],
      gravity: [['A', 'slant', 'fail'], ['A', 'top', 'done']],
      gaze: [['A', 'back', 'fail'], ['A', 'face', 'done']],
    };
    const name = await page.evaluate(() => window.__play.S.name), state = () => page.evaluate(() => window.__play.state()), until = f => page.waitForFunction(f, null, { timeout: 90000 });
    const want = async (what, f) => { const st = await state(); if (!f(st)) await page.evaluate(m => console.error(m), `遊べる版の面 ${name}:${what}。今の状態 ${JSON.stringify(st)}`); };
    const turn = async k => {
      for (let i = 0; i < 8; i++) {
        const dx = await page.evaluate(k => window.__play.toStop(k), k); if (Math.abs(dx) < 2) break;
        const m = Math.max(-150, Math.min(150, dx)); await page.mouse.move(195 - m / 2, 300); await page.mouse.down(); await page.mouse.move(195 + m / 2, 300, { steps: 3 }); await page.waitForTimeout(120); await page.mouse.up();
      }
      await page.waitForFunction(k => window.__play.state().stop === k, k, { timeout: 30000 });
    };
    if (!FLOWS[name]) return page.evaluate(m => console.error(m), `遊べる版の面 ${name}:確かめ方(FLOWS)が無い`);
    await shot('start'); await page.evaluate(() => window.__play.rate(6));
    let used = 0, fails = 0;
    if (name === 'turn') {   // 指でなぞると、ドローンがついてくる
      const at = () => page.evaluate(() => window.__play.S.dr.p.join()), p0 = await at(); await page.mouse.move(300, 200); await page.mouse.down(); await page.mouse.move(220, 180, { steps: 4 }); await page.waitForTimeout(400); await page.mouse.up(); if (await at() === p0) await want('なぞっても、ドローンが動かない', () => false);
    }
    for (const step of FLOWS[name]) {
      if (step === 'undo') { await page.click('#undo'); used--; await want('巻き戻せる', st => st.used.length === used && st.shots === 1); continue; }
      if (step === 'see') {
        await page.evaluate(() => window.__play.rate(.5)); await page.click('#camL'); await want('左の枠を押すと、今の映像を始めから見る', st => st.see === st.shots - 1 && st.acting); await page.evaluate(() => window.__play.rate(6));
        await page.click('#prog i:nth-of-type(2)'); await want('上の順番の印を押すと、前の映像を見返す', st => st.see === 1 && st.shots === 3); continue;
      }
      const [id, stop, end] = step;
      if ((await state()).mode === 'whole') {
        // カメラ空間を押すと、ドローンが横へ飛び、ピンが立つ。まだ近づかない。右の映像の枠を押すと、近づく
        const [x, y] = await page.evaluate(k => window.__play.at(k), id); await page.mouse.click(x, y); await page.waitForFunction(k => window.__play.state().aim === k, id, { timeout: 90000 });
        await want('カメラ空間を押しただけでは、近づかない', st => st.mode === 'whole'); await shot(`${id}-near`);
        await page.click('#camR'); await until(() => window.__play.state().mode === 'turn'); await want('近づいたら、最初から画角に止まっていて、繋げられる', st => st.stop); if (await page.isDisabled('#go')) await want('「繋げる」が押せない', () => false);
      }
      await turn(stop); await shot(`${id}-${stop}`);
      if (name === 'match' && stop === 'same') {   // 2つの映像の上のほう(人物の頭より上)で、枠の暗い所が、どれだけ重なるか
        const overlap = () => page.evaluate(() => { const px = id => { const o = document.createElement('canvas'), x = o.getContext('2d'); o.width = o.height = 100; x.drawImage(document.getElementById(id), 0, 0, 100, 100); return x.getImageData(0, 0, 100, 30).data; }, A = px('camL'), B = px('camR'); let i = 0, u = 0; for (let k = 0; k < A.length; k += 4) { const a = A[k] < 110, b = B[k] < 110; i += a && b; u += a || b; } return u > 300 ? i / u : 0; });
        let same = 0; for (let i = 0; i < 40 && (same = await overlap()) < .9; i++) await page.waitForTimeout(500);
        if (same < .9) await want(`窓と門の枠が、映像で重なっていない(${same.toFixed(2)})`, () => false);
      }
      await page.click('#go'); await until(() => window.__play.state().mode === 'fx');
      if (end === 'done') { await until(() => window.__play.state().mode === 'done'); used++; await want('ゴールに着く', st => st.used.length === used && st.fails === fails); }
      else if (end === 'ok') { await until(() => window.__play.state().mode === 'whole'); used++; await want('受け皿に届く', st => st.used.length === used && st.see === st.shots - 1); }
      else { await until(() => window.__play.state().mode === 'turn' && window.__play.state().stop); fails++; await want('間違えると、同じ空間の回す画面へ戻る', st => st.used.length === used && st.fails === fails && st.open === id && st.stop === stop); }
    }
    await shot('done');
    if (['usual', 'gravity'].includes(name) && !await page.isHidden('#next')) await want('最後の面と、リンクでだけ開ける面には、NEXT が出ない', () => false);
    if (name === 'gaze') await want('見返されると、元の人が窓の前に残る', st => st.stay === 1);
    await page.evaluate(() => window.__play.rate(1));
    if (name === 'turn') { await page.click('#next'); await until(() => window.__play.S.name === 'hide'); await want('次の面へ進める', st => st.mode === 'whole' && !st.used.length); }
    else { await page.click('#again'); await want('もう一度遊べる', st => st.mode === 'whole' && !st.used.length && !st.stay); }
    await page.waitForTimeout(seconds * 1000);
  },
  // 橋を3Dで描く実験:3つの描き方を切り替える → 空間を繋ぐ(足が消えて、着いてから現れるか)→ 回す
  look3d: async (page, seconds, shot) => {
    await page.waitForFunction(() => window.__look3d && window.__look3d.ready);
    if (!await page.evaluate(() => window.__look3d.gl)) await page.evaluate(() => console.error('橋を3Dで描く実験:この環境では WebGL2 が使えず、3D を確かめられない'));
    await page.waitForTimeout(seconds * 1000); await shot('start');
    for (const m of ['A', 'C', 'B']) { await page.evaluate(k => window.__look3d.set('mode', k), m); await page.waitForTimeout(400); }
    await page.click('#go'); await page.waitForTimeout(700);
    const mid = await page.evaluate(() => window.__look3d.state()); if (mid.legA > .05) await page.evaluate(m => console.error(m), `橋を3Dで描く実験:動いている間に、足が消えていない(${mid.legA})`);
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => window.__look3d.state()); if (st.moving || st.off[0] !== 0 || st.legA < .95) await page.evaluate(m => console.error(m), `橋を3Dで描く実験:着いた後の状態がおかしい ${JSON.stringify([st.off, st.legA])}`);
    await shot('joined'); await page.click('#turn'); await page.waitForTimeout(700);
    // 調整パネル:設定を変える → 書き出す → 読み込む、で同じ設定に戻るか
    const same = await page.evaluate(() => { const L = window.__look3d; L.set('H', 3); L.set('arch.side', '#8fa3b5'); L.set('shadow.soft', 2); L.set('shadow.angle', 20); L.set('noise.grain', .3); L.set('shadow.dither', true); L.set('shade.color', '#203060'); L.set('video.fade', 1); L.set('chip', 2); L.set('veg.amount', .6); L.set('arch.bush', 2); L.set('cell.mode', 2); L.set('grid.alpha', .6); L.set('grid.mode', 3); L.set('leg.len', 4); L.set('cam.pole', .04); L.set('cam.prop', 'down'); L.set('cell.len', .2); L.set('quality', 1.5); L.set('frame.style', 2); L.set('frame.color', '#2a6fdb'); L.set('frame.fan', .7); L.set('cam.color', '#c8d2e0'); L.set('cam.dx', 2); L.set('cam.dy', 1); L.set('cam.top', 2.5); L.set('legIn', .125); L.set('rail.h', .25); L.set('cam.armYaw', 200); L.set('cam.tilt', -8); L.set('stain.step', .125); const a = L.dump(); L.load(JSON.parse(a)); return L.dump() === a; });
    if (!same) await page.evaluate(() => console.error('橋を3Dで描く実験:書き出した設定を読み込んでも、同じ設定に戻らない'));
    await page.waitForTimeout(500); await shot('tuned');
    // ステージ1(箱庭)の場面:空間を繋いで、解いた場所に着くか
    await page.evaluate(() => { const L = window.__look3d; L.load({}); L.set('scene', 'stage'); }); await page.waitForTimeout(600); await shot('stage');
    await page.click('#go'); await page.waitForTimeout(1900); await page.click('#sel'); await page.waitForTimeout(300);
    const sg = await page.evaluate(() => window.__look3d.state()); if (sg.scene !== 'stage' || sg.moving || !sg.spaces.length || sg.spaces.some(o => o[0] !== 0 || o[1] !== 0)) await page.evaluate(m => console.error(m), `橋を3Dで描く実験:ステージ1で、空間が解いた場所に着いていない ${JSON.stringify(sg.spaces)}`);
    await shot('stage-joined');
    await page.evaluate(() => window.__look3d.set('scene', 'parts')); await page.waitForTimeout(600); await shot('parts'); await page.click('#ang'); await page.waitForTimeout(300); const an = await page.evaluate(() => window.__look3d.angles().length); if (an < 10) await page.evaluate(m => console.error(m), `橋を3Dで描く実験:画角の案が読めていない(${an})`);
  },
  // 橋の見た目の実験:空間を繋ぐ(模様が滑る間も動くか)→ 設定をいくつか切り替える → 空間を回す
  look: async (page, seconds, shot) => {
    await page.waitForFunction(() => window.__look && window.__look.ready);
    await page.waitForTimeout(seconds * 1000); await shot('start');
    await page.click('#go'); await page.waitForTimeout(1700);
    const st = await page.evaluate(() => window.__look.state()); if (st.moving || st.off[0] !== 0) await page.evaluate(m => console.error(m), `橋の見た目:繋いだ後、空間が道の先に着いていない ${JSON.stringify(st.off)}`);
    await page.evaluate(() => { const L = window.__look; L.set('range', true); L.set('period', 2); L.set('line', 1); L.set('mode', 'overlay'); L.set('fixed', 'chunk'); });
    await page.waitForTimeout(600); await shot('joined');
    await page.click('#turn'); await page.click('#go'); await page.waitForTimeout(1700);
  },
  // 遊べる版:ステージ1を、画面を押して最後まで通す。繋がらない組 → 巻き戻し → 正しい順 → ゴールの映像を繋ぐ → クリア
  play: async (page, seconds, shot) => {
    await page.waitForFunction(() => window.__play && window.__play.ready);
    const state = () => page.evaluate(() => window.__play.state());
    const want = async (what, f) => { const st = await state(); if (!f(st)) await page.evaluate(m => console.error(m), `遊べる版:${what}。今の状態 ${JSON.stringify(st)}`); };
    const tap = async key => { const [x, y] = await page.evaluate(k => window.__play.at(k), key); await page.mouse.click(x, y); };
    const settle = () => page.waitForFunction(() => window.__play.state().phase !== 'fx', null, { timeout:20000 });   // 演出が終わるまで待つ(前の見た目の版では、すぐ通る)
    await want('遊べる状態で始まる', st => st.problems.length === 0 && st.phase === 'play' && st.cand === null);
    await shot('start');
    await tap(1); await want('空間を押すと、右の枠の候補になる', st => st.cand === 1);
    await page.click('#go'); await want('向きの合わない映像は繋がらない', st => (st.phase === 'fail' || st.fails > 0) && st.order.length === 0);   // fails:繋がらなかった回数(新しい見た目の版。揺れが短く、確かめる前に終わることがある)
    await page.waitForFunction(() => window.__play.state().phase === 'play');
    await tap(0); await page.click('#go'); await settle(); await want('1つ目が繋がる', st => st.order.join() === '0' && st.cand === null);
    await page.waitForTimeout(900); await shot('one');
    await page.click('#undo'); await want('巻き戻せる', st => st.order.length === 0); await page.waitForTimeout(700);
    await tap(0); await page.click('#go'); await settle(); await page.waitForTimeout(700);
    await tap(1); await page.click('#go'); await settle(); await want('ゴールに届くと、右の枠がゴールの映像になる', st => st.order.join() === '0,1' && st.goal && st.cand === 'goal');
    await page.waitForTimeout(seconds * 1000); await shot('goal');
    await page.click('#go'); await want('ゴールの映像を繋ぐと、通しで歩き始める', st => st.phase === 'clear');
    await page.waitForTimeout(3000); await shot('clear');
    await page.waitForFunction(() => window.__play.state().phase === 'done', null, { timeout: 60000 });
  },
  // 遊べる版(新しい見た目):上と同じ流れを、演出の終わりまで通す。演出の段、クリアで映るカメラの順、もう一度、も確かめる
  play3d: async (page, seconds, shot) => {
    await page.waitForFunction(() => window.__play && window.__play.ready);
    const state = () => page.evaluate(() => window.__play.state());
    const ng = m => page.evaluate(t => console.error('遊べる版(新しい見た目):' + t), m);
    const want = async (what, f) => { const st = await state(); if (!f(st)) await ng(`${what}。今の状態 ${JSON.stringify(st)}`); };
    const tap = async key => { const [x, y] = await page.evaluate(k => window.__play.at(k), key); await page.mouse.click(x, y); };
    const settle = () => page.waitForFunction(() => window.__play.state().phase === 'play', null, { timeout: 60000 });
    const text = id => page.textContent('#' + id);
    // 演出の段と、左の枠に映るカメラを、変わるたびに書き留める
    await page.evaluate(() => { const S = window.__seen = { fx: [], view: [] }, put = (a, v) => { if (a[a.length - 1] !== v) a.push(v); }; const f = () => { put(S.fx, window.__play.fx()); put(S.view, window.__play.view()); requestAnimationFrame(f); }; f(); });
    await want('遊べる状態で始まる', st => st.problems.length === 0 && st.phase === 'play' && st.cand === null);
    await shot('start');
    await tap(1); await want('空間を押すと、右の枠の候補になる', st => st.cand === 1);
    await page.click('#go'); await want('向きの合わない映像は繋がらない', st => st.fails > 0 && st.order.length === 0); await settle();
    await tap(0); await page.click('#go'); await want('繋がる映像では、演出が始まる', st => st.phase === 'fx');
    await page.waitForTimeout(3500); await shot('fx'); await settle(); await want('1つ目が繋がる', st => st.order.join() === '0' && st.cand === null);
    const fx = await page.evaluate(() => window.__seen.fx.filter(v => v >= 0)); if (fx[fx.length - 1] !== 8 || fx.some((v, i) => i && v < fx[i - 1])) await ng(`演出の段が、順に最後まで進んでいない ${fx}`);
    await shot('one');
    // 設定:演出を短くする
    await page.click('#gear'); await page.click('label:has(#short)'); await page.click('#close');
    await page.click('#undo'); await want('巻き戻せる', st => st.order.length === 0); await page.waitForTimeout(700);
    await tap(0); await page.click('#go'); await settle(); await tap(1); await page.click('#go'); await settle();
    await want('ゴールに届くと、右の枠がゴールの映像になる', st => st.order.join() === '0,1' && st.goal && st.cand === 'goal');
    await page.waitForTimeout(500); if (await text('noL') !== '2' || await text('noR') !== '3') await ng(`モニターの順番の数字がおかしい ${await text('noL')},${await text('noR')}`);
    await shot('goal');
    await page.evaluate(() => { window.__seen.view.length = 0; });
    await page.click('#go'); await want('ゴールの映像を繋ぐと、通しで歩き始める', st => st.phase === 'clear');
    await page.waitForTimeout(3000); await shot('clear');
    await page.waitForFunction(() => window.__play.state().phase === 'done', null, { timeout: 90000 });
    const seen = await page.evaluate(() => window.__seen.view.join()); if (!seen.endsWith('start,0,1,goal')) await ng(`クリアで、カメラが順に映っていない ${seen}`);
    await shot('done'); await page.click('#again'); await want('もう一度で、始めに戻る', st => st.phase === 'play' && st.order.length === 0);
  },
  // 遊べる版のステージ2(階段):間違った順で行き止まり → 巻き戻し → 設計の順でクリアまで。演出は短くする
  stairs3d: async (page, seconds, shot) => {
    await page.evaluate(() => localStorage.setItem('hito-ui2-short', '1')); await page.reload();
    await page.waitForFunction(() => window.__play && window.__play.ready);
    await page.evaluate(() => { window.__frames = 0; const tick = () => { window.__frames++; requestAnimationFrame(tick); }; tick(); });
    const state = () => page.evaluate(() => window.__play.state()), ng = m => page.evaluate(t => console.error('遊べる版のステージ2:' + t), m);
    const want = async (what, f) => { const st = await state(); if (!f(st)) await ng(`${what}。今の状態 ${JSON.stringify(st)}`); };
    const tap = async key => { const [x, y] = await page.evaluate(k => window.__play.at(k), key); await page.mouse.click(x, y); };
    const settle = () => page.waitForFunction(() => window.__play.state().phase === 'play', null, { timeout: 60000 });
    const join = async key => { await tap(key); await page.click('#go'); await settle(); };
    await want('遊べる状態で始まる', st => st.problems.length === 0 && st.phase === 'play'); await shot('start');
    await tap(1); await page.click('#go'); await want('左へ上る映像は、スタートには繋がらない', st => st.fails === 1 && !st.order.length); await settle();
    await join(2); await want('別の空間も、映像が合えば繋がる', st => st.order.join() === '2' && !st.goal);
    await page.click('#undo'); await page.waitForTimeout(700);
    await join(0); await join(1); await want('階段どうしが繋がる', st => st.order.join() === '0,1'); await shot('stairs');
    await join(2); await want('ゴールに届く', st => st.goal && st.cand === 'goal');
    await page.evaluate(() => { const v = window.__view = [], f = () => { const x = window.__play.view(); if (v[v.length - 1] !== x) v.push(x); requestAnimationFrame(f); }; f(); });
    await page.click('#go'); await page.waitForFunction(() => window.__play.state().phase === 'done', null, { timeout: 90000 });
    const seen = await page.evaluate(() => window.__view.join()); if (!seen.endsWith('start,0,1,2,goal')) await ng(`クリアで、カメラが順に映っていない ${seen}`);
  },
  // 遊べる版の窓 → 門(グラフィックマッチ):はみ出して繋がらない順 → 窓と門の枠が映像で重なるか → 窓が消えて門になる → 巻き戻すと窓に戻る → クリアまで
  match3d: async (page, seconds, shot) => {
    await page.evaluate(() => localStorage.setItem('hito-ui2-short', '1')); await page.reload();
    await page.waitForFunction(() => window.__play && window.__play.ready);
    await page.evaluate(() => { window.__frames = 0; const tick = () => { window.__frames++; requestAnimationFrame(tick); }; tick(); });
    const state = () => page.evaluate(() => window.__play.state()), ng = m => page.evaluate(t => console.error('遊べる版の窓と門:' + t), m);
    const want = async (what, f) => { const st = await state(); if (!f(st)) await ng(`${what}。今の状態 ${JSON.stringify(st)}`); };
    const gone = async (what, v) => { const g = await page.evaluate(() => window.__play.gone().join()); if (g !== v) await ng(`${what}。消えている空間「${g}」`); };
    const tap = async key => { const [x, y] = await page.evaluate(k => window.__play.at(k), key); await page.mouse.click(x, y); };
    const settle = () => page.waitForFunction(() => window.__play.state().phase === 'play', null, { timeout: 60000 });
    const join = async key => { await tap(key); await page.click('#go'); await settle(); };
    await want('遊べる状態で始まる', st => st.problems.length === 0 && st.phase === 'play'); await shot('start');
    await join(1); await want('窓は、回して置かれる', st => st.order.join() === '1'); await shot('turned');
    await tap(2); await page.click('#go'); await want('門が箱庭からはみ出すと、繋がらない', st => st.fails === 1 && st.order.join() === '1'); await settle();
    await page.click('#undo'); await page.waitForTimeout(700);
    await join(0); await join(1); await tap(2); await want('門が候補になる', st => st.cand === 2); await page.waitForTimeout(2500); await shot('window');
    // 2つの映像の上のほう(人物の頭より上)で、枠の暗い所が、どれだけ重なるか
    const overlap = () => page.evaluate(() => { const px = id => { const o = document.createElement('canvas'), x = o.getContext('2d'); o.width = o.height = 100; x.drawImage(document.getElementById(id), 0, 0, 100, 100); return x.getImageData(0, 0, 100, 45).data; }, A = px('camL'), B = px('camR'); let i = 0, u = 0; for (let k = 0; k < A.length; k += 4) { const a = A[k] < 110, b = B[k] < 110; i += a && b; u += a || b; } return u > 500 ? i / u : 0; });
    let same = 0; for (let i = 0; i < 40 && (same = await overlap()) < .9; i++) await page.waitForTimeout(500);   // 遅い機械では、映像が出そろうまで時間がかかる。出そろうまで待つ(最長20秒)
    if (same < .9) await ng(`窓と門の枠が、映像で重なっていない(${same.toFixed(2)})`);
    await gone('繋ぐ前は、窓がある', '');
    await page.click('#go'); await settle(); await want('門が繋がり、ゴールに届く', st => st.order.join() === '0,1,2' && st.goal && st.cand === 'goal'); await gone('門に上書きされて、窓が消える', '1'); await shot('gate');
    await page.click('#undo'); await want('巻き戻せる', st => st.order.join() === '0,1' && !st.goal); await gone('巻き戻すと、窓に戻る', ''); await page.waitForTimeout(700);
    await join(2);
    await page.evaluate(() => { const v = window.__view = [], f = () => { const x = window.__play.view() + (window.__play.state().phase === 'clear' ? ':' + window.__play.gone().join() : ''); if (v[v.length - 1] !== x) v.push(x); requestAnimationFrame(f); }; f(); });
    await page.click('#go'); await page.waitForFunction(() => window.__play.state().phase === 'done', null, { timeout: 90000 });
    const seen = await page.evaluate(() => window.__view.filter(x => x.includes(':')).join(' ')); if (!seen.includes('start:2') || !seen.includes('1:2') || !seen.includes('2:1') || !seen.includes('goal:1')) await ng(`クリアで、窓が門に切り替わっていない ${seen}`);
  },
  // ステージのスケッチ:カメラ空間を2つ塗り、実線と波線を引く
  sketch: async (page, seconds, shot) => {
    await page.evaluate(() => localStorage.clear());
    await page.reload(); await page.waitForTimeout(500);
    await page.evaluate(() => { window.__frames = 0; const tick = () => { window.__frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    const box = await page.locator('#cv').boundingBox();
    const at = async (a, b) => page.evaluate(([a, b]) => { const p = ctr(a, b); return p; }, [a, b]);
    const tap = async (a, b) => { const [x, y] = await at(a, b); await page.mouse.click(box.x + x, box.y + y); };
    await page.keyboard.press('1');
    await tap(7, 7); await tap(6, 7); await tap(5, 7);
    await page.keyboard.press('n'); await tap(1, 7); await tap(0, 7); await tap(0, 6); await tap(-1, 5);
    const pt = async (i, j) => { const [x, y] = await page.evaluate(([i, j]) => P(i / 2, j / 2), [i, j]); await page.mouse.click(box.x + x, box.y + y); };
    await page.keyboard.press('4'); await pt(15, 16); await pt(15, 15); await pt(10, 15); await page.keyboard.press('Enter');
    await page.keyboard.press('5'); await pt(10, 15); await pt(4, 15); await page.keyboard.press('Enter');
    await page.keyboard.press('6'); await pt(0, 15); await pt(-4, 11); await page.keyboard.press('Enter');
    await page.keyboard.press('0'); await tap(3, 2); await tap(5, 2); await tap(5, 2); await tap(3, 4); await tap(3, 4); await tap(3, 4); await tap(5, 4); await tap(5, 4); await tap(5, 4); await tap(5, 4);
    await page.keyboard.press('-'); await tap(1, 0); await tap(3, 0); await tap(3, 0);
    await page.keyboard.press('8'); await tap(-2, 2);
    // タブ:繋ぐ(番号の順、全部の順)→ 初期配置 → 型の棚 → ステージ → 描くへ戻る
    await page.click('#tabs button[data-tab="sim"]'); await page.click('#bSimDesign'); await page.click('#bSimAll');
    await page.click('#tabs button[data-tab="init"]'); await page.click('#bInitAll');
    await page.click('#tabs button[data-tab="shelf"]'); await page.click('#tabs button[data-tab="stage"]'); await page.click('#tabs button[data-tab="draw"]');
    await page.keyboard.press('d'); await tap(-3, -1); await tap(-3, 0); await tap(-2, 0); await tap(-2, 0);
    await page.keyboard.press('7'); await tap(0, 5); await tap(1, 5); await tap(-1, 5); await tap(-1, 5);
    await page.keyboard.press('3');
    for (const [i, j] of [[12, 14], [11, 14]]) { const [x, y] = await page.evaluate(([i, j]) => P(i / 2, j / 2), [i, j]); await page.mouse.click(box.x + x, box.y + y); }
    await page.waitForTimeout(seconds * 1000);
  },
};

// ONLY=名前,名前 で、一部のページだけを確かめられる(直している間の確かめ用。完成の前は全部)
// GROUP=1/6 で、全部のページを6組に分けた1組目だけを確かめる(GitHub で同時に動かす用。1〜6 を合わせると必ず全部になる)
const only = (process.env.ONLY || '').split(',').filter(Boolean);
const pages = process.env.GROUP ? groupOf(process.env.GROUP) : PAGES.filter(p => !only.length || only.includes(p.name));

// 時間のかかるページから順に、その時点でいちばん軽い組へ入れる。足したばかりで SECONDS に無いページは、60秒と見て入れる
function groupOf(text) {
  const [i, n] = text.split('/').map(Number);
  if (!(Number.isInteger(i) && Number.isInteger(n) && i >= 1 && i <= n)) throw new Error(`GROUP の書き方がおかしい:${text}(例:1/6)`);
  const sec = p => SECONDS[p.name] ?? 60, groups = Array.from({ length: n }, () => ({ sum: 0, list: [] }));
  for (const p of [...PAGES].sort((a, b) => sec(b) - sec(a))) { const g = groups.reduce((a, b) => b.sum < a.sum ? b : a); g.list.push(p); g.sum += sec(p); }
  console.log(`組 ${text}:${groups[i - 1].list.map(p => p.name).join('、')}(見込み ${Math.round(groups[i - 1].sum)}秒)`);
  return groups[i - 1].list;
}

mkdirSync(OUT, { recursive: true });
// 使うブラウザを決める。
// 1. CHROMIUM_PATH があれば、それを使う。
// 2. Playwright が取ってきたブラウザがあれば、それを使う。
// 3. どちらも無ければ(クラウドのセッションなど)、よくある場所から Chromium を探す。
function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try { if (existsSync(chromium.executablePath())) return null; } catch {}
  const roots = ['/opt/pw-browsers', `${process.env.HOME || ''}/.cache/ms-playwright`];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const d of readdirSync(root).filter(n => n.startsWith('chromium')).sort().reverse()) {
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const f = `${root}/${d}/${sub}`;
        if (existsSync(f)) return f;
      }
    }
  }
  for (const f of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) if (existsSync(f)) return f;
  return null;
}
const exe = findChromium();
if (exe) console.log(`ブラウザ:${exe}`);
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
// ES モジュールはファイルを直接開くと読み込めないので、手元に小さなサーバーを立てて開く。
const server = await startServer('.');
const report = [];
let failed = false;

for (const p of pages) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000); // GitHub の機械では 3D のページが毎秒3〜4コマまで落ち、押す操作だけで30秒(初めの値)を超えることがある
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });

  await page.goto(server.url + p.file);
  await page.waitForTimeout(1500);
  // fps を数える仕組みを入れる
  await page.evaluate(() => {
    window.__frames = 0;
    const tick = () => { window.__frames++; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });

  const t0 = Date.now();
  const shot = name => page.screenshot({ path: `${OUT}/${p.name}-${name}.png` });
  await PLAYERS[p.play](page, p.seconds, shot);
  const frames = await page.evaluate(() => window.__frames);
  const fps = Math.round(frames / ((Date.now() - t0) / 1000));
  await shot('end');

  const ok = errors.length === 0 && (FPS_MIN === 0 || fps >= FPS_MIN);
  if (!ok) failed = true;
  report.push({ page: p.name, ok, fps, cpuSlowdown: CPU_SLOWDOWN, errors });
  console.log(`${ok ? 'OK ' : 'NG '} ${p.name}  fps=${fps} (CPU ${CPU_SLOWDOWN}倍遅く)  errors=${errors.length}`);
  errors.forEach(e => console.log('   ', e));
  await ctx.close();
}

await browser.close();
await server.close();
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
if (failed) { console.log('\nチェックに失敗したものがあります。'); process.exit(1); }
console.log('\nすべて通りました。画面は check-output/ にあります。');
