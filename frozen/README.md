# 前の形の控え(変えない)

検証で、前の形と今の形の両方を遊んでもらうための置き場。中の物は、直さない。見た目や不具合の直しも入れない。

| 控え | 中身 | 遊ぶ所 |
|---|---|---|
| `2026-12-28/` | 用意された2つの映像を選んで繋ぐ形(差分106の時点の `play3d/`)。ステージは 1 曲がる、2 階段、4 窓 → 門 | [ステージ1](https://megalodon-1414.github.io/hitotsunagi/frozen/2026-12-28/play3d/) / [2](https://megalodon-1414.github.io/hitotsunagi/frozen/2026-12-28/play3d/?stage=2) / [4](https://megalodon-1414.github.io/hitotsunagi/frozen/2026-12-28/play3d/?stage=4) |

- 遊ぶのに要るファイルを、フォルダの形のまま全部写してある。外のファイルは何も読まないので、本体(`src/`)を直しても変わらない。
- `SHA256SUMS` に、写したときの中身の印がある。1文字でも変わるか、ファイルが増減すると、`npm run check`(`tools/check/frozen.mjs`)が落ちる。
- 端末に覚える設定(演出の長さ、砂嵐の見え方)だけは、`prototypes/` の古いページと共通。試遊では、設定を触っていない端末を使う。
