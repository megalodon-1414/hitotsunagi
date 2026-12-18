状態:現行(分け方はユーザーが 2026-12-16 に決めた。中の「案」は Claude の提案)
最終確認:2026-12-16
書いた人:Claude(setup の会話から)

# 引き継ぎ

2026-12-16 に、会話を3つに分けることにした。新しい会話は、まず自分の引き継ぎを読む。

| 文書 | 会話(報告での名前) | 役目 |
|---|---|---|
| `stage.md` | ステージ(`stage`) | 今ある物で、遊べるゲームにする。足りない物は作るか、ほかの会話に頼む |
| `design.md` | ゲームデザイン(`design`) | これからのゲームデザインを話す。決まったことを仕様と決定の記録にする。計画(`plan.md`)も持つ |
| `tools.md` | 道具と連携(`tools`。2026-12-18 に `design` から分けた) | スケッチと決まりの計算、型の一覧、見比べページ、自動チェック、各会話への依頼と進み具合の管理(`plan.md` の「最後に読んだ報告」も持つ) |
| `camera.md` | カメラ空間(`camera`。これまでの `setup` の会話) | カメラ空間の見え方の調整と、新しいカメラ空間 |

## 始め方(新しい会話に貼る1行)

```
megalodon-1414/hitotsunagi の docs/handoff/stage.md を読んで、ステージの会話を始めて
```

```
megalodon-1414/hitotsunagi の docs/handoff/design.md を読んで、ゲームデザインの会話を始めて
```

```
megalodon-1414/hitotsunagi の docs/handoff/tools.md を読んで、道具と連携の会話を始めて
```

## 3つの会話がぶつからないための約束(案)

- **触る場所を分ける。** `stage` は `src/` と `prototypes/routes/`。`camera` は `src/camera-space/` と `prototypes/camera/`。`design` は `docs/spec/`、`docs/plan.md`、`docs/backlog.md`。`tools` は `prototypes/sketch/`、`src/rules/`、`src/data/`。
- **`plan.md` の「最後に読んだ報告」は、`tools` の会話だけが書き換える**(2026-12-18 から。それまでは `design`)。 ほかの会話は触らない(同じ行を3つの会話が書き換えると、差分がぶつかる)。
- **決定の番号は、差分を出す直前に main を取り直して、空いている次の番号を使う。** 次は 0038。
- **ほかの会話に頼みたいことは、報告の「司令塔へ」に書く。** ユーザーが、その会話に伝える。
