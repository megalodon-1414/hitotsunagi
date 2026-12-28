// 「繋げる」を押したときの演出。画面の下の枠2つ、空間、道、ドローンを、段の順に動かす
//   0 寄る:2つの映像の枠が真ん中で重なる / 1 左の映像:主人公が出ていく / 2 右の映像:同じ枠で、入ってくる(ここから主人公の色) / 3 吸収:空間が砂嵐になって消える(案 b では、ドローンへ吸い込まれる)
//   視線の誘導:sig 映像の枠からドローンへ、引出し線を信号が走る(吸収の前)/ back ドローンから左の映像の枠へ、信号が帰る(延長の後)/ dim その間、ほかを薄くする
//   4 移動:ドローンが新しい場所へ飛ぶ(案 a では、消えて現れる)/ 5 書き込み:空間が上から1行ずつ現れる / 6 延長:足と道が、下から伸びてくる
import { snow } from '../snow.js';
import { FX, G, WALK, LOOPM, V, toneCss, SNOWK } from './config.js';
import { leadPath } from './marks.js';
import { ui } from './panel.js';
import { heroAt, loopTrack } from './people.js';
import { setState } from './play.js';
import { cvL, cvR, main, S, ent, P2, rectOf, eyeOf } from './state.js';

const FXN = Object.keys(G).slice(0, -1); // 段の名前(終わりを除く)
// 段の長さ(秒)。切ってある信号は 0。右の映像は、空間の中の道のりが長いほど長く見せる(曲がる空間=歩き 1 + 2*LOOPM マスを、元の長さとする)
const fxDur = n =>
  (n === 'sig' && !FX.sig1) || (n === 'back' && !FX.sig2) ? 0 : FX.t[n] * (n === 'b' && S.fx ? loopTrack(S.fx.e).time / (1 + 2 * LOOPM) : 1);
const DEEP = 4,
  ease = k => k * k * (3 - 2 * k),
  back = k => {
    const c = 0.6,
      u = k - 1;
    return 1 + (c + 1) * u * u * u + c * u * u;
  };

const SIGC = '#ffcf3a'; // 信号の色(案 c。ドローンと同じ黄色の、明るいもの)

// 映像の枠2つの動き。stage < 0 で、元の場所に戻す
export function fxBoxes(stage) {
  const pl = cvL.parentElement,
    pr = cvR.parentElement,
    tr = (b, t) => {
      b.style.position = 'relative';
      b.style.transition = t ? `transform ${t}s` : 'none';
    };
  if (stage < 0) {
    for (const b of [pl, pr]) {
      b.style.transition = 'none';
      b.style.transform = b.style.zIndex = b.style.opacity = b.style.filter = b.style.boxShadow = '';
    }
    return;
  }
  if (stage === 0) {
    const dx = (pr.getBoundingClientRect().left - pl.getBoundingClientRect().left) / 2;
    tr(pl, fxDur('join'));
    tr(pr, fxDur('join'));
    pl.style.transform = `translateX(${dx}px)`;
    pr.style.transform = `translateX(${-dx}px)`;
    pl.style.zIndex = 2;
    pr.style.zIndex = 1;
  } // 2つの枠が、真ん中で重なる
  if (stage === G.b) {
    pl.style.zIndex = 1;
    pr.style.zIndex = 2;
  } // 同じ場所で、右の映像に切り替わる
  if (stage === G.sig) {
    pl.style.zIndex = 2;
    tr(pr, 0);
    pr.style.opacity = 0;
    pr.style.transform = `translateX(${main.clientWidth}px)`;
  } // 真ん中の枠は、左の映像の枠(黒)になって砂嵐。右の枠は、画面の外の右で待つ
  // 真ん中の枠が左へ収まり、右の枠が画面の外から入ってくる
  if (stage === G.fly) {
    tr(pl, 0.45);
    tr(pr, 0.45);
    pl.style.transform = '';
    pr.style.opacity = '';
    pr.style.transform = '';
  }
}

export function fxStart(ns) {
  S.fx = { key: S.cand, e: ent(S.cand), ns, t0: performance.now(), stage: 0, k: 0, hide: false, legZ: 0, d0: S.walk.total };
  S.fx.tDim = S.fx.t0;
  S.phase = 'fx';
  fxBoxes(0);
  ui();
}

// 毎コマ:今どの段かを決め、段の変わり目の仕事をしてから、途中の動きを計算する
export function fxStep(now) {
  if (!S.fx) return;
  const e = S.fx.e;
  let s = (now - S.fx.t0) / 1000,
    i = 0;
  while (i < FXN.length && s >= fxDur(FXN[i])) {
    s -= fxDur(FXN[i]);
    i++;
  }
  while (S.fx.stage < i) {
    const g = ++S.fx.stage;
    if (g < G.end) fxBoxes(g);
    if (g === G.a) S.walkD = Math.max(S.walk.from, S.walk.total - (fxDur('a') - (S.fx.ns.over[S.order[S.order.length - 1]] !== undefined ? FX.t.a * 0.4 : 0)) * WALK);
    if (g === G.b) S.fx.cut = now;
    if (g === G.fly) {
      const old = new Set(S.roads.map(r => r.id));
      S.fx.from = e.pos.slice();
      S.order.push(S.fx.key);
      S.cand = null;
      setState(S.fx.ns, false);
      S.fx.to = e.pos.slice();
      for (const r of S.roads) r.fxNew = !old.has(r.id);
    }
    if (g === G.end) {
      e.pos = S.fx.to.slice();
      for (const r of S.roads) {
        r.fxNew = false;
        r.z = 0;
      }
      S.walkD = Math.min(S.walk.total, Math.max(S.fx.d0, S.walk.from));
      S.poseD = null;
      S.poseTrack = null;
      S.cand = S.st.goal ? 'goal' : null;
      S.phase = 'play';
      S.fx = null;
      S.blankR = true;
      fxBoxes(-1);
      S.selT0 = now;
      ui();
      return;
    }
  }
  const k = (S.fx.k = s / Math.max(0.001, fxDur(FXN[i]))),
    g = S.fx.stage;
  if (g === G.fly) {
    const q = ease(k);
    e.pos = [S.fx.from[0] + (S.fx.to[0] - S.fx.from[0]) * q, S.fx.from[1] + (S.fx.to[1] - S.fx.from[1]) * q];
  } else if (g > G.fly) e.pos = S.fx.to.slice();
  S.fx.hide = g === G.absorb ? k >= 0.4 : g === G.fly ? true : g === G.write ? FX.kind !== 'a' && k < 0.3 : false;
  S.fx.legZ = g === G.absorb ? -DEEP * ease(k) : g === G.fly || g === G.write ? -DEEP : g === G.grow ? -DEEP * (1 - back(k)) : 0;
  {
    const pl = cvL.parentElement,
      pr = cvR.parentElement,
      drone = g > G.sig || (g === G.sig && k > 0.4),
      dim = FX.dim && drone ? (g === G.back ? 0.35 + 0.65 * ease(k) : 0.35) : 1; // ドローンの周りの動きが始まったら、映像の枠も薄くする。信号が帰ってくるにつれて、元に戻る
    for (const b of [pl, pr]) b.style.filter = dim < 1 ? `opacity(${dim})` : '';
  }
  for (const r of S.roads)
    r.z = r.fxNew
      ? g === G.grow
        ? -DEEP * (1 - back(k))
        : g > G.grow
          ? 0
          : -DEEP
      : g === G.absorb && r.own === S.fx.key
        ? -DEEP * ease(k)
        : 0;
}

// 演出の間の主人公。右の映像では、入ってきて、通り抜けて、歩き去る(いつもの映像と同じ)
export function fxHero(now) {
  const g = S.fx.stage;
  if (g < G.b) {
    S.poseD = S.poseTrack = null;
    return heroAt();
  }
  if (g > G.b) return null; // 空間が消えてから、演出が終わるまで、主人公は出さない
  const track = loopTrack(S.fx.e),
    d = track.atTime(((now - S.fx.cut) / 1000) * WALK);
  S.poseD = Math.min(d, track.total);
  S.poseTrack = track;
  return track.at(d);
}

// 演出の印:ほかを薄くする、空間の砂嵐、引出し線。信号(膨らみ)は、いちばん上の層に描く(fxSwell)
export function fxMarks(c, now, W) {
  const g = S.fx.stage,
    k = S.fx.k,
    B = FX.kind !== 'a',
    INK = '#2b2a27';
  const { X0, X1, Y0, Y1 } = rectOf(S.fx.e),
    eye = P2(...eyeOf(S.fx.e)),
    sn = (x0, y0, x1, y1, a = 1) => {
      if (x1 - x0 < 1 || y1 - y0 < 1) return;
      c.save();
      c.globalAlpha = a;
      c.fillStyle = toneCss(V.bg);
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      c.restore();
      c.save();
      c.globalAlpha = a;
      snow(c, x0, y0, x1 - x0, y1 - y0, SNOWK, now);
      c.restore();
    },
    toEye = q => sn(X0 + (eye[0] - 5 - X0) * q, Y0 + (eye[1] - 5 - Y0) * q, X1 + (eye[0] + 5 - X1) * q, Y1 + (eye[1] + 5 - Y1) * q);
  if (FX.dim) {
    const lastG = FX.sig2 ? G.back : G.grow,
      a = Math.min(1, (now - S.fx.tDim) / 250) * (g === lastG ? Math.min(1, (1 - k) / 0.4) : 1) * 0.55,
      drone = g >= G.sig; // ほかを薄くする:初めは、映像の枠の外をぜんぶ。ドローンの周りの動きが始まったら、関わる空間とドローンの所だけ穴を開ける
    c.save();
    c.globalAlpha = Math.max(0, a);
    c.fillStyle = toneCss(V.bg);
    c.beginPath();
    c.rect(-4000, -4000, 8000, 8000);
    if (drone) {
      if (!S.fx.hide) c.rect(X0 - 6, Y0 - 6, X1 - X0 + 12, Y1 - Y0 + 12);
      c.moveTo(eye[0] + 18, eye[1] + 2);
      c.arc(eye[0], eye[1] + 2, 18, 0, Math.PI * 2);
    }
    c.fill('evenodd');
    c.restore();
  }
  if (g < G.sig) return;
  if (g === G.absorb) {
    if (k < 0.4) sn(X0, Y0, X1, Y1, k / 0.4);
    else if (B) toEye(ease((k - 0.4) / 0.6));
    else sn(X0, Y0 + ((Y1 - Y0) * (k - 0.4)) / 0.6, X1, Y1);
  }
  if (g === G.fly && B) sn(eye[0] - 5, eye[1] - 5, eye[0] + 5, eye[1] + 5);
  if (g === G.write) {
    if (B && k < 0.3) toEye(1 - ease(k / 0.3));
    else {
      const q = B ? (k - 0.3) / 0.7 : k;
      sn(X0, Y0 + (Y1 - Y0) * q, X1, Y1);
      c.fillStyle = 'rgba(255,255,255,.9)';
      c.fillRect(X0, Y0 + (Y1 - Y0) * q - 1, X1 - X0, 2);
    }
  } // 書き込みの行は、白い線が上から下へ走る
  if (g === G.sig || g === G.back) {
    const path = leadPath(S.fx.e, cvL, W);
    c.save();
    c.strokeStyle = INK;
    c.lineWidth = V.frame.w * 1.2;
    c.lineJoin = 'miter';
    c.beginPath();
    path.forEach((v, n) => (n ? c.lineTo(...v) : c.moveTo(...v)));
    c.stroke();
    c.restore();
  }
}

// 信号:映像の枠の線と、引出し線を、ひと続きの線とみなして、線そのものが少し膨らみ、その膨らみが進む。
//   行き(sig):枠の下の真ん中から、左右に分かれて枠をのぼり、上の真ん中で1つになって、引出し線をドローンまで進む。帰り(back)は逆。
//   膨らみの中身は FX.look。b は砂嵐(映像が線の中を通っていく)
export function fxSwell(now, W, H) {
  if (!S.fxTop) {
    S.fxTop = document.createElement('canvas');
    S.fxTop.className = 'layer';
    main.append(S.fxTop);
    S.fxOff = document.createElement('canvas');
  }
  const dpr = Math.min(devicePixelRatio || 1, 2),
    c = S.fxTop.getContext('2d');
  if (S.fxTop.width !== Math.round(W * dpr) || S.fxTop.height !== Math.round(H * dpr)) {
    S.fxTop.width = S.fxOff.width = Math.round(W * dpr);
    S.fxTop.height = S.fxOff.height = Math.round(H * dpr);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, S.fxTop.width, S.fxTop.height);
  const g = S.fx ? S.fx.stage : -1;
  if (g !== G.sig && g !== G.back) return;
  const b = cvL.parentElement.getBoundingClientRect(),
    m = main.getBoundingClientRect(),
    x0 = b.left - m.left + 1.5,
    x1 = b.right - m.left - 1.5,
    y0 = b.top - m.top + 1.5,
    y1 = b.bottom - m.top - 1.5,
    xm = (x0 + x1) / 2;
  const line = leadPath(S.fx.e, cvL, W)
      .map(p => [p[0] + S.geo.tx, p[1] + S.geo.ty])
      .reverse(),
    runs = [
      [
        [xm, y1],
        [x0, y1],
        [x0, y0],
        [xm, y0],
      ],
      [
        [xm, y1],
        [x1, y1],
        [x1, y0],
        [xm, y0],
      ],
    ]; // 枠の左回りと右回り。どちらも、下の真ん中 → 上の真ん中
  const len = p => p.slice(1).reduce((a, v, i) => a + Math.hypot(v[0] - p[i][0], v[1] - p[i][1]), 0),
    LF = len(runs[0]),
    LL = len(line),
    SIG = 26,
    AMP = 5.5,
    k = S.fx.k,
    t = g === G.sig ? ease(k) : 1 - ease(k),
    head = -SIG * 2.5 + (LF + LL + SIG * 5) * t;
  const o = S.fxOff.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = 'source-over';
  o.globalAlpha = 1;
  o.clearRect(0, 0, S.fxOff.width, S.fxOff.height);
  o.setTransform(dpr, 0, 0, dpr, 0, 0);
  o.lineCap = 'round';
  o.strokeStyle = FX.look === 'c' ? SIGC : '#2b2a27';
  let bx0 = 1e9,
    by0 = 1e9,
    bx1 = -1e9,
    by1 = -1e9;
  const swell = (pts, s0, base) => {
    let d = s0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        q = pts[i],
        L = Math.hypot(q[0] - a[0], q[1] - a[1]),
        n = Math.max(1, Math.ceil(L / 3));
      for (let j = 0; j < n; j++) {
        const u0 = j / n,
          u1 = (j + 1) / n,
          sm = d + (L * (u0 + u1)) / 2,
          w = AMP * 2 * Math.exp(-(((sm - head) / SIG) ** 2));
        if (w > 0.4) {
          const ax = a[0] + (q[0] - a[0]) * u0,
            ay = a[1] + (q[1] - a[1]) * u0,
            qx = a[0] + (q[0] - a[0]) * u1,
            qy = a[1] + (q[1] - a[1]) * u1;
          o.lineWidth = base + w;
          o.beginPath();
          o.moveTo(ax, ay);
          o.lineTo(qx, qy);
          o.stroke();
          bx0 = Math.min(bx0, ax - 9);
          by0 = Math.min(by0, ay - 9);
          bx1 = Math.max(bx1, qx + 9, ax + 9);
          by1 = Math.max(by1, qy + 9, ay + 9);
        }
      }
      d += L;
    }
  };
  swell(runs[0], 0, 3);
  swell(runs[1], 0, 3);
  swell(line, LF, V.frame.w * 1.2);
  if (bx1 < bx0) return;
  // 膨らみの中にだけ、粒をのせる
  if (FX.look !== 'a') {
    o.globalCompositeOperation = 'source-atop';
    o.globalAlpha = FX.look === 'c' ? 0.3 : 0.95;
    snow(o, bx0, by0, bx1 - bx0, by1 - by0, 1, now);
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'source-over';
  }
  c.drawImage(S.fxOff, 0, 0);
}
