# 面に重ねる素材

ユーザーが選んだ素材。出どころは ambientCG(https://ambientcg.com)。ライセンスは CC0(商用の利用、ファイルの再配布ができる)。

| ファイル | 元の素材 | 作り方 |
|---|---|---|
| `paving-ao.jpg` | PavingStones017(1K-JPG)の AmbientOcclusion | 512 に縮小、明るさだけ |
| `paving-normal.jpg` | PavingStones017 の NormalGL | 512 に縮小 |
| `metal-mix.jpg` | Metal052C(1K-JPG)の Color と Roughness | Color の明るさに Roughness を薄く重ねて、明るさだけの1枚にした(仮の作り方) |

どれも継ぎ目なしで並ぶ。使い方は `src/bridge/gl.js`(3D)と `src/bridge/texture.js` の `rawTex`(2D)。
