// 主人公(ユーザーのスケッチ、2026-12-26)。頭・ひさし・体・手・足が、離れた部品のまま動く。画面なしで動く(描くのは bridge/gl.js)。
//   heroParts(opt)            部品ごとの頂点(mesh.js と同じ並び)。opt は下の HERO を上書きするもの
//   heroPose({ ... })         その瞬間の、部品ごとの姿勢
//   heroBake(parts, pose, h)  姿勢を付けて1つの頂点の列にする(R.mesh に渡す)。h は背の高さ(マス)
//   動き:立つ、歩く、横を見る、階段を登る(climb)、跳ぶ・落ちる・着地(crouch・air・vz と、heroJump・heroLand)
//   heroWalkFrames(opt, h, n) 歩き1周ぶんを n 枚に焼く。遊べる版では、進んだ距離から walkFrame() で1枚選んで描く(1人につき描く回数は1回、毎コマの計算なし)
// 向き:前は +x、上は +z。箱庭でも映像でも、本人の右手は +y の側に見える。足元が原点。寸法は、背の高さを 1 としたもの
import { STRIDE } from '../bridge/mesh.js';

// 赤橙は、画面全体の色の仕上げ(彩度とコントラストを上げる)を通った後に、赤橙に見える値
// part は、ひさしと横の出っ張り(頭と同じ赤橙だと、日陰で形が消えるので、少し暗く)
export const HERO = { red:'#d65c32', part:'#ab4426', black:'#242326', white:'#fffaf0', ground:'#c3d2d6',
  eye:'ring',        // 目:'ring' 白い縁+黒+白い瞳、'sketch' 黒+白い瞳(スケッチのまま)、'white' 白+黒い瞳
  head:'sketch',     // 頭:'sketch' 片側だけ下へすぼまる、'even' 左右とも同じだけすぼまる
  sole:'none',       // 靴底:'none' なし、'sneaker' 白くて丸い底(スニーカー風)
  blob:true };       // 足元の影(離れた部品が、床に立って見えるように)
export const OTHER = { red:'#a9a7a0', part:'#8b8983', black:'#5d5c59' };   // ほかの空間の人物(灰色)
export const STEP = .92;                                                      // 歩き1周(2歩)で進む距離。背の高さを 1 として

const rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16)/255), LIT = 1, FLAT = 5, EYE_Z = .749, EYE_R = .1;
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], nm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v/l); };
const lerp = (a, b, t) => a+(b-a)*t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = t => { t = clamp(t, 0, 1); return t*t*(3-2*t); };

// ---- 形を作る道具 ----
function push(o, p, n, c, mode) { o.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], 0, 0, mode); }
// 曲面:f(u, v) が場所、ref(u, v) が「内側」の点(面の向きを決める)。u・v は 0〜1
function surf(o, nu, nv, f, ref, hex, mode = LIT) { const c = rgb(hex), e = 1e-3, P = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i/nu, v = j/nv, p = f(u, v), vi = clamp(v, e, 1-e), du = sub(f(u+e, vi), f(u-e, vi)), dv = sub(f(u, vi+e), f(u, vi-e)); let n = nm(cr(du, dv)); if (dot(n, sub(f(u, vi), ref(u, vi))) < 0) n = n.map(x => -x); P.push([p, n]); }
  const at = (i, j) => P[j*(nu+1)+i]; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const q of [at(i,j), at(i+1,j), at(i+1,j+1), at(i,j), at(i+1,j+1), at(i,j+1)]) push(o, q[0], q[1], c, mode); }
const ball = (o, c, r, hex, nu = 14, nv = 9, mode) => surf(o, nu, nv, (u, v) => { const a = u*Math.PI*2, b = v*Math.PI; return [c[0]+Math.sin(b)*Math.cos(a)*r[0], c[1]+Math.sin(b)*Math.sin(a)*r[1], c[2]+Math.cos(b)*r[2]]; }, () => c, hex, mode);
// 角の丸い箱:c 中心、h 半分の大きさ、r 丸みの半径、warp で形をゆがめる(面の向きも合わせて直す)
function rbox(o, c, h, r, hex, warp = p => p, mid = 1) { const col = rgb(hex), t = [0, 1], line = H => { const a = t.map(k => H-r+r*k), m = Array.from({ length:mid*2-1 }, (_, i) => lerp(-(H-r), H-r, (i+1)/(mid*2))); return [...a.map(v => -v).reverse(), ...m, ...a]; };
  const put = (p) => { const i = p.map((v, k) => clamp(v, -(h[k]-r), h[k]-r)), n = nm(sub(p, i)), q = i.map((v, k) => v+n[k]*r), e = 1e-4, W = x => warp(x), J = [0,1,2].map(k => { const a = q.slice(), b = q.slice(); a[k] += e; b[k] -= e; return sub(W(a), W(b)).map(v => v/(2*e)); });   // J[k]:k の向きへ動いたときの変化
    const m = [cr(J[1], J[2]), cr(J[2], J[0]), cr(J[0], J[1])], nn = nm([0,1,2].map(k => m[0][k]*n[0]+m[1][k]*n[1]+m[2][k]*n[2])), w = W(q); return [[w[0]+c[0], w[1]+c[1], w[2]+c[2]], nn]; };
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { const A = (ax+1)%3, B = (ax+2)%3, la = line(h[A]), lb = line(h[B]), at = (i, j) => { const p = [0,0,0]; p[ax] = s*h[ax]; p[A] = la[i]; p[B] = lb[j]; return put(p); };
    const G = la.map((_, i) => lb.map((_, j) => at(i, j))); for (let i = 0; i < la.length-1; i++) for (let j = 0; j < lb.length-1; j++) for (const q of [G[i][j], G[i+1][j], G[i+1][j+1], G[i][j], G[i+1][j+1], G[i][j+1]]) push(o, q[0], q[1], col, LIT); } }
// 前(+x)を向く、少しふくらんだ丸い面。x0 縁の位置、d ふくらみ
const lens = (o, x0, y, z, r, d, hex, mode, nu = 18) => surf(o, nu, 2, (u, v) => { const a = u*Math.PI*2, k = Math.sin(v*Math.PI/2); return [x0+d*Math.cos(v*Math.PI/2), y+Math.cos(a)*r*k, z+Math.sin(a)*r*k]; }, () => [x0-1, y, z], hex, mode);
const tubeX = (o, x0, x1, y, z, r0, r1, hex, nu = 18) => surf(o, nu, 1, (u, v) => { const a = u*Math.PI*2, r = lerp(r0, r1, v); return [lerp(x0, x1, v), y+Math.cos(a)*r, z+Math.sin(a)*r]; }, (u, v) => [lerp(x0, x1, v), y, z], hex);

// ---- 部品 ----
export function heroParts(opt = {}) { const C = { ...HERO, ...opt }, parts = {}, mk = (name, f) => { const o = []; f(o); parts[name] = new Float32Array(o); };
  const HD = .132, HW = .168, HH = .215, HZ = .775, F = HD;                                   // 頭の半分の奥行き・幅・高さ、中心の高さ、顔の面
  mk('head', o => {
    // 上から見て:顔の側が広く、後ろが狭い。正面から見て:上が広く、下がすぼまる。てっぺんは少し丸い
    rbox(o, [0, 0, HZ], [HD, HW, HH], .03, C.red, ([x, y, z]) => { const k = lerp(.68, 1, (x+HD)/(2*HD)), lo = (HH-z)/(2*HH), t = C.head === 'even' ? .18 : y > 0 ? .34 : .02, sd = smooth(y/HW*.5+.5), taper = C.head === 'even' ? .18 : lerp(.02, .34, sd), up = Math.pow(clamp(1-lo, 0, 1), 3);
      return [x, y*k*(1-taper*lo), z-up*(.036*(y/HW)**2+.02*((HD-x)/(2*HD))**2)]; }, 2);
    rbox(o, [.015, -.152, .757], [.056, .036, .062], .016, C.part, ([x, y, z]) => [x, y-x*.38, z*(1-.12*clamp(-y/.036, 0, 1))]);   // 横の出っ張り(本人の左。正面から見て右)
  });
  // 目(頭とは別の部品。まばたきのとき、ひさしと一緒につぶれる):縁の筒、ふくらんだ面、瞳、小さな光
  mk('eye', o => { const rim = C.eye === 'ring' ? C.white : C.black, r = EYE_R;
    tubeX(o, F-.01, F+.016, 0, EYE_Z, r, r, rim); if (C.eye === 'ring') { lens(o, F+.016, 0, EYE_Z, r, .002, C.white, FLAT); lens(o, F+.0175, 0, EYE_Z, r*.79, .016, C.black, LIT); }
    else lens(o, F+.016, 0, EYE_Z, r, .018, C.eye === 'white' ? C.white : C.black, C.eye === 'white' ? FLAT : LIT);
    lens(o, F+.0335, 0, EYE_Z-.004, r*(C.eye === 'white' ? .46 : .34), .004, C.eye === 'white' ? '#17161a' : C.white, FLAT, 16);
    lens(o, F+(C.eye === 'white' ? .037 : .031), -r*.46, EYE_Z+r*.2, r*.13, .003, C.white, FLAT, 10); });
  // ひさし:目の上半分を囲む、丸みのあるアーチ。真ん中がいちばん前へ出る
  mk('visor', o => { const a0 = -14*Math.PI/180, a1 = 194*Math.PI/180, R0 = EYE_R+.021, sp = (v, p) => Math.sign(v)*Math.pow(Math.abs(v), p);
    const sec = (u) => { const a = lerp(a0, a1, u), e = Math.min(u, 1-u)/.07, k = e < 1 ? Math.sqrt(Math.max(0, 1-(1-e)**2)) : 1, L = lerp(.05, .096, smooth(Math.sin(a)*.5+.5)); return { a, k, L }; };
    const mid = (u) => { const { a, L } = sec(u), r = R0; return [F-.006+L/2, -Math.cos(a)*r, EYE_Z+Math.sin(a)*r]; };
    surf(o, 20, 8, (u, v) => { u = clamp(u, 0, 1); const { a, k, L } = sec(u), b = v*Math.PI*2, r = R0+sp(Math.cos(b), .6)*.0165*k, x = F-.006+L/2+sp(Math.sin(b), .5)*L/2*lerp(.8, 1, k); return [x, -Math.cos(a)*r, EYE_Z+Math.sin(a)*r]; }, (u) => mid(clamp(u, 0, 1)), C.part); });
  // 体:とがった先が上の、丸みのある円すい
  mk('body', o => { const prof = [[0,.548],[.012,.545],[.02,.53],[.05,.4],[.078,.285],[.086,.245],[.08,.222],[.06,.212],[0,.208]]; surf(o, 16, prof.length-1, (u, v) => { const s = clamp(v, 0, 1)*(prof.length-1), i = Math.min(prof.length-2, Math.floor(s)), k = s-i, r = lerp(prof[i][0], prof[i+1][0], k), a = u*Math.PI*2; return [Math.cos(a)*r, Math.sin(a)*r, lerp(prof[i][1], prof[i+1][1], k)]; }, () => [0, 0, .32], C.black); });
  // 手:まん丸の球
  const hand = () => o => ball(o, [0, 0, 0], [.062, .062, .062], C.black, 14, 8);
  mk('handR', hand(1)); mk('handL', hand(-1));
  // 足:長靴。つま先と筒。靴底は sole で選ぶ。原点は、足首の下の床
  const sn = C.sole === 'sneaker', bz = sn ? .083 : .064, bh = sn ? .062 : .064;
  const boot = o => { rbox(o, [.032, 0, bz], [.092, .058, bh], .036, C.red, ([x, y, z]) => [x, y*lerp(.9, 1.08, smooth((x+.09)/.18)), z-.02*smooth((x+.01)/.1)*clamp((z+bh)/(2*bh), 0, 1)]);
    rbox(o, [-.022, 0, .118], [.048, .05, .07], .022, C.red);
    if (sn) rbox(o, [.032, 0, .019], [.096, .062, .019], .017, C.white, ([x, y, z]) => [x, y*lerp(.9, 1.08, smooth((x+.09)/.18)), z]); };   // スニーカー風:靴と同じ輪郭の、白くて丸い底
  mk('footR', boot); mk('footL', boot);
  if (C.blob) mk('blob', o => { const c = rgb(C.ground), m = 20, pt = i => [Math.cos(i/m*Math.PI*2)*.15, Math.sin(i/m*Math.PI*2)*.19, .008]; for (let i = 0; i < m; i++) for (const p of [[0,0,.008], pt(i), pt(i+1)]) push(o, p, [0,0,1], c, LIT); });
  return parts; }

// ---- 姿勢 ----  行列は [3×3 を横に9つ, 移動3つ]
const mul = (A, B) => { const o = new Array(12); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[r*3+c] = A[r*3]*B[c]+A[r*3+1]*B[3+c]+A[r*3+2]*B[6+c]; o[9+r] = A[r*3]*B[9]+A[r*3+1]*B[10]+A[r*3+2]*B[11]+A[9+r]; } return o; }, all = (...m) => m.reduce(mul);
const T = (x, y, z) => [1,0,0, 0,1,0, 0,0,1, x,y,z], RX = a => { const c = Math.cos(a), s = Math.sin(a); return [1,0,0, 0,c,-s, 0,s,c, 0,0,0]; }, RY = a => { const c = Math.cos(a), s = Math.sin(a); return [c,0,s, 0,1,0, -s,0,c, 0,0,0]; }, RZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c,-s,0, s,c,0, 0,0,1, 0,0,0]; }, SC = (x, y, z) => [x,0,0, 0,y,0, 0,0,z, 0,0,0];
const about = (x, y, z, M) => all(T(x, y, z), M, T(-x, -y, -z));   // (x,y,z) を軸にして回す

// phase 歩きの進み(0〜1 で1周。0 は右足が前で着く所)、amp 歩きの強さ(0 立つ 〜 1 歩く)、t 時刻(秒。立っているときの息とまばたき)、look 顔の向き(ラジアン。+ は本人の右)、nod うつむき
// 階段を登る:climb 登る動きの強さ(0 歩く 〜 1 登る。間の値で、歩きから滑らかに移る)、run 1段の奥行き(背の高さを 1 として。1歩で2段進む)、
//   ground(dx) 床の高さ。人物から前へ dx の所の床が、人物の足元(置く高さ)よりどれだけ高いか(背の高さを 1 として)。足は、この床の上に着く。渡さなければ平ら
//   人物を置く高さは、呼ぶ側が決める(段の真ん中を結んだ斜めの線に沿わせると、体が滑らかに上がる)。phase は climbPhase() で出すと、足が段の真ん中に着く
// 跳ぶ・落ちる・着地:crouch しゃがみ(0〜1。跳ぶ前のため、着地の衝撃)、air 宙にいる(0〜1)、vz 宙での上下(+1 上がっている 〜 −1 落ちている)。
//   高さそのもの(放物線)は、呼ぶ側が人物を置く高さで決める。時間ごとの値は heroJump(t)・heroLand(t) が出す。落ちている間は air:1, vz:-1
export function heroPose({ phase = 0, amp = 1, t = 0, look = 0, nod = 0, climb = 0, run = 1/6, ground = null, crouch = 0, air = 0, vz = 0 } = {}) { const w = Math.PI*2, S = Math.sin, Cc = Math.cos, id = 1-amp, breath = S(t*2.1)*id, P = {}, cl = climb*amp, g = ground || (() => 0);
  const up = air*Math.max(0, vz), dn = air*Math.max(0, -vz), back = -.06*cl, mixM = (A, B, k) => A.map((v, i) => v+(B[i]-v)*k);   // back:登るときは、体を足より少し後ろに置く
  const foot = (ph, s) => { ph = ((ph%1)+1)%1; let x, z = 0, pitch; const A = lerp(STEP/4, run, climb);                // 着いている間(前半)は、床に対して止まって見える速さで後ろへ。後半は持ち上げて前へ
    if (ph < .5) { const k = ph*2; x = lerp(A, -A, k); pitch = (-.38*(1-smooth(k/.22))+.42*smooth((k-.72)/.28))*(1-.85*cl); z = g(x*amp); }   // 着いている足は、その場所の床の高さ
    else { const k = (ph-.5)*2, Aa = A*amp, x0 = -Aa-2*Aa*k, x1 = Aa+2*Aa*(1-k), z0 = g(x0), z1 = g(x1);   // 離れた所と、次に着く所(どちらも、いまの人物から見た場所)
      pitch = lerp(.42, -.38, smooth(k*1.15))*(1-.55*cl)-.3*cl*S(Math.PI*k);
      // 登るとき:先に真上へ上げ、それから前へ出す(つま先が、次の段の角に当たらない)。高さの進みが、いつも前への進みより先を行く
      const rise = Math.max(0, (z1-z0)/run);   // この足が、1歩で上がる段の数。途中は4段、階段の端では少ない。少ないときは、段の角に当たらないよう、高めに振り上げる
      const xc = lerp(x0, x1, smooth((k-.2)/.8)), zc = lerp(z0, z1, smooth(k*1.1))+S(Math.PI*k)*(.03+.8*Math.min(1, rise)*Math.max(0, Math.min(1, 4-rise))*run), xs = xc-.05+.11;
      x = lerp(lerp(-A, A, smooth(k))*amp, xc, cl)/(amp || 1); z = lerp(S(Math.PI*Math.pow(k, .85))*.085*amp, Math.max(zc, g(xs)+.012), cl); }
    x -= .05*cl/(amp || 1);   // 階段では、足を少し後ろへ引いて着く(つま先を段の奥の角に合わせ、かかとを少しはみ出させる)
    const px = pitch > 0 ? .1 : -.06; const base = all(T((x)*amp-.012*id, s*(lerp(.085, .072, amp)+.02*crouch), z), RZ(s*lerp(.3, .12, amp)), about(px, 0, 0, RY(pitch*amp))); if (air <= 0) return base;
    // 宙:上がるときは、片足を前に上げ、もう片足を後ろへ流す。落ちるときは、両足を下げて、ばたばたさせる
    const wig = S(t*13+s*1.6)*dn, fx = (s > 0 ? .04 : -.075)*up+(-.02+wig*.035)*dn, fz = (s > 0 ? .045 : -.03)*up-.025*dn, fp = (s > 0 ? .3 : .6)*up+(.4+wig*.25)*dn;
    return mixM(base, all(T(fx, s*(.08+.03*dn), fz), RZ(s*.2), RY(fp)), air); };   // 着く時はかかと、離れる時はつま先を軸に
  P.footR = foot(phase, 1); P.footL = foot(phase+.5, -1);
  const bob = -Cc(phase*2*w-.5*cl)*(.02+.012*cl)*amp+.03*cl, sway = S(phase*w)*amp;                                      // 体:1歩ごとに上下し、着いている足の側へ寄る
  const root = all(T(back, sway*.014, bob+breath*.004-.075*crouch), RX(-sway*.05), RY(.07*amp+.13*cl+.1*crouch-.06*up)), sq = (1+(-Cc(phase*2*w+.5))*.03*amp+breath*.012)*(1-.2*crouch+.13*up+.05*dn);   // しゃがむと、つぶれて太る。上がるときは、伸びる
  P.body = all(root, T(0, 0, .21), RZ(-Cc(phase*w)*.18*amp), SC(1/Math.sqrt(sq), 1/Math.sqrt(sq), sq), T(0, 0, -.21));
  const lag = -Cc(phase*2*w-.75)*.017*amp, hd = all(T(.012*amp+.05*cl+back, sway*.02, lag+breath*.007-.13*crouch-.025*up+.03*dn), about(0, 0, .56, all(RZ(look+Cc(phase*w)*.05*amp), RX(sway*.045), RY(nod-.09*cl+.2*crouch-.1*up+.1*dn+S(phase*2*w-.6)*.045*amp+breath*.012))));   // 頭:体より少し遅れて付いてくる
  P.head = hd; const bt = ((t+1.1)%3.7)/.24, blink = bt < 1 ? S(bt*Math.PI) : 0;                  // まばたき:ひさしが下がり、目が細くなる
  const lid = Math.max(blink*(1-air), crouch*.5); P.visor = all(hd, T(0, 0, -lid*.07+.014*dn)); P.eye = all(hd, about(0, 0, EYE_Z, SC(1, 1+.07*dn, 1+.07*dn)), about(0, 0, EYE_Z-EYE_R, SC(1, 1, 1-lid*.4)));   // しゃがむと目を細める。落ちるときは、ひさしが少し上がって目が大きくなる   // 目は、下の端を支えに、ひさしが下がった分だけつぶれる(ひさしの上へ、はみ出さない)。ひさしは傾けない(顔との間にすき間が開いて、上から目の縁が見えるので)
  const arm = (ph, s) => { const q = Cc(ph*w)*amp; const fl = S(t*16+s*1.3)*dn; return all(T(q*(.15-.03*cl)+.012+.03*cl+back-.1*crouch+.04*up+fl*.015, s*(.2-.03*Math.abs(q)+.03*crouch+.02*up+.08*dn), .355+.05*cl-.115*crouch+.15*up+.25*dn+fl*.02+q*(.018+.07*cl)+Math.abs(q)*.022+bob*.6+S(t*2.1-.5)*.007*id), RX(-s*.12), RY(-q*.75), RZ(-s*.15)); };   // 手:足と逆に振る
  P.handR = arm(phase+.5, 1); P.handL = arm(phase, -1); P.blob = all(T(0, sway*.01, 0), SC((1+.12*amp)*(1-cl)*(1-air), (1-cl)*(1-air), 1)); return P; }   // 足元の影は、階段と宙では出さない

export function heroBake(parts, pose, h = 1) { let n = 0; for (const k in parts) n += parts[k].length; const o = new Float32Array(n); let q = 0;
  for (const k in parts) { const d = parts[k], m = pose[k]; for (let i = 0; i < d.length; i += STRIDE, q += STRIDE) { const x = d[i], y = d[i+1], z = d[i+2], a = d[i+3], b = d[i+4], c = d[i+5];
    for (let r = 0; r < 3; r++) { o[q+r] = (m[r*3]*x+m[r*3+1]*y+m[r*3+2]*z+m[9+r])*h; o[q+3+r] = m[r*3]*a+m[r*3+1]*b+m[r*3+2]*c; } for (let j = 6; j < STRIDE; j++) o[q+j] = d[i+j]; } }
  return o; }
export function heroWalkFrames(opt = {}, h = .7, n = 16) { const parts = heroParts(opt); return Array.from({ length:n }, (_, i) => heroBake(parts, heroPose({ phase:i/n, t:1 }), h)); }
export const walkPhase = (dist, h = .7) => { const p = dist/(STEP*h); return p-Math.floor(p); }, walkFrame = (dist, h = .7, n = 16) => Math.floor(walkPhase(dist, h)*n) % n;   // 進んだ距離(マス)→ 歩きの進み。速さが変わっても足が滑らない
// 階段:段の始まりから水平に進んだ距離 x と、1段の奥行き run(同じ単位)→ 歩きの進み。足が、段の真ん中に着く(1歩で2段、1周で4段)
export const climbPhase = (x, run) => { const p = (x/run-.5)/4; return p-Math.floor(p); };
// 歩き → 階段 → 歩き:s は水平に進んだ距離、from・to は階段の始まりと終わり(同じ軸。画面の外から続く階段は from:-Infinity、外へ続く階段は to:Infinity)、run 1段の奥行き、h 背の高さ(どれもマス)
//   返すもの:phase と climb(heroPose に渡す)、speed 水平に進む速さの倍率(45 度の階段で、斜めに進む速さが歩きと同じになる)
//   階段の前後 2段ぶんは、平らな所でも登りの足運びのまま。足が階段を離れきってから歩きへ移るので、足が段の間を飛ばない
export function heroStairs(s, { from = 0, to = Infinity, run = 1/8, h = .75 } = {}) { const o = Number.isFinite(from) ? from : to, lo = from-run*2, hi = to+run*2, W = .2, per = STEP*h, c = x => climbPhase(x-o, run);
  const p = s < lo ? c(lo)+(s-lo)/per : s > hi ? c(hi)+(s-hi)/per : c(s); return { phase:p-Math.floor(p), climb:smooth((s-lo+W)/W)*(1-smooth((s-hi)/W)), speed:s > lo && s < hi ? Math.SQRT1_2 : 1 }; }
// 跳ぶ:t は、ためを始めてからの秒。JUMP_T で地面を離れる(そこから先の高さは、呼ぶ側が放物線で決め、vz を渡す)。speed は、進む速さの倍率
export const JUMP_T = .22, LAND_T = .5;
export function heroJump(t) { if (t < JUMP_T) return { crouch:smooth(t/.14), air:0, vz:0, amp:1-smooth(t/.1), speed:1-.6*smooth(t/.14) }; const k = smooth((t-JUMP_T)/.07); return { crouch:1-k, air:k, vz:1, amp:0, speed:1 }; }
// 着地:t は、足が着いてからの秒。深くしゃがんで、起き上がり、歩きへ戻る。LAND_T で終わり
export function heroLand(t) { return { crouch:t < .07 ? smooth(t/.07) : 1-smooth((t-.07)/.3), air:1-smooth(t/.05), vz:-1, amp:smooth((t-.2)/.28), speed:smooth((t-.1)/.35) }; }
