// 決まりの計算(src/rules)の確かめ。ユーザーが描いたステージ3で、設計どおりに繋がるかを見る。
import { deriveTypes, simulate, allOrders } from '../../src/rules/index.js';
const stage3 = {"v":2,"name":"ステージ 3","size":6,"flow":"up","note":"","spaces":[{"kind":"","note":"","cells":[[5,1]],"cams":[[10,0]]},{"kind":"","note":"","cells":[[0,-3],[-1,-4]],"cams":[[0,-8]]},{"kind":"","note":"","cells":[[0,4]],"cams":[[0,6]]},{"kind":"","note":"","cells":[[-5,0]],"cams":[[-12,-2]]}],"marks":[],"arrows":[{"type":"solid","pts":[[11,4],[11,3],[10,3]]},{"type":"solid","pts":[[2,-5],[1,-5],[1,-4]]},{"type":"solid","pts":[[10,3],[8,1]]},{"type":"wave","pts":[[8,1],[2,-5]]},{"type":"solid","pts":[[1,8],[1,9],[0,9],[-2,7]]},{"type":"wave","pts":[[-2,7],[-8,1]]},{"type":"solid","pts":[[-8,1],[-9,1],[-9,0]]},{"type":"wave","pts":[[1,-4],[1,8]]},{"type":"wave","pts":[[11,10],[11,4]]},{"type":"wave","pts":[[-9,0],[-9,-8]]}],"blocks":[{"a":5,"b":0,"type":"bld"},{"a":0,"b":5,"type":"bld","front":true},{"a":-1,"b":-4,"type":"bld","front":true}],"props":[],"rough":[]};
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('NG  rules  ' + m); } };
const d = deriveTypes(stage3);
ok(d.types.every(t => !t.problems.length), '型が読み取れる');
ok(d.types.map(t => t.inH.join()).join(' ') === '0,-1 -1,-1 0,1 -1,-1', '入口の向き');
ok(d.types.map(t => t.outH.join()).join(' ') === '-1,-1 0,1 -1,-1 0,-1', '出口の向き');
const r = simulate(stage3, d, [0, 1, 2, 3]);
ok(r.ok && r.goal, '設計の順でゴールに着く');
ok(r.steps.every(s => s.asDrawn), '設計の絵と同じ場所に置かれる: ' + JSON.stringify(r.steps.map(s => s.base)));
ok(!simulate(stage3, d, [2]).ok, '向きの合わないカットは繋がらない');
const a = allOrders(stage3, d);
ok(a.solutions.length === 1 && a.solutions[0].order.join('') === '0123', 'ゴールに着く順は1つ: ' + JSON.stringify(a.solutions));
// 初期配置:まだ繋いでいないカメラ空間は道を止める。繋いだら消える(0039)
{ const st = JSON.parse(JSON.stringify(stage3)); st.spaces[3].init = { da: 8, db: -1 };   // 4 を、1 から伸びる梯子の途中に置く
  const dd = deriveTypes(st), r1 = simulate(st, dd, [0, 1]);
  ok(r1.ok && !r1.steps[1].asDrawn && r1.steps[1].stopWhy === 'まだ使っていないカメラ空間', '置いてあるカメラ空間で道が止まる: ' + JSON.stringify(r1.steps[1] && [r1.steps[1].base, r1.steps[1].stopWhy]));
  st.spaces.forEach((sp, i) => { sp.init = { da: 0, db: i === 3 ? 0 : 0 }; });
  const d2 = deriveTypes(st), r2 = simulate(st, d2, [0, 1, 2, 3]);
  ok(r2.ok && r2.goal && r2.steps.every(x => x.asDrawn), '絵の場所に置いた初期配置は、設計の順を邪魔しない'); }
// ユーザーのステージ1(曲がる2つ)とステージ2(階段)も、番号の順で絵のとおりに繋がる
for (const [name, st] of [['ステージ1', {"v":2,"name":"ステージ 1","size":6,"flow":"up","note":"","spaces":[{"kind":"","note":"","cells":[[5,0]],"cams":[[8,-2]]},{"kind":"","note":"","cells":[[-5,0]],"cams":[[-12,-2]]}],"marks":[],"arrows":[{"type":"solid","pts":[[11,2],[11,1],[10,1]]},{"type":"solid","pts":[[-8,1],[-9,1],[-9,0]]},{"type":"wave","pts":[[11,10],[11,2]]},{"type":"wave","pts":[[10,1],[-8,1]]},{"type":"wave","pts":[[-9,0],[-9,-8]]}],"blocks":[],"props":[],"rough":[]}], ['ステージ2', {"v":2,"name":"チュートリアル 2 階段","size":6,"flow":"up","note":"","spaces":[{"kind":"","note":"","cells":[[5,2],[4,2],[3,1],[4,1]],"cams":[[4,0]]},{"kind":"","note":"","cells":[[-4,-2],[-3,-1],[-2,-1],[-3,-2]],"cams":[[-10,-6]]},{"kind":"","note":"","cells":[[-4,-5]],"cams":[[-10,-12]]}],"marks":[],"arrows":[{"type":"wave","pts":[[11,10],[11,6]]},{"type":"solid","pts":[[11,6],[11,5],[10,5],[6,3]]},{"type":"solid","pts":[[-2,-1],[-6,-3],[-7,-3],[-7,-4]]},{"type":"wave","pts":[[6,3],[-2,-1]]},{"type":"wave","pts":[[-7,-4],[-7,-8]]},{"type":"solid","pts":[[-7,-8],[-7,-9],[-8,-9]]}],"blocks":[{"a":5,"b":1,"type":"bld"},{"a":-5,"b":-2,"type":"bld"}],"props":[{"a":4,"b":2,"type":"stair","dir":0},{"a":2,"b":1,"type":"stair","dir":0},{"a":0,"b":0,"type":"stair","dir":0},{"a":-2,"b":-1,"type":"stair","dir":0}],"rough":[]}]]) {
  const dd = deriveTypes(st), rr = simulate(st, dd, dd.types.map((_, i) => i));
  ok(rr.ok && rr.goal && rr.steps.every(x => x.asDrawn), name + ':番号の順で、絵と同じ場所に置かれてゴールに着く');
}
// リポジトリに置いたステージ(src/data/stages)も、番号の順で絵のとおりに繋がる
import { readFileSync, readdirSync } from 'node:fs';
for (const f of readdirSync(new URL('../../src/data/stages/', import.meta.url)).filter(f => f.endsWith('.json'))) {
  const st = JSON.parse(readFileSync(new URL('../../src/data/stages/' + f, import.meta.url), 'utf8')), dd = deriveTypes(st);
  for (let n = 1; n <= dd.types.length; n++) { const rr = simulate(st, dd, dd.types.map((_, i) => i).slice(0, n));
    ok(rr.ok && rr.steps[n - 1].asDrawn && (n < dd.types.length || rr.goal), `stages/${f}:${n} つ目まで繋いだ時点で、絵のとおり`); }
}
// 遊べる形に直す(src/view/level.js):ステージ1は、部品も初期配置も揃っていて、仮の初期配置から設計の順でゴールに届く
{ const { buildLevel, stateOf } = await import('../../src/view/level.js');
  const L = buildLevel(JSON.parse(readFileSync(new URL('../../src/data/stages/01.json', import.meta.url), 'utf8')));
  ok(L.problems.length === 0, '遊べる版:ステージ1に足りない物が無い: ' + L.problems.join(' / '));
  ok(L.start.opt.din === 'R' && L.goal.opt.din === 'R', '遊べる版:スタートを出る向きと、ゴールへ入る向き');
  const s0 = stateOf(L, []), s2 = stateOf(L, [0, 1]);
  ok(s0.ok && !s0.goal && s0.places.join(' ') === L.spaces.map(sp => sp.init).join(' '), '遊べる版:始めは初期配置');
  ok(s2.ok && s2.goal && s2.places.join(' ') === '5,0 -5,0', '遊べる版:設計の順でゴールに届く');
  ok(!stateOf(L, [1]).ok, '遊べる版:向きの合わない映像は繋がらない');
  // 道の見せ方(0051):繋いでいる列の先は、1マスだけで、先へ向かって透明。ゴールの映像を繋ぐと、ゴールまで全部出る
  const hero = st => st.roads.filter(c => c.own === 'hero');
  ok(hero(s0).length === 1 && !!hero(s0)[0].fade, '遊べる版:始めは、スタートから1マスだけの道');
  ok(hero(s2).filter(c => c.fade).length === 1, '遊べる版:ゴールに届いても、繋ぐまでは先の道は1マスだけ');
  const s3 = stateOf(L, [0, 1], true); ok(hero(s3).length > hero(s2).length && hero(s3).every(c => !c.fade), '遊べる版:ゴールの映像を繋ぐと、ゴールまでの道が出る');
  // まだ繋いでいない空間の道:箱庭の端で止まった道だけ、端のマスが透明になる
  const other = s0.roads.filter(c => c.own !== 'hero'), M = L.size - 1, inBox = (x, y) => Math.abs(x) <= M && Math.abs(y) <= M && Math.abs(x - y) <= M;
  ok(other.some(c => c.fade) && other.filter(c => c.fade).every(c => !inBox(c.x + c.fade[0], c.y + c.fade[1])), '遊べる版:端で止まった道の、端のマスだけが透明'); }
// 映像での向き(0048・0052):映像の左右が同じなら、箱庭での向きが違っても繋がり、後の空間は90度ずつ回して置かれる
{ const st = { v:2, name:'回す', size:6, flow:'up', spaces:[{ cells:[[0,0]], cams:[] }, { cells:[[-3,-3],[-2,-3],[-3,-4],[-2,-4]].slice(0, 2), cams:[] }], arrows:[
    { type:'wave', pts:[[11,10],[11,6]] },
    { type:'solid', pts:[[0,1],[1,1],[1,2]] }], blocks:[] };                    // 右下へ入って、左下へ出る(映像では、右へ入って左へ出る)
  const d1 = deriveTypes(st), t = d1.types[0], r1 = simulate(st, d1, [0]), s = r1.steps[0];
  ok(t.inV.lr === 1 && t.outV.lr === -1, '映像での向き:右へ入って、左へ出る');
  ok(r1.ok && s.rot === 3 && s.inH.join() === '0,-1' && s.outH.join() === '1,0', '箱庭での向きが違えば、回して置く: ' + JSON.stringify([r1.ok, s.rot, s.inH, s.outH, s.reason]));
  ok(s.base.length === 1 && s.path[0].join() === s.roadIn[s.roadIn.length - 1].join(), '回しても、入口は道の先に合う: ' + JSON.stringify([s.base, s.path, s.roadIn])); }
// 階段の空間を回しても、床の並びと高さは変わらない。高さのある道筋(src/view/track.js)は、見た目で途切れない
{ const st = JSON.parse(readFileSync(new URL('../../src/data/stages/02.json', import.meta.url), 'utf8')), d2 = deriveTypes(st);
  ok(JSON.stringify(d2.types[1].floors) === JSON.stringify([{ a:-2, b:-1, z:0, dir:[-1,0] }, { a:-3, b:-1, z:1, dir:null }]), '階段の先に、1つ高い踊り場: ' + JSON.stringify(d2.types[1].floors));
  const flip = JSON.parse(JSON.stringify(st)); flip.arrows[0].pts = [[11,10],[9,10]]; flip.blocks = []; flip.spaces.forEach(sp => { delete sp.init; });   // スタートから左上へ出る形にして、映像の左右を逆にする
  ok(!simulate(flip, deriveTypes(flip), [0]).ok, '映像の左右が逆なら、繋がらない');
  const { buildLevel, stateOf } = await import('../../src/view/level.js'), { makeTrack } = await import('../../src/view/track.js'), L = buildLevel(st);
  ok(L.problems.length === 0, '遊べる版:ステージ2に足りない物が無い: ' + L.problems.join(' / '));
  ok(L.solutions.length === 1 && L.solutions[0].join('') === '012', '遊べる版:ステージ2の解は、設計の順だけ: ' + JSON.stringify(L.solutions));
  const end = stateOf(L, [0, 1, 2], true), flat = p => [p[0] - p[2], p[1] - p[2]];
  ok(end.goal && end.segs.every((s, i) => !i || Math.hypot(...flat(s.a).map((v, k) => v - flat(end.segs[i - 1].b)[k])) < 1e-9), '遊べる版:スタートからゴールまで、道筋が見た目で途切れない');
  ok(end.segs[end.segs.length - 1].b.join() === '-4.5,-4.5,0', '遊べる版:道筋が、ゴールの真ん中で終わる');
  const tr = makeTrack(end.segs, { lip:-.75 }); let jump = 0, ph = 0, last = null;
  for (let x = 0; x <= tr.total; x += .01) { const p = tr.at(x), q = [p.x - p.z, p.y - p.z], f = tr.phase(x); if (last) { jump = Math.max(jump, Math.hypot(q[0] - last.q[0], q[1] - last.q[1])); ph = Math.max(ph, Math.min(Math.abs(f - last.f), 1 - Math.abs(f - last.f))); } last = { q, f }; }
  ok(jump < .06 && ph < .05, '遊べる版:人物の場所と足運びが、飛ばない: ' + jump.toFixed(3) + ' ' + ph.toFixed(3)); }
console.log(bad ? `NG  rules  ${bad} 件` : 'OK  rules  ステージ1〜3:型の読み取り、設計の順、全部の順。映像での向き、回す、階段の道筋');
process.exit(bad ? 1 : 0);
