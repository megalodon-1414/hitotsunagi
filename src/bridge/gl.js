// 橋を 3D(WebGL2)で描く。同じ立体を、箱庭(遠近なし。2D の描き方とぴったり同じ見え方)と、映像(遠近つき)の2通りのカメラで撮る。
//   const R = createRenderer(canvas)          // WebGL2 が使えないときは null
//   R.texture(name, 画像かキャンバス)         // 'stone' 'metal'(明るさだけの模様)、'stoneN'(石の凹凸)
//   const m = R.mesh(Float32Array)            // mesh.js の頂点
//   R.shadow(list)                            // 影の地図を作り直す。list:[{ mesh, off, rot }]
//   list の部品に blend:true, alpha を付けると、奥行きを書かずに透かして描く(格子の面。最後に並べる)
//   draw の keep:true は、前の絵を消さずに上へ描く。list の部品の grey は、彩度を落とす強さ(0〜1)。look の frames(画面の四角 [x0,y0,x1,y1] を4つまで。左下が原点の画素)の中では落とさない。edge:[x, y, dx, dy] は、その点から (dx,dy) の向きへ1マスかけて、地の色に溶かす(道の先)
//   R.draw(list, { vp, viewport:[x,y,w,h], clear:[r,g,b,a], clip:[x0,x1,y0,y1], fade 範囲の外で白へ溶ける幅, look })   // list:[{ mesh, off, texO, rot }]
//   look:{ strength [石, 金属] 模様の強さ, texScale [石, 金属] 模様1枚が占めるマス, bump 凹凸の強さ, shadow 影の濃さ, shadowCol [r,g,b], shadowWalk 歩く面に落ちる影の濃さ, soft 影の縁のぼかし, dither 縁を粒でぼかすか, grain 粒のノイズの強さ, grainSize 粒の大きさ(画素), grainDark 暗い所に寄せる度合い,
//          veg { color [r,g,b], amount 量, size 四角の大きさ, alpha 濃さ }(面に貼り付く苔。動かない), bush { alpha 濃さ, time 時刻, amp 揺れ幅 }(面から浮く茂み), grid { stage [x0,x1,y0,y1], hex 六角形の箱庭の大きさ(0 は四角), mode 1 線・2 十字・3 点・4 ひし形, len 印の大きさ, color, w 線の幅 }(格子の面), bg 地の色, leg [溶け始める深さ, 長さ, 強さ](高さ0より下を地の色に溶かす), cell { mode 1 線・2 角の印・3 市松・4 内側の枠・5 中心の点, strength, color }(歩く面のマスの見せ方), lamp ランプの明るさ(0〜1),
//          stain { color [r,g,b], low 水際の濃さ, lowH 高さ, top 床の下から垂れる汚しの濃さ, topH 長さ, step かくかくの大きさ, topZ 床の下の高さ } }
//          veil 溶ける所を、最後に地の絵の色へ混ぜる(箱庭の外を白くする強さ。書かなければ、前のとおり地の色へ溶かす), hexO 箱庭の真ん中のずれ, cam 撮る範囲の行列(中だけ色を残す。camK はその強さ。部品の lit:true は、いつも色を残す)。veil があるとき、部品ごとの leg が効く
//   list の部品の tip { m, t } は、置いた後に、壁の面へ起こす行列(列の順の9つ)とずらし。重力の向きが変わる面で使う
//   R.setSun()                                // paint.js の SUN を書き換えた後に呼ぶ
// 模様は「場所の座標」から決める(面の向きごとに別の方向から当てる)。式は paint.js の 2D の貼り方と同じなので、2D で描いた足と模様が繋がる。
import { K } from '../camera-space/base.js';
import { STRIDE } from './mesh.js';
import { SUN } from './paint.js';

const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec3 aCol; in vec3 aMat;
uniform mat4 uVP, uLight; uniform vec3 uOff, uTexO; uniform vec2 uRot; uniform mat3 uTip; uniform vec3 uTipO; uniform float uBushTime, uBushAmp;
out vec3 vW, vT, vN, vC, vM, vP; out vec4 vL;
float hs(vec2 p) { p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
void main() { vec3 p = vec3(aPos.x*uRot.x-aPos.y*uRot.y, aPos.x*uRot.y+aPos.y*uRot.x, aPos.z);
  if (aMat.z > 3.5 && aMat.z < 4.5) { float t = floor(uBushTime*(1.5+aMat.y*2.)+aMat.y*7.); p += (vec3(hs(vec2(aMat.y*91., t)), hs(vec2(t, aMat.y*57.)), hs(vec2(aMat.y*33.+t, 4.)))-.5)*uBushAmp; }   // 茂みの四角:1枚ずつ、ときどき少し動く(ざわざわ)
  vN = vec3(aNor.x*uRot.x-aNor.y*uRot.y, aNor.x*uRot.y+aNor.y*uRot.x, aNor.z);
  vP = p; vW = p+uOff; vT = p+uTexO; vC = aCol; vM = aMat; vec3 W = uTip*vW+uTipO; vL = uLight*vec4(W, 1.); if (uTip[1][1] < .5) vL.z = -.98*vL.w; gl_Position = uVP*vec4(W, 1.); }   // 起こした部品(tip)は、床のままの場所と光で色を決め、最後に起こす。影は受けない`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW, vT, vN, vC, vM, vP; in vec4 vL; out vec4 o;
uniform vec3 uVegCol, uCellCol, uGridCol, uBg, uLeg; uniform vec4 uStage; uniform float uGridW, uAlpha, uGridMode, uGridLen, uHexN, uCellLen, uGrey; uniform vec2 uGridFade; uniform vec4 uEdge;
uniform float uVeg, uVegSize, uVegAlpha, uLamp, uBushAlpha, uCell, uCellStr;
uniform vec4 uFr[4]; uniform int uFrN;
vec3 grey(vec3 c) { if (uGrey <= 0.) return c; for (int i = 0; i < 4; i++) if (i < uFrN && gl_FragCoord.x >= uFr[i].x && gl_FragCoord.x <= uFr[i].z && gl_FragCoord.y >= uFr[i].y && gl_FragCoord.y <= uFr[i].w) return c; return mix(c, vec3(dot(c, vec3(.3, .59, .11))), uGrey); }   // 部品ごとに、彩度を落とす(カメラ空間から延びる道)
uniform vec3 uStainCol; uniform float uStainLow, uStainLowH, uStainTop, uStainTopH, uStainStep, uTopZ;
uniform sampler2D uStone, uStoneN, uMetal; uniform sampler2DShadow uSh;
uniform float uBump, uShadow, uShadowWalk, uUseClip, uFade, uGrain, uGrainSize, uGrainDark, uDither, uSoft; uniform vec2 uStr, uScl; uniform vec3 uShCol, uSun; uniform vec4 uClip;
vec2 tri(vec3 a, float sc, out vec3 T, out vec3 B) {                                         // 面の向きごとに、別の方向から模様を当てる(2D の貼り方と同じ式)
  if (a.x > a.y && a.x > a.z) { T = vec3(0., -1., 0.); B = vec3(0., 0., 1.); return vec2(.37-vT.y/sc, -vT.z/sc); }
  if (a.y > a.z) { T = vec3(1., 0., 0.); B = vec3(0., 0., 1.); return vec2(vT.x/sc-.71, -vT.z/sc); }
  T = vec3(1., 0., 0.); B = vec3(0., -1., 0.); return vec2(vT.x/sc, vT.y/sc); }
float hash(vec2 p) { p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1., 0.)), f.x), mix(hash(i+vec2(0., 1.)), hash(i+vec2(1., 1.)), f.x), f.y); }
float steps(float u, float q, float sd) { return floor((hash(vec2(floor(u/(q*5.)), sd))*.5+hash(vec2(floor(u/(q*2.)), sd+3.1))*.32+hash(vec2(floor(u/q), sd+9.7))*.18)*7.)/7.; }   // かくかくした縁の高さ(0〜1)
uniform mat4 uCam; uniform float uCamOn, uVeil; uniform vec2 uHexO; uniform vec3 uHi, uLo; float gCut = 1., gRim = 0.;   // uCam 撮る範囲(中だけ色を残す)、uVeil 0以上なら、溶ける所を最後に地の絵の色へ混ぜる、gCut 残る色の割合、gRim 撮る範囲の縁
void shade() { float fade = 0., lf = uLeg.z*clamp((-vW.z-uLeg.x)/max(uLeg.y, .001), 0., 1.); float inC = 0.; if (uCamOn > 0.) { vec4 c = uCam*vec4(vW, 1.); float m = max(abs(c.x), abs(c.y))/max(c.w, .001); inC = c.w > 0. && m < 1. ? 1. : 0.; gRim = c.w > 0. && m < 1. && m > .982 ? 1. : 0.; } if (uEdge.z != 0. || uEdge.w != 0.) { float e = clamp(dot(vW.xy-uEdge.xy, uEdge.zw), 0., 1.); lf = max(lf, inC > .5 ? mix(e, clamp((e-.75)/.25, 0., 1.), uCamOn) : e); } vec2 gc = floor(gl_FragCoord.xy/uGrainSize);   // gc:粒のます目(画面に固定)
  if (uUseClip > .5) { float d = max(max(uClip.x-vW.x, vW.x-uClip.y), max(uClip.z-vW.y, vW.y-uClip.w)); if (d > uFade) discard; if (uFade > 0.) fade = smoothstep(0., uFade, d); }   // 映像:範囲の外は切り落とす。少し外までは、色を白へ寄せて溶かす(透けさせない)
  if (uVeil >= 0. && vM.z < 5.5) { if (lf > .97) discard; gCut = (1.-lf)*(inC < .5 ? 1.-.7*uCamOn : 1.); gRim *= step(lf, .5)*uCamOn; lf = 0.; }
  if (lf > .995 && vM.z < 5.5) { o = vec4(mix(uBg, vec3(1.), fade), 1.); return; }   // 溶けきった所は、地の色だけ(計算を省く)
  vec3 n = normalize(vN), a = abs(n), col = vC, T, B; float lit = dot(n, uSun);
  if (vM.z > 5.5) { if (vW.x < uStage.x-.02 || vW.x > uStage.y+.02 || vW.y < uStage.z-.02 || vW.y > uStage.w+.02) discard; if (uHexN > 0. && (abs(vW.x) > uHexN+.02 || abs(vW.y) > uHexN+.02 || abs(vW.x-vW.y) > uHexN+.02)) discard;   // 箱庭の六角形の外には出さない
    vec2 gf = abs(fract(vW.xy+.5)-.5); float ge = min(gf.x, gf.y), gx = max(gf.x, gf.y), aa = fwidth(ge)*1.5, gm;   // 格子の面:1 境目の線、2 交点に十字、3 交点に点、4 交点にひし形
    if (uGridMode < 1.5) gm = 1.-smoothstep(uGridW, uGridW+aa, ge); else if (uGridMode < 2.5) gm = (1.-smoothstep(uGridW, uGridW+aa, ge))*(1.-smoothstep(uGridLen, uGridLen+aa, gx));
    else if (uGridMode < 3.5) gm = 1.-smoothstep(uGridLen, uGridLen+aa, length(gf)); else if (uGridMode < 4.5) gm = 1.-smoothstep(uGridLen, uGridLen+aa, gf.x+gf.y);
    else { vec2 sd = fract(vW.xy+.5)-.5; gm = max((1.-smoothstep(uGridW, uGridW+aa, ge))*(1.-smoothstep(uGridLen, uGridLen+aa, gx)), (1.-smoothstep(uGridW, uGridW+aa, abs(sd.x-sd.y)))*(1.-smoothstep(uGridLen, uGridLen+aa, abs(sd.x+sd.y)*.5))); }   // 5 米印:十字に、画面で縦の線を足す
    if (gm < .02) discard; if (uHexN > 0.) gm *= smoothstep(0., max(uGridFade.x, .001), min(uHexN+vW.x, uHexN+vW.y))*smoothstep(0., max(uGridFade.y, .001), min(min(uHexN-vW.x, uHexN-vW.y), uHexN-abs(vW.x-vW.y)));   // 箱庭の縁へ向かって消える(x は奥の2辺、y はほかの辺。マスの数)
    o = vec4(uGridCol, gm*uAlpha); return; }
  if (vM.z > 4.5) { o = vec4(mix(col, vec3(1.), fade), 1.); return; }                           // 標識:平らな色
  if (vM.z > 3.5) { if (hash(floor(gl_FragCoord.xy)+vM.y*91.) > uBushAlpha) discard; o = vec4(mix(mix(grey(col*(lit > 0. ? 1. : .72)), uBg, lf), vec3(1.), fade), 1.); return; }   // 茂みの四角:点々に抜いて、少し透けて見せる
  if (vM.z > 2.5) { o = vec4(mix(col*uLamp, vec3(1.), fade), 1.); return; }                      // ランプ:自分で光る(影も粒も付けない)
  if (vM.z > .5 && vM.z < 1.5 && vM.y > .5) { float l = dot(n, vec3(-.122, .609, .784)); o = vec4(l > .62 ? uHi : l > .02 ? col : uLo, 1.); return; }   // ドローンの球:光の向きで、明・中・暗の3色に塗り分ける
  if (vM.z > .5 && vM.z < 1.5) col *= .74+.34*smoothstep(-.2, .6, lit);                    // 人物・カメラ:光で丸く塗る
  else if (vM.x > .5) { bool stone = vM.x < 1.5; float st = (stone ? uStr.x : uStr.y)*vM.y; vec2 uv = tri(a, stone ? uScl.x : uScl.y, T, B);
    if (stone) { col *= mix(1., texture(uStone, uv).r, st); vec3 t = texture(uStoneN, uv).xyz*2.-1.; vec3 nn = normalize(T*t.x+B*t.y+n*t.z); col *= 1.+uBump*vM.y*(dot(nn, uSun)-lit); }
    else col *= mix(1., texture(uMetal, uv).r, st);
    if (uCell > .5 && a.z > .7 && vM.y < .01) { vec2 cf = fract(vP.xy), cd = min(cf, 1.-cf); float e = min(cd.x, cd.y), w = .012, m = 0.;   // マスの見せ方(歩く面)
      if (uCell < 1.5) m = step(e, w); else if (uCell < 2.5) m = step(max(cd.x, cd.y), .16)*step(e, w*1.4); else if (uCell < 3.5) m = mod(floor(vP.x)+floor(vP.y), 2.)*.5;
      else if (uCell < 4.5) m = step(.07, e)*step(e, .07+w); else if (uCell < 5.5) m = step(length(cf-.5), .035); else m = step(e, w)*(1.-smoothstep(0., uCellLen, max(cd.x, cd.y)));   // 6:マスの境目の線が、道の縁から内へ伸びて、うっすら消える
      col = mix(col, uCellCol, m*uCellStr); }
    if (uVeg > 0. && a.z < .7) { bool px = a.x > a.y; vec2 fp = vec2(px ? vP.y : vP.x, vP.z); float sd = (px ? 0. : 40.)+floor((px ? vP.x : vP.y)*8.+.5)*.37;   // 植物のざわざわ:緑の小さな四角を、大きさを変えて3枚、透かして重ねる。少しずつ位置を揺らす
      float mk = vnoise(fp*1.5+sd)*.7+vnoise(fp*4.1+sd+9.)*.3+.16*smoothstep(uTopZ-.8, uTopZ+.1, vP.z)*step(vP.z, uTopZ+.17), e = smoothstep(1.-uVeg, 1.-uVeg+.16, mk)*(vP.z > uTopZ+.17 ? .25 : 1.);   // 手すりには、あまり付けない
      if (e > 0.) for (int i = 0; i < 3; i++) { float fi = float(i), q = uVegSize*(1.+fi*.7), tt = fi*3.3; vec2 c = floor((fp+(vec2(hash(vec2(tt, fi)), hash(vec2(fi, tt+.5)))-.5)*q*.55)/q+fi*17.);
        if (hash(c+sd+fi*5.) < e*.72) col = mix(col, uVegCol*(.5+.95*hash(c+3.7+fi)), uVegAlpha); } }
    if (vM.z > 1.5 && a.z < .7 && uStainStep > 0.) { bool px = a.x > a.y; float su = px ? vP.y : vP.x, sd = (px ? 0. : 40.)+floor((px ? vP.x : vP.y)*8.+.5)*.37, q = uStainStep; vec2 cell = floor(vec2(su, vP.z)/q);   // 汚し(足・桁の側面):水際から上がるものと、床の下から垂れるもの。縁はかくかく、近くに小さな四角が散る
      float lo = uStainLowH*(.3+.7*steps(su, q, sd+1.)), zc = (cell.y+.5)*q; if (zc < lo || (zc < lo+q*3. && hash(cell+sd+17.) > .9)) col = mix(col, uStainCol, uStainLow);
      float hi = uStainTopH*(.15+.85*steps(su, q, sd+5.)), dc = uTopZ-zc; if (dc < hi || (dc < hi+q*3. && hash(cell+sd+29.) > .9)) col = mix(col, uStainCol, uStainTop); } }
  if (lit > .01) { vec3 p = vL.xyz*.5+.5; float s = 0.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(uSh, vec3(p.xy+vec2(float(i), float(j))*uSoft/1024., p.z-.0025-uSoft*.0006));
    s /= 9.; if (uDither > .5) s = step(hash(gc+7.3), s);                                   // 影の縁を、なめらかにではなく粒でぼかす
    bool walk = a.z > .5 && vM.x > .5 && vM.y < .01;                                         // 歩く面(道の上の面)は、影の濃さを別に決める
    col = mix(col, uShCol, (walk ? uShadowWalk : uShadow)*(1.-s)); }                         // 光が当たる面にだけ、落ちる影。uSoft で縁をぼかす
  if (uGrain > 0. && vM.x > .5 && !(a.z > .5 && vM.y < .01)) { float g = hash(gc)+hash(gc+31.7)-1., lum = dot(col, vec3(.3, .59, .11));   // 粒のノイズ(橋の側面だけ。水面・歩く面・人物・カメラにはかけない)。暗い所ほど強くもできる
    col += g*uGrain*mix(1., 2.*(1.-lum), uGrainDark); }
  o = vec4(mix(mix(grey(col), uBg, lf), vec3(1.), fade), 1.); }
uniform vec3 uTone;   // 色の調子(彩度、明るさ、コントラスト)。画面全体のフィルターの代わりに、ここで計算する
void main() { shade(); vec3 c = mix(vec3(dot(o.rgb, vec3(.213, .715, .072))), o.rgb, uTone.x)*uTone.y; o.rgb = clamp((c-.5)*uTone.z+.5, 0., 1.); o.rgb = mix(o.rgb, vec3(.88, .25, .18), .32*gRim); if (gCut < 1.) { vec3 k = mix(vec3(dot(uBg, vec3(.213, .715, .072))), uBg, uTone.x)*uTone.y; k = clamp((k-.5)*uTone.z+.5, 0., 1.); vec2 f = vW.xy-vW.z+uHexO; if (max(max(abs(f.x), abs(f.y)), abs(f.x-f.y)) > 5.) k = mix(k, vec3(1.), uVeil); o.rgb = mix(k, o.rgb, gCut); } }`;   // lf:歩く面(高さ0)より下は、下へ行くほど地の色に溶ける(透けさせない)
const DVS = `#version 300 es
in vec3 aPos; uniform mat4 uLight; uniform vec3 uOff; uniform vec2 uRot; uniform mat3 uTip; uniform vec3 uTipO;
void main() { vec3 p = vec3(aPos.x*uRot.x-aPos.y*uRot.y, aPos.x*uRot.y+aPos.y*uRot.x, aPos.z); gl_Position = uLight*vec4(uTip*(p+uOff)+uTipO, 1.); }`;
const DFS = `#version 300 es
precision highp float; void main() {}`;

// 箱庭のカメラ:2D の式 [(x-y)*K*s + tx, ((x+y)/2 - z)*s + ty] を、そのまま行列にする。W・H は画面の大きさ(tx・ty・s と同じ単位)。奥行きは (1,1,1) の向き
export function orthoVP(s, tx, ty, W, H) { const ax = 2*K*s/W, ay = s/H, R = 60;
  return new Float32Array([ax, -ay, -1/R, 0,  -ax, -ay, -1/R, 0,  0, 2*ay, -1/R, 0,  2*tx/W-1, 1-2*ty/H, 0, 1]); }
// 映像のカメラ:eye から target を見る。fov は縦の画角(度)
// flip:true は、左右を箱庭の見え方に合わせる(箱庭は x が右下、y が左下。そのままだと鏡写しになる)
export function perspVP(eye, target, fov, aspect, near = .1, far = 60, flip = false) { const nm = a => { const l = Math.hypot(...a); return a.map(v => v/l); }, cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], d = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const f = nm([0,1,2].map(i => target[i]-eye[i])), r0 = nm(cr(f, [0,0,1])), u = cr(r0, f), r = flip ? r0.map(v => -v) : r0, t = 1/Math.tan(fov*Math.PI/360), A = (far+near)/(near-far), B = 2*far*near/(near-far);
  const V = [r[0], u[0], -f[0], 0,  r[1], u[1], -f[1], 0,  r[2], u[2], -f[2], 0,  -d(r, eye), -d(u, eye), d(f, eye), 1], Pm = [t/aspect, 0, 0, 0,  0, t, 0, 0,  0, 0, A, -1,  0, 0, B, 0], o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) { let v = 0; for (let k = 0; k < 4; k++) v += Pm[k*4+rr]*V[c*4+k]; o[c*4+rr] = v; } return o; }

const FLAT = [1,0,0, 0,1,0, 0,0,1];
export function createRenderer(canvas) { const gl = canvas.getContext('webgl2', { antialias:true, alpha:true, premultipliedAlpha:true }); if (!gl) return null;
  const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    for (const [i, n] of ['aPos','aNor','aCol','aMat'].entries()) gl.bindAttribLocation(p, i, n); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
  const main = prog(VS, FS), depth = prog(DVS, DFS), SH = 1024, tex = {};
  // 影の地図:光の向きから見た奥行き
  const shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const white = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255,255,255,255]));
  const flat = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, flat); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128,128,255,255]));
  let dir, sun, a, b, light = new Float32Array(16), LC = [2, 2, 1], LR = 7;
  const aim = () => { const d = [SUN[0], SUN[1], -1], dl = Math.hypot(...d); dir = d.map(v => v/dl); sun = dir.map(v => -v); const al = Math.hypot(dir[1], dir[0]); a = [dir[1]/al, -dir[0]/al, 0]; b = [a[1]*dir[2]-a[2]*dir[1], a[2]*dir[0]-a[0]*dir[2], a[0]*dir[1]-a[1]*dir[0]]; };   // 光の向き(paint.js の SUN から)
  const setLight = (c, R) => { LC = c; LR = R; aim(); const row = (v, k) => [v[0]/k, v[1]/k, v[2]/k, -(v[0]*c[0]+v[1]*c[1]+v[2]*c[2])/k], rx = row(a, R), ry = row(b, R), rz = row(dir, R*2); light = new Float32Array([rx[0], ry[0], rz[0], 0, rx[1], ry[1], rz[1], 0, rx[2], ry[2], rz[2], 0, rx[3], ry[3], rz[3], 1]); };
  setLight(LC, LR);
  const each = (list, P, f) => { for (const it of list) { if (!it.mesh || !it.mesh.n) continue; gl.bindVertexArray(it.mesh.vao); gl.uniform3fv(P.u.uOff, it.off || [0,0,0]); gl.uniform2fv(P.u.uRot, it.rot || [1,0]); gl.uniformMatrix3fv(P.u.uTip, false, it.tip ? it.tip.m : FLAT); gl.uniform3fv(P.u.uTipO, it.tip ? it.tip.t : [0,0,0]); if (f) f(it); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n); } gl.bindVertexArray(null); };
  return { gl,
    texture(name, src) { if (!src) { delete tex[name]; return; } const t = tex[name] || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); tex[name] = t; },
    mesh(data, old) { const m = old || { vao:gl.createVertexArray(), buf:gl.createBuffer() }; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (const [i, n, o] of [[0,3,0],[1,3,3],[2,3,6],[3,3,9]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE*4, o*4); } gl.bindVertexArray(null); m.n = data.length/STRIDE; return m; },
    setLight, setSun() { setLight(LC, LR); },
    shadow(list) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SH, SH); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u.uLight, false, light); each(list, depth); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); },
    draw(list, o) { const [x, y, w, h] = o.viewport, L = o.look; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(x, y, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // 透けるのは格子の面だけ(ほかは不透明)
      gl.clearColor(...(o.clear || [0,0,0,0])); gl.clear(o.keep ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);   // keep:前に描いた絵を残し、その上に描く(人物を上から描くとき)
      gl.useProgram(main.p); const u = main.u; gl.uniformMatrix4fv(u.uVP, false, o.vp); gl.uniformMatrix4fv(u.uLight, false, light); gl.uniform3fv(u.uSun, sun); gl.uniform1f(u.uVeil, L.veil === undefined ? -1 : L.veil); gl.uniform2fv(u.uHexO, L.hexO || [0, 0]); gl.uniformMatrix4fv(u.uCam, false, L.cam || o.vp);
      gl.uniform2fv(u.uScl, L.texScale); gl.uniform2fv(u.uStr, L.strength); gl.uniform1f(u.uBump, L.bump); gl.uniform1f(u.uSoft, L.soft || 0); gl.uniform1f(u.uFade, o.fade || 0); gl.uniform1f(u.uShadowWalk, L.shadowWalk === undefined ? L.shadow : L.shadowWalk); gl.uniform1f(u.uGrain, L.grain || 0); gl.uniform1f(u.uGrainSize, Math.max(1, L.grainSize || 1)); gl.uniform1f(u.uGrainDark, L.grainDark || 0); gl.uniform1f(u.uDither, L.dither ? 1 : 0);
      const vg = L.veg || {}; gl.uniform3fv(u.uVegCol, vg.color || [0,0,0]); gl.uniform1f(u.uVeg, vg.amount || 0); gl.uniform1f(u.uVegSize, vg.size || .05); gl.uniform1f(u.uVegAlpha, vg.alpha || 0); const bu = L.bush || {}, ce = L.cell || {}; gl.uniform1f(u.uBushAlpha, bu.alpha === undefined ? 1 : bu.alpha); gl.uniform1f(u.uBushTime, bu.time || 0); gl.uniform1f(u.uBushAmp, bu.amp || 0); gl.uniform1f(u.uCell, ce.mode || 0); gl.uniform1f(u.uCellStr, ce.strength || 0); gl.uniform1f(u.uCellLen, ce.len || .3); gl.uniform3fv(u.uCellCol, ce.color || [0,0,0]); gl.uniform1f(u.uLamp, L.lamp === undefined ? 1 : L.lamp);
      const st = L.stain || {}; gl.uniform3fv(u.uStainCol, st.color || [0,0,0]); gl.uniform1f(u.uStainLow, st.low || 0); gl.uniform1f(u.uStainLowH, st.lowH || 0); gl.uniform1f(u.uStainTop, st.top || 0); gl.uniform1f(u.uStainTopH, st.topH || 0); gl.uniform1f(u.uStainStep, st.step || 0); gl.uniform1f(u.uTopZ, st.topZ || 0); gl.uniform1f(u.uShadow, L.shadow); gl.uniform3fv(u.uShCol, L.shadowCol);
      gl.uniform1f(u.uUseClip, o.clip ? 1 : 0); if (o.clip) gl.uniform4fv(u.uClip, o.clip);
      for (const [i, name, t] of [[0,'uStone',tex.stone || white],[1,'uStoneN',tex.stoneN || flat],[2,'uMetal',tex.metal || white],[3,'uSh',shTex]]) { gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[name], i); }
      const gd = L.grid || {}; gl.uniform4fv(u.uStage, gd.stage || [0,0,0,0]); gl.uniform3fv(u.uGridCol, gd.color || [0,0,0]); gl.uniform1f(u.uGridW, gd.w || .01); gl.uniform1f(u.uGridMode, gd.mode || 1); gl.uniform1f(u.uGridLen, gd.len || .1); gl.uniform1f(u.uHexN, gd.hex || 0); gl.uniform2fv(u.uGridFade, gd.fade || [0, 0]); gl.uniform3fv(u.uBg, L.bg || [1,1,1]); gl.uniform3fv(u.uTone, L.tone || [1,1,1]); { const fr = (L.frames || []).slice(0, 4), fl = new Float32Array(16); fr.forEach((r, i) => fl.set(r, i*4)); gl.uniform1i(u.uFrN, fr.length); if (u['uFr[0]']) gl.uniform4fv(u['uFr[0]'], fl); } gl.uniform3fv(u.uLeg, L.leg || [0,1,0]);
      each(list, main, it => { gl.uniform3fv(u.uTexO, it.texO || it.off || [0,0,0]); gl.uniform4fv(u.uEdge, it.edge || [0,0,0,0]); gl.uniform1f(u.uCamOn, L.cam && !it.lit ? (L.camK === undefined ? 1 : L.camK) : 0); gl.uniform3fv(u.uHi, it.hi || [1,1,1]); gl.uniform3fv(u.uLo, it.lo || [0,0,0]); gl.uniform3fv(u.uLeg, (L.veil !== undefined && it.leg) || L.leg || [0,1,0]); gl.uniform1f(u.uGrey, it.grey || 0); gl.uniform1f(u.uAlpha, it.alpha === undefined ? 1 : it.alpha); gl.depthMask(!it.blend); }); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); } }; }
