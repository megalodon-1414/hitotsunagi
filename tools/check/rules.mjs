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
// ユーザーのステージ1(曲がる2つ)とステージ2(階段)も、番号の順で絵のとおりに繋がる
for (const [name, st] of [['ステージ1', {"v":2,"name":"ステージ 1","size":6,"flow":"up","note":"","spaces":[{"kind":"","note":"","cells":[[5,0]],"cams":[[8,-2]]},{"kind":"","note":"","cells":[[-5,0]],"cams":[[-12,-2]]}],"marks":[],"arrows":[{"type":"solid","pts":[[11,2],[11,1],[10,1]]},{"type":"solid","pts":[[-8,1],[-9,1],[-9,0]]},{"type":"wave","pts":[[11,10],[11,2]]},{"type":"wave","pts":[[10,1],[-8,1]]},{"type":"wave","pts":[[-9,0],[-9,-8]]}],"blocks":[],"props":[],"rough":[]}], ['ステージ2', {"v":2,"name":"チュートリアル 2 階段","size":6,"flow":"up","note":"","spaces":[{"kind":"","note":"","cells":[[5,2],[4,2],[3,1],[4,1]],"cams":[[4,0]]},{"kind":"","note":"","cells":[[-4,-2],[-3,-1],[-2,-1],[-3,-2]],"cams":[[-10,-6]]},{"kind":"","note":"","cells":[[-4,-5]],"cams":[[-10,-12]]}],"marks":[],"arrows":[{"type":"wave","pts":[[11,10],[11,6]]},{"type":"solid","pts":[[11,6],[11,5],[10,5],[6,3]]},{"type":"solid","pts":[[-2,-1],[-6,-3],[-7,-3],[-7,-4]]},{"type":"wave","pts":[[6,3],[-2,-1]]},{"type":"wave","pts":[[-7,-4],[-7,-8]]},{"type":"solid","pts":[[-7,-8],[-7,-9],[-8,-9]]}],"blocks":[{"a":5,"b":1,"type":"bld"},{"a":-5,"b":-2,"type":"bld"}],"props":[{"a":4,"b":2,"type":"stair","dir":0},{"a":2,"b":1,"type":"stair","dir":0},{"a":0,"b":0,"type":"stair","dir":0},{"a":-2,"b":-1,"type":"stair","dir":0}],"rough":[]}]]) {
  const dd = deriveTypes(st), rr = simulate(st, dd, dd.types.map((_, i) => i));
  ok(rr.ok && rr.goal && rr.steps.every(x => x.asDrawn), name + ':番号の順で、絵と同じ場所に置かれてゴールに着く');
}
console.log(bad ? `NG  rules  ${bad} 件` : 'OK  rules  ステージ1〜3:型の読み取り、設計の順、全部の順');
process.exit(bad ? 1 : 0);
