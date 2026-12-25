// 橋の形の決まり(画面なし)。道も、カメラが映す空間も、橋の一部として同じ決まりで作る。
//   どのマスの形も「そのマスの場所・繋がる向き・テーマ」だけで決まる。だから、何マス続いても、どこで切っても、形は崩れない(確かめは tools/check/bridge.mjs)
//   石のアーチ橋:足とアーチは、床の縁から ins だけ内側に引っ込む(手すり・床と、足の面をずらす)。角(塔)の隣では、足から塔までを小さなアーチ1つにする(半分で切れたアーチにしない)
//   部品はすべて目盛り(1マスを SUB 個に割ったもの)の上に置く
export const SUB = 8, U = 1/SUB, DECK = 0.16, ZMIN = 0.25, LAMP = 0.75;   // 目盛り、床の厚み(カメラ空間の FLOOR と同じ)、足のいちばん低い高さ
export const mod = (a, n) => ((a % n) + n) % n;

// テーマ:空間や道が持つ、橋の形と色(どれも仮)。under 下の形、pw 足の半分の幅、rail 手すりの形、rt・rh 手すりの厚みと高さ(高さは一律)、lamp 街灯の周期(0 はなし)、tex 側面の模様
export const THEMES = {
  arch:   { name:'石のアーチ橋', under:'arch', pw:U, crown:U, ins:U/2, rail:'solid', rt:U/2, rh:1.5*U, lamp:0, tex:'stone',
            col:{ walk:'#f4efe3', cap:'#e9dfca', side:'#cdb999', sideD:'#a8926f', rail:'#d6c4a5', railD:'#b29c79' } },
  girder: { name:'桁橋', under:'girder', pw:U, gd:2*U, gin:U, rail:'post', rt:U/4, rh:1.5*U, lamp:0, tex:'concrete',
            col:{ walk:'#f2f1ec', cap:'#dfe2e0', side:'#b8c2c1', sideD:'#8c999a', rail:'#c0563c', railD:'#98402b' } },
};
const SIDES = ['px','nx','py','ny'], OPP = { px:'nx', nx:'px', py:'ny', ny:'py' };
const dirOf = (dx, dy) => dx > 0 ? 'px' : dx < 0 ? 'nx' : dy > 0 ? 'py' : 'ny';

// マスごとの、繋がる向き。道筋の順に並んだマスから決める。両端は、そのまままっすぐ先へ続くものとして開ける。1マスだけのときは axis('x'|'y')か、links(向きの一覧。曲がる空間は ['py','nx'] など)で決める
export function linksOf(chunk) { const cs = chunk.cells, n = cs.length;
  return cs.map((c, i) => { const L = new Set();
    if (n === 1 && chunk.links) { chunk.links.forEach(k => L.add(k)); return L; }
    if (n === 1) { (chunk.axis === 'x' ? ['px','nx'] : ['py','ny']).forEach(k => L.add(k)); return L; }
    for (const j of [i-1, i+1]) if (cs[j]) L.add(dirOf(cs[j].x-c.x, cs[j].y-c.y));
    if (i === 0 || i === n-1) L.add(OPP[[...L][0]]);
    return L; }); }
export const axisOf = L => L.has('px') && L.has('nx') ? 'x' : L.has('py') && L.has('ny') ? 'y' : 'c';

// アーチの下の線。u は橋に沿った場所(マスの座標)。足は「場所 % 周期 == 0」のマスの真ん中に立つ。足の中は 0 を返す
export function span(th, period, zb, u) { const c0 = Math.floor((u-.5)/period)*period+.5, p0 = c0+th.pw, p1 = c0+period-th.pw;
  const a = (p1-p0)/2, top = zb-th.crown, b = Math.min(a, top-ZMIN); return { p0, p1, a, m:(p0+p1)/2, b, zs:top-b }; }
export function soffit(th, period, zb, u) { const s = span(th, period, zb, u); if (u <= s.p0+1e-9 || u >= s.p1-1e-9) return 0;
  return s.zs + s.b*Math.sqrt(Math.max(0, 1-((u-s.m)/s.a)**2)); }
// アーチの1マス分の下の線。足のあるマスでは、足の上(アーチの付け根の高さ zs)で平らにする。足そのものは、別の箱(pier)として出す
function profile(th, period, zb, w, solidLo, solidHi) { const N = 48, pts = [], pier = mod(w, period) === 0, zs = span(th, period, zb, w+.25).zs, a2 = (.5-th.pw)/2, top = zb-th.crown;
  for (let i = 0; i <= N; i++) { const u = w+i/N, z = soffit(th, period, zb, u);
    if (pier && u >= w+.5-th.pw-1e-9 && u <= w+.5+th.pw+1e-9) { pts.push([u, zs]); continue; }
    if (pier && ((solidLo && u < w+.5) || (solidHi && u > w+.5))) { const m = u < w+.5 ? w+a2 : w+1-a2; pts.push([u, zs+(top-zs)*Math.sqrt(Math.max(0, 1-((u-m)/a2)**2))]); continue; }   // 塔の隣:足から塔までの小さなアーチ
    pts.push([u, i === 0 || i === N ? Math.max(z, soffit(th, period, zb, u+(i ? -1e-6 : 1e-6))) : z]); }
  return { pts, pier:pier ? { zs } : null, zmin:Math.min(...pts.map(p => p[1])) }; }

const strip = (c, side, a0, a1, rt) => side === 'py' ? { x0:c.x+a0, x1:c.x+a1, y0:c.y+1-rt, y1:c.y+1 } : side === 'ny' ? { x0:c.x+a0, x1:c.x+a1, y0:c.y, y1:c.y+rt }
  : side === 'px' ? { x0:c.x+1-rt, x1:c.x+1, y0:c.y+a0, y1:c.y+a1 } : { x0:c.x, x1:c.x+rt, y0:c.y+a0, y1:c.y+a1 };

// 橋のひとかたまり(chunk)から、描く部品の一覧を作る。
//   chunk:{ theme テーマの名前, H 歩く面の高さ, cells [{x,y}] 道筋の順, axis(1マスだけのとき) }  opt:{ period 足の周期 }
//   部品:{ kind:'box', part, b:{x0,x1,y0,y1,z0,z1}, cell } / { kind:'arch', axis, x, y, zb, prof, pier, endHi, b, cell }
export function build(chunk, opt = {}) { const th = THEMES[chunk.theme], period = opt.period || 1, H = chunk.H, zb = H-DECK, out = [], links = linksOf(chunk);
  const has = (x, y) => chunk.cells.some(c => c.x === x && c.y === y), axes = links.map(axisOf), corner = (x, y) => { const k = chunk.cells.findIndex(c => c.x === x && c.y === y); return k >= 0 && axes[k] === 'c'; }, ins = th.ins || 0;
  chunk.cells.forEach((c, i) => { const L = links[i], ax = axisOf(L), w = ax === 'x' ? c.x : c.y, cx = c.x+.5, cy = c.y+.5;
    const box = (part, b, z0, z1) => out.push({ kind:'box', part, b:{ ...b, z0, z1 }, cell:i });
    box('deck', { x0:c.x, x1:c.x+1, y0:c.y, y1:c.y+1 }, zb, H);
    // 下の形
    if (th.under === 'arch') {
      if (ax === 'c') box('pier', { x0:c.x+(L.has('nx') ? 0 : ins), x1:c.x+1-(L.has('px') ? 0 : ins), y0:c.y+(L.has('ny') ? 0 : ins), y1:c.y+1-(L.has('py') ? 0 : ins) }, 0, zb);   // 角は、塔(水面まで詰まった塊)。繋がらない側だけ引っ込む
      else { const p = ax === 'x' ? profile(th, period, zb, w, corner(c.x-1, c.y), corner(c.x+1, c.y)) : profile(th, period, zb, w, corner(c.x, c.y-1), corner(c.x, c.y+1));
        if (p.pier) box('pier', ax === 'x' ? { x0:cx-th.pw, x1:cx+th.pw, y0:c.y+ins, y1:c.y+1-ins } : { x0:c.x+ins, x1:c.x+1-ins, y0:cy-th.pw, y1:cy+th.pw }, 0, p.pier.zs);
        out.push({ kind:'arch', axis:ax, x:c.x, y:c.y, ins, zb, prof:p.pts, pier:null, endHi:!(ax === 'x' ? has(c.x+1, c.y) : has(c.x, c.y+1)), b:ax === 'x' ? { x0:c.x, x1:c.x+1, y0:c.y+ins, y1:c.y+1-ins, z0:p.zmin, z1:zb } : { x0:c.x+ins, x1:c.x+1-ins, y0:c.y, y1:c.y+1, z0:p.zmin, z1:zb }, cell:i }); }
    } else { const g = th.gin, z0 = zb-th.gd;
      box('girder', { x0:c.x+g, x1:c.x+1-g, y0:c.y+g, y1:c.y+1-g }, z0, zb);
      for (const k of L) box('girder', k === 'px' ? { x0:c.x+1-g, x1:c.x+1, y0:c.y+g, y1:c.y+1-g } : k === 'nx' ? { x0:c.x, x1:c.x+g, y0:c.y+g, y1:c.y+1-g } : k === 'py' ? { x0:c.x+g, x1:c.x+1-g, y0:c.y+1-g, y1:c.y+1 } : { x0:c.x+g, x1:c.x+1-g, y0:c.y, y1:c.y+g }, z0, zb);
      if (ax === 'c' || mod(w, period) === 0) box('pier', { x0:cx-th.pw, x1:cx+th.pw, y0:cy-th.pw, y1:cy+th.pw }, 0, z0); }
    // 手すり:繋がらない辺に付く。柱は、マスの境目(半分ずつ)と真ん中。角は角の柱
    const rt = th.rt, rh = th.rh, solid = th.rail === 'solid', ph = H+rh+(solid ? U/2 : 0);
    for (const side of SIDES) { if (L.has(side)) continue; const alongX = side === 'py' || side === 'ny', lo = alongX ? 'nx' : 'ny', hi = alongX ? 'px' : 'py', wa = alongX ? c.x : c.y;
      const cLo = !L.has(lo), cHi = !L.has(hi), s0 = cLo ? rt : rt/2, e1 = 1-(cHi ? rt : rt/2);
      const post = (a0, a1, lampAt) => { const lamp = th.lamp && lampAt !== null && (side === 'ny' || side === 'nx') && mod(lampAt, th.lamp) === 0;   // 街灯は、奥の側の手すりだけ(人物を隠さない)
        box('post', strip(c, side, a0, a1, rt), H, lamp ? H+LAMP : ph);
        if (lamp) box('lamp', strip(c, side, a0 === 0 ? 0 : 1-U, a0 === 0 ? U : 1, rt), H+LAMP, H+LAMP+1.5*U); };
      if (!cLo) post(0, s0, wa); else if (alongX) post(0, s0, null);
      if (!cHi) post(e1, 1, wa+1); else if (alongX) post(e1, 1, null);
      post(.5-rt/2, .5+rt/2, null);
      for (const [a0, a1] of [[s0, .5-rt/2], [.5+rt/2, e1]]) {
        if (solid) box('rail', strip(c, side, a0, a1, rt), H, H+rh);
        else { box('rail', strip(c, side, a0, a1, rt), H+rh-U/2, H+rh); box('rail', strip(c, side, a0, a1, rt), H+rh/2-U/4, H+rh/2+U/4); } } }
    // 内側の角:繋がる辺が2つ出会う角に、柱を1本
    for (const [a, b2, bx] of [['nx','ny',{ x0:c.x, x1:c.x+rt, y0:c.y, y1:c.y+rt }], ['px','ny',{ x0:c.x+1-rt, x1:c.x+1, y0:c.y, y1:c.y+rt }], ['px','py',{ x0:c.x+1-rt, x1:c.x+1, y0:c.y+1-rt, y1:c.y+1 }], ['nx','py',{ x0:c.x, x1:c.x+rt, y0:c.y+1-rt, y1:c.y+1 }]])
      if (L.has(a) && L.has(b2)) box('post', bx, H, ph);
  });
  return out; }
