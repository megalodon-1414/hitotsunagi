# カメラ空間の部品

カメラ空間1つの形と、その描き方。`prototypes/camera/` と、ゲーム本体が使う。直すのは `camera` の会話(`docs/handoff/camera.md`)。

| ファイル | 中身 | 画面 |
|---|---|---|
| `base.js` | 数(床と壁の厚み)、色、向き、出入口の形、小さな道具 | 使わない(描く道具 `poly` などは、渡された描く先に描くだけ) |
| `scene.js` | `scene(opt)`:カメラ空間1つの形。`actor(S, now, freeze)`:その時刻の人物。`seen(dir, S)`:映像での見え方の言葉 | 使わない |
| `draw-box.js` | `drawSpace(ctx, scale, S, A, view)`:箱庭にカメラ空間1つを描く。`drawBox(canvas, S, A, view)`:試し用に、枠ごと描く。`project(x, y, z, scale)` | 使う |
| `draw-cam.js` | `drawCam(canvas, S, A, now, view)`:映像を描く | 使う |

## 座標と向き

- 左手系。画面で x は右下、y は左下、z は上。1 = 1マス。
- 向き:`R` ↗(y が減る)、`L` ↖(x が減る)、`r` ↘、`l` ↙。
- 映像は、箱庭と左右・前後が逆に見える。

## scene(opt)

| 項目 | 中身 | なければ |
|---|---|---|
| `act` | アクション。`move` 歩く・曲がる、`stairs`、`ladder`、`fall`、`land`、`jump`、`jland`、`elin`、`elup`、`eldn`、`elout`(`ACTS`) | `move` |
| `din` | 入る向き(進む向き) | `R` |
| `dout` | 出る向き(`move` だけ) | `L` |
| `motif` | 形。`sq` 四角、`circ` 丸、`dia` ひし形 | `sq` |
| `landIn` | 階段:踊り場へ入る向き。梯子:梯子のある壁。`s` まっすぐ・向かい、`a` `b` 横 | `s` |
| `stairMore` | 階段の先に、階段の続きを描くか | `true` |
| `at` | カメラ空間を置くマス `{ x, y, z }`。階段は、奥(階段の側)のマス | 箱庭の真ん中 |
| `N` | 箱庭の大きさ(`at` がないときと、`drawBox` の枠に使う) | 8 |

返す物 `S` の主な中身:`o`(置いたマス)、`box`(部屋の範囲。階段は2マス)、`zf` `zt`(床の上と天井の高さ)、`walls`、`floor`、`hole`、`steps`、`ladder`、`cells`(隣のマス。道の続き)、`kf`(人物の道)、`cam`(カメラの位置と向き)。

`actor(S, now, freeze)` は `{ x, y, z, fx, fy, air }` か、誰も映らない間は `null`。`z` は床からの高さ。`now` はミリ秒。動きは繰り返す。

## 描く

```js
import { scene, actor } from './scene.js';
import { drawSpace } from './draw-box.js';
import { drawCam } from './draw-cam.js';

const list = [scene({ act:'move', din:'R', dout:'L', motif:'circ', at:{ x:1, y:1, z:0 } }), scene({ act:'stairs', din:'l', at:{ x:4, y:2, z:0 } })];
// 箱庭:先に、原点(マス 0,0,0 の場所)へ translate しておく。奥から順に描く
list.sort((a, b) => a.o.x + a.o.y - b.o.x - b.o.y).forEach(S => drawSpace(ctx, scale, S, actor(S, now), { ps:.6, frontWall:'low', cells:false }));
// 映像:カメラ空間1つにつき、canvas 1枚
drawCam(canvas, list[0], actor(list[0], now), now, { ps:.6, fov:100 });
```

- `view`(箱庭):`ps` 人物の大きさ、`frontWall` 手前の壁(`edge` 外側だけ=真ん中を隠さない。初めの値、`low` 下だけ、`none`)、`cells` 隣のマスを描くか、`camera` カメラを描くか、`palette` 色の差し替え(レイヤーの色など。`{ side, sideD, jambBox }`)。
- `drawPiece(ctx, scale, A)`:人物だけを描く(通路の上など、カメラ空間の外にいるとき)。`A.z` はマスの座標での足元の高さ。
- `view`(映像):`ps`、`mode`(`persp` 透視、`ortho` 平行)、`fov` 画角、`back` 引き、`label` 左上の字。
- `drawCam` は、canvas の表示の大きさ(CSS)に合わせて、中の大きさを決める。

## まだできないこと

- カメラ空間どうしの前後(レイヤー、通路との重なり)は、この部品では決めない。呼ぶ側が順に描く。
- 毎コマ全部を描き直す。箱庭はカメラ空間1つで約 2 ミリ秒(開発機)。数が増えるなら、動かない部分を1度だけ絵にして使い回す(`docs/backlog.md` の末尾)。そのための「人物なしで描く」「人物だけ描く」の分け方は、まだない。
- 上りきった側の階段・梯子、扉、スタートとゴールなどは、まだない(`docs/handoff/stage.md` の「足りない物」)。
