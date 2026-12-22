// カメラ空間1つの形と、人物の動き。画面なしで決まるもの(描画は draw-box.js、draw-cam.js)。
import { FLOOR, WALL, DIRS, OPP, LEAF, sub, dot, cross, norm, doorShape, splitShape } from './base.js';

// ---- 場面(画面なしで決まるもの) ----
export const CORNER = { dia:.16, circ:.22, steps:32 }, STEPS = 8, RUN0 = -.5, RUN = .88;   // 階段:8段。奥の1マスに収める。手前の1マスは踊り場(ただの床)
export const keyOf = v => Object.keys(DIRS).find(k => DIRS[k][0] === v[0] && DIRS[k][1] === v[1]);
export const landVec = (k, d) => (k === 'a' ? [-d[1], d[0]] : k === 'b' ? [d[1], -d[0]] : d).map(v => v || 0);
// opt:{ act, din, dout, motif, landIn, stairMore, N, at }
//   act:アクション(ACTS の名前) din/dout:入る向き・出る向き(R ↗、L ↖、r ↘、l ↙。dout は「歩く・曲がる」だけ)
//   motif:形(sq 四角、circ 丸、dia ひし形) landIn:階段では踊り場へ入る向き、梯子では梯子のある壁(s まっすぐ、a・b 横)
//   stairMore:階段の先に、階段の続きを描くか N:箱庭の大きさ at:カメラ空間を置くマス { x, y, z }(なければ箱庭の真ん中)
export function scene(opt) {
  const { act = 'move', din = 'R', dout = 'L', motif = 'sq', landIn = 's', stairMore = true, N = 8 } = opt;
  const o = opt.at || { x:Math.floor(N/2), y:Math.floor(N/2), z:1 }, W = WALL, d = DIRS[din], e = act === 'move' ? DIRS[dout] : d;
  const tall = act === 'stairs', zf = o.z+FLOOR, zt = o.z+(tall?2:1), mid = [o.x+.5, o.y+.5], md = k => [mid[0]+d[0]*k, mid[1]+d[1]*k];
  // 出入口のある辺と、敷居の高さ
  const doors = {}, IN = OPP[din];
  const door = (side, raise=0, cell=mid, leaf=false) => { doors[side] = { raise, cell, leaf }; };   // leaf:扉(開け閉めする板)の付く出入口。形は長方形
  const lv = landVec(landIn, d);   // 階段:踊り場へ入るときの進む向き(まっすぐ、または横から)。梯子:梯子のある壁の向き(向かい、または隣)
  if (act === 'move') { door(IN); door(dout); }
  else if (act === 'stairs') { door(OPP[keyOf(lv)], 0, md(-1)); }
  else if (['ladder','fall','elin'].includes(act)) door(IN);
  else if (['land','elout'].includes(act)) door(din);
  else if (act === 'jump' || act === 'jland') { door(IN); door(din); }
  else if (act === 'start') { door(IN, 0, mid, true); door(din); }   // スタート:扉から入り、まっすぐ歩いて出る
  else if (act === 'goal') { door(IN); door(din, 0, mid, true); }    // ゴール:歩いて入り、扉から出ていく
  // 部屋の範囲(マスの単位)。階段だけは、登ってくる側に1マス広げて 1×2×2 にする
  const ext = tall ? 1 : 0, bx0 = o.x+Math.min(0,-d[0]*ext), bx1 = o.x+1+Math.max(0,-d[0]*ext), by0 = o.y+Math.min(0,-d[1]*ext), by1 = o.y+1+Math.max(0,-d[1]*ext), rc = [(bx0+bx1)/2, (by0+by1)/2];
  const x0 = bx0+W, x1 = bx1-W, y0 = by0+W, y1 = by1-W;
  const cs = [{ p:[x0,y0], s:['L','R'] }, { p:[x1,y0], s:['R','r'] }, { p:[x1,y1], s:['r','l'] }, { p:[x0,y1], s:['l','L'] }];
  const outer = act === 'move' && din !== dout ? cs.findIndex(c => c.s.every(k => !(k in doors))) : -1;   // 「曲がる」の、角の外側
  const u = v => { const l = Math.hypot(v[0], v[1]); return [v[0]/l, v[1]/l]; };
  const cg = cs.map((c, i) => { const pv = cs[(i+3)%4].p, nx = cs[(i+1)%4].p, dp = u([pv[0]-c.p[0], pv[1]-c.p[1]]), dn = u([nx[0]-c.p[0], nx[1]-c.p[1]]);
    const at = (a, b) => [c.p[0]+dp[0]*a+dn[0]*b, c.p[1]+dp[1]*a+dn[1]*b];
    const base = { s:c.s, ext0:at(0,-W), ext1:at(-W,0), oc:at(-W,-W) };
    if (i !== outer || motif === 'sq') return { ...base, I:[at(0,0)], O:[at(-W,-W)], h:0, plain:true };
    if (motif === 'dia') { const ch = CORNER.dia, k = ch-.414*W, q1 = at(k,-W), q2 = at(-W,k);
      return { ...base, I:[at(ch,0), at(ch/2,ch/2), at(0,ch)], O:[q1, [(q1[0]+q2[0])/2, (q1[1]+q2[1])/2], q2], h:1 }; }
    const rr = CORNER.circ, n = CORNER.steps, I = [], O = [];
    for (let k = 0; k <= n; k++) { const t = Math.PI/2*k/n; I.push(at(rr-rr*Math.sin(t), rr-rr*Math.cos(t))); O.push(at(rr-(rr+W)*Math.sin(t), rr-(rr+W)*Math.cos(t))); }
    return { ...base, I, O, h:n/2 }; });
  const shape = doorShape(motif), halvesOf = { false:splitShape(shape), true:splitShape(doorShape('leaf')) }, NRM = { R:[0,1], L:[1,0], r:[-1,0], l:[0,-1] };
  const walls = cg.map((A, i) => { const B = cg[(i+1)%4], side = A.s[1], a = A.I[A.I.length-1], b = B.I[0], n = NRM[side], dv = u([b[0]-a[0], b[1]-a[1]]);
    const wl = { side, n, a, b, dv, qa:A.O[A.O.length-1], qb:B.O[0], from:A, to:B };
    if (side in doors) { const [shL, shR] = halvesOf[!!doors[side].leaf]; const c = side==='R'||side==='l' ? [doors[side].cell[0], a[1]] : [a[0], doors[side].cell[1]], sill = zf+doors[side].raise;
      // 壁の上の点:u は出入口の中心からの横の位置、z は高さ。ua〜ub の範囲で半分を作る(箱庭では、壁を伸ばした分まで含める)
      wl.halves = (ua, ub) => { const to3 = (h, z) => [c[0]+dv[0]*h, c[1]+dv[1]*h, z], out = q => [q[0]-n[0]*W, q[1]-n[1]*W, q[2]];
        const hL = shL.map(([h,v]) => to3(h, sill+v)), hR = shR.map(([h,v]) => to3(h, sill+v)), notch = doors[side].raise ? [to3(0,zf), to3(0,sill)] : [];
        return [{ ring:[to3(ua,zf), ...notch, ...hL, to3(0,zt), to3(ua,zt)], hole:hL, cen:to3(ua/2,(zf+zt)/2) },
                { ring:[...hR, ...notch.slice().reverse(), to3(ub,zf), to3(ub,zt), to3(0,zt)], hole:hR, cen:to3(ub/2,(zf+zt)/2) }]
          .map(h => ({ ...h, jamb:h.hole.concat(h.hole.map(out).reverse()) })); };
      wl.leaf = !!doors[side].leaf; wl.ua = (a[0]-c[0])*dv[0]+(a[1]-c[1])*dv[1]; wl.ub = (b[0]-c[0])*dv[0]+(b[1]-c[1])*dv[1]; wl.c = c; wl.dv = dv; }
    return wl; });
  const inner = cg.flatMap(c => c.I); let floor = cg.flatMap(c => c.O);
  // 落ちる・着地:出入口の壁から張り出した床だけ。床の先の形と、落ちる穴の形は、モチーフで変える
  let hole = null;
  if (act === 'fall' || act === 'land') { const gd = act === 'fall' ? d : [-d[0],-d[1]], gp = [-gd[1], gd[0]], pt = (l, w) => [mid[0]+gd[0]*l+gp[0]*w, mid[1]+gd[1]*l+gp[1]*w], ch = .3;
    floor = motif === 'sq' ? [pt(-.5,-.5), pt(.5,-.5), pt(.5,.5), pt(-.5,.5)]
      : motif === 'dia' ? [pt(-.5,-.5), pt(.5-ch,-.5), pt(.5,-.5+ch), pt(.5,.5-ch), pt(.5-ch,.5), pt(-.5,.5)]
      : [pt(-.5,-.5), ...Array.from({length:65}, (_,i) => { const t = -Math.PI/2+Math.PI*i/64; return pt(.5*Math.cos(t), .5*Math.sin(t)); }), pt(-.5,.5)];
    if (act === 'fall') hole = motif === 'sq' ? [pt(-.25,-.25), pt(.25,-.25), pt(.25,.25), pt(-.25,.25)] : motif === 'dia' ? [pt(-.34,0), pt(0,-.34), pt(.34,0), pt(0,.34)]
      : Array.from({length:64}, (_,i) => pt(.27*Math.cos(i/64*6.2832), .27*Math.sin(i/64*6.2832))); }
  const ledge = act === 'fall' || act === 'land', doorSide = act === 'fall' ? IN : din;
  const openSide = act === 'stairs' ? din : null; walls.forEach(wl => { wl.open = wl.side === openSide || (ledge && wl.side !== doorSide); });   // 階段:登る先の壁は置かない。落ちる・着地:出入口の壁だけ
  walls.forEach((wl, i) => { wl.ea = walls[(i+3)%4].open ? W : 0; wl.eb = walls[(i+1)%4].open ? W : 0; });   // 隣の壁がないときは、壁をマスの端まで伸ばす(すき間を作らない)
  const pd = [-d[1], d[0]], rect = (c, hw, hl) => [[-hl,-hw],[hl,-hw],[hl,hw],[-hl,hw]].map(([l,w]) => [c[0]+d[0]*l+pd[0]*w, c[1]+d[1]*l+pd[1]*w]);
  const hatch = null;   // 天井の穴
  const steps = [];   // 階段:進む向きに STEPS 段。登る先に壁はない(階段が続く)
  const stepBox = j => { const a = md(RUN0+RUN*j/STEPS), b = md(RUN0+RUN*(j+1)/STEPS);
    return { x0:Math.min(a[0],b[0])-Math.abs(pd[0])*.38, x1:Math.max(a[0],b[0])+Math.abs(pd[0])*.38, y0:Math.min(a[1],b[1])-Math.abs(pd[1])*.38, y1:Math.max(a[1],b[1])+Math.abs(pd[1])*.38, z0:zf, z1:zf+(j+1)/STEPS }; };
  const more = [];   // 階段の続き(部屋の外)
  if (act === 'stairs') { for (let j = 0; j < STEPS; j++) steps.push(stepBox(j)); if (stairMore) for (let j = STEPS; j < STEPS+10; j++) { const b = stepBox(j); b.z0 = b.z1-2/STEPS; more.push(b); } }
  const ladder = act === 'ladder' ? { c:[mid[0]+lv[0]*.37, mid[1]+lv[1]*.37], pd:[-lv[1], lv[0]], z0:zf, z1:zt+1, zb:zt+.35 } : null;   // zb:箱庭で描く高さ
  // 隣のマス(道の続き)
  const nb = (k, z=0) => ({ x:o.x+d[0]*k, y:o.y+d[1]*k, z:o.z+z });
  const cells = act === 'move' ? [nb(-1), { x:o.x+e[0], y:o.y+e[1], z:o.z }] : act === 'stairs' ? [{ x:o.x-d[0]-lv[0], y:o.y-d[1]-lv[1], z:o.z }] : ['ladder','fall','elin'].includes(act) ? [nb(-1)]
    : ['land','elout','start'].includes(act) ? [nb(1)] : act === 'goal' ? [nb(-1)] : act === 'jump' ? [nb(-1), nb(2)] : act === 'jland' ? [nb(-2), nb(1)] : [];
  // 人物の道:[x, y, 高さ(床から)] と、速さ。air は宙にいる区間
  const P3 = (k, z=0) => [...md(k), z], kf = [];
  const go = (p, speed=1.1, air=false, face=null) => kf.push({ p, speed, air, face });
  const wait = (sec, hide=false) => kf.push({ p:kf[kf.length-1].p, speed:.02/sec, air:false, face:null, hide });   // その場で待つ。hide は、その間、誰も映らない
  if (act === 'stairs') { const lc = md(-1); go([lc[0]-lv[0]*1.7, lc[1]-lv[1]*1.7, 0]); go([...lc, 0]); go(P3(RUN0-.05)); for (let j = 0; j < STEPS+10; j++) go(P3(RUN0+RUN*(j+.5)/STEPS, (j+1)/STEPS), .8); }   // 部屋を出ても、そのまま登り続ける
  else if (act === 'ladder') { const foot = [mid[0]+lv[0]*.17, mid[1]+lv[1]*.17]; go(P3(-1.7)); go(P3(0)); go([...foot, 0]); go([...foot, 2.1], .7, true); }
  else if (act === 'fall') { go(P3(-1.7)); go(P3(-.34)); go(P3(0), 1.1, true); go(P3(0,-1.7), 3, true); }   // 床の真ん中の穴から、まっすぐ下へ
  else if (act === 'land') { go(P3(0,1.7), 1, true); go(P3(0,0), 3, true); go(P3(0,0), .01, false); go(P3(1.7)); }   // 真上から、張り出した床の真ん中へ
  else if (act === 'jump') { go(P3(-1.7)); go(P3(-.1), 1.5); go(P3(.5,.1), 1.8, true); go(P3(1.2,0), 1.8, true); go(P3(1.5,-.5), 2.4, true); }
  else if (act === 'jland') { go(P3(-1.3,.05), 1, true); go(P3(-.7,.1), 1.8, true); go(P3(0,0), 1.8, true); go(P3(1.7)); }
  else if (act === 'start') { go(P3(-1.2)); wait(LEAF.wait, true); go(P3(0)); go(P3(1.7)); }           // 扉が開くのを待ってから、白い所から入ってくる
  else if (act === 'goal') { go(P3(-1.7)); go(P3(-.25)); go(P3(1.5)); wait(LEAF.swing+.15, true); }    // 扉の向こうへ出てから、扉が閉まる
  else if (act === 'elin') { go(P3(-1.7)); go(P3(0)); go(P3(0), .015, false, [-d[0],-d[1]]); }
  else if (act === 'elup' || act === 'eldn') { go(P3(0), 1, false, [-d[0],-d[1]]); go(P3(0), .004, false, [-d[0],-d[1]]); }
  else if (act === 'elout') { go(P3(0), 1, false, d); go(P3(0), .02, false, d); go(P3(1.7)); }
  let pos = [bx0+.24, by0+.24, zt-.02-.16], tgt = tall ? [rc[0]+.1, rc[1]+.1, zf+.75] : [o.x+.62, o.y+.62, zf+.28];
  // ゴール:扉は奥の壁に付くので、いつもの場所(上の頂点)からは映らない。奥の壁の、扉と反対の端にカメラを置き、扉へ向ける(仮)。左右の見え方は、いつものカメラと同じ
  if (act === 'goal') { const pd0 = [-d[1], d[0]], q = pd0[0]+pd0[1] < 0 ? pd0 : [-pd0[0], -pd0[1]];
    pos = [mid[0]-d[0]*.26+q[0]*.26, mid[1]-d[1]*.26+q[1]*.26, zt-.02-.16]; tgt = [mid[0]+d[0]*.3-q[0]*.16, mid[1]+d[1]*.3-q[1]*.16, zf+.3]; }
  if (opt.cam) { pos = [bx0+opt.cam.pos[0], by0+opt.cam.pos[1], opt.cam.pos[2] ?? pos[2]]; tgt = [bx0+opt.cam.tgt[0], by0+opt.cam.tgt[1], zf+(opt.cam.tgt[2] ?? .28)]; }   // カメラの場所を指定する(部屋の角からの場所)
  // この場面の座標は左手系(画面で x は右下、y は左下、z は上)。カメラの「右」は、上 × 前 で求める
  const f = norm(sub(tgt,pos)), r = norm(cross([0,0,1],f)); let up = cross(r,f); if (up[2] < 0) up = up.map(v => -v);
  // 人物の動きの、区間ごとの長さ(秒)と合計
  const durs = kf.slice(1).map((k, i) => Math.max(.02, Math.hypot(...sub(k.p, kf[i].p))) / k.speed), T = durs.reduce((a, b) => a+b, 0);
  // 扉:外側の面に付き、外へ開く。hinge は蝶番の場所、dv は閉じたときに板が伸びる向き、n は部屋の内側への向き。t0〜:開く、t1〜:閉じる(秒)
  let leaf = null; { const wl = walls.find(w => w.leaf);
    if (wl) { const hw = LEAF.w/2, c = [wl.c[0]-wl.n[0]*W, wl.c[1]-wl.n[1]*W];
      leaf = { side:wl.side, c, dv:wl.dv, n:wl.n, hinge:[c[0]-wl.dv[0]*hw, c[1]-wl.dv[1]*hw], w:LEAF.w, z0:zf, z1:zf+LEAF.h,
        t0: act === 'start' ? .15 : durs[0]-.1, t1: act === 'start' ? LEAF.wait+(1.2-.1)/1.1 : durs[0]+durs[1]+.05 }; } }
  const path = [[mid[0]-d[0]*1.7, mid[1]-d[1]*1.7], mid, [mid[0]+e[0]*1.7, mid[1]+e[1]*1.7]];
  return { opt:{ act, din, dout, motif, landIn, stairMore, N }, o, zf, zt, d, rc, openSide, openTop: ['ladder','fall','land'].includes(act), more, hole, box:{ bx0, bx1, by0, by1 }, cells, cg, walls, inner, floor, hatch, steps, ladder, kf, durs, T, leaf, open:0, cam:{ pos, f, r, u:up }, tgt, path, moving: act==='elup' ? 1 : act==='eldn' ? -1 : 0 };
}
export function seen(dir, S) { const v = [...DIRS[dir], 0]; return (dot(v,S.cam.r) > 0 ? '右' : '左') + 'へ動きながら' + (dot(v,S.cam.f) < 0 ? '近づく' : '遠ざかる'); }
// 人物の場所と向き。出たあと少し、誰も映らない
// freeze:0〜1 を渡すと、動きのその割合の所で止める(確かめ用)
// 扉の開き具合(0 閉じている 〜 1 開いている)。t は、動きの初めからの秒
export function leafOpen(S, t) { const L = S.leaf; if (!L || t == null) return 0; const sm = v => { v = Math.max(0, Math.min(1, v)); return v*v*(3-2*v); };
  return Math.min(sm((t-L.t0)/LEAF.swing), 1-sm((t-L.t1)/LEAF.swing)); }
// 動きの初めから t 秒の人物(繰り返さない)。扉のあるカメラ空間では、扉の開き具合を S.open に入れる
export function actorAt(S, t) { S.open = leafOpen(S, t); if (t < 0 || t > S.T) return null;
  const kf = S.kf, durs = S.durs; let face = S.d;
  for (let i = 0; i < durs.length; i++) { const a = kf[i].p, b = kf[i+1].p, h = Math.hypot(b[0]-a[0], b[1]-a[1]);
    if (kf[i+1].face) face = kf[i+1].face; else if (h > 1e-6) face = [(b[0]-a[0])/h, (b[1]-a[1])/h];
    if (t <= durs[i]) { if (kf[i+1].hide) return null; const k = t/durs[i]; return { x:a[0]+(b[0]-a[0])*k, y:a[1]+(b[1]-a[1])*k, z:a[2]+(b[2]-a[2])*k, fx:face[0], fy:face[1], air:kf[i+1].air }; } t -= durs[i]; }
  return null; }
export function actor(S, now, freeze = null) { const { act, din, dout } = S.opt;
  const gap = 0.9;
  if (act === 'move') { const speed = 1.1, len = 1.7, T = 2*len/speed; let t = (now/1000) % (T+gap);
    if (freeze != null) t = freeze*T; if (t > T) return null;
    const dd = t*speed, [a,b,c] = S.path, k = dd < len ? dd/len : (dd-len)/len, [p0,p1] = dd < len ? [a,b] : [b,c];
    const a0 = Math.atan2(DIRS[din][1], DIRS[din][0]), a1 = Math.atan2(DIRS[dout][1], DIRS[dout][0]);
    let da = a1-a0; while (da > Math.PI) da -= 2*Math.PI; while (da < -Math.PI) da += 2*Math.PI;
    const w = Math.max(0, Math.min(1, (dd-len+.25)/.5)), ang = a0+da*w;
    return { x:p0[0]+(p1[0]-p0[0])*k, y:p0[1]+(p1[1]-p0[1])*k, z:0, fx:Math.cos(ang), fy:Math.sin(ang) }; }
  let t = (now/1000) % (S.T+gap); if (freeze != null) t = freeze*S.T;
  return actorAt(S, t);
}
// 壁(やその半分)を、人物の前に描くか後に描くか。near は「手前ほど大きい」数を返す関数
