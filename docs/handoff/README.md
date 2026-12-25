状態:現行(分け方はユーザーが 2026-12-16 に決めた。中の「案」は Claude の提案)
最終確認:2026-12-22
書いた人:Claude(setup の会話から)

# 引き継ぎ

2026-12-16 に、会話を3つに分けることにした。新しい会話は、まず自分の引き継ぎを読む。

**2026-12-22 から 1月15日までは、`play.md` の会話1つで、遊べる版を最後まで作る**(ユーザーが了承)。`stage` `tools` `camera` の会話は、その間は使わない。

| 文書 | 会話(報告での名前) | 役目 |
|---|---|---|
| `play.md` | 遊べる版(`play`) | ステージ1〜3、グラフィックマッチ、視線を遊べる形にし、試遊に出す |
| `play-1225.md` | 遊べる版(`play`) | 12月25日の作業の指針。26日の試遊に間に合わせる順番 |
| `stage.md` | ステージ(`stage`) | 今ある物で、遊べるゲームにする。足りない物は作るか、ほかの会話に頼む |
| `design.md` | ゲームデザイン(`design`) | これからのゲームデザインを話す。決まったことを仕様と決定の記録にする。計画(`plan.md`)も持つ |
| `tools.md` | 道具と連携(`tools`。2026-12-18 に `design` から分けた) | スケッチと決まりの計算、型の一覧、見比べページ、自動チェック、各会話への依頼と進み具合の管理(`plan.md` の「最後に読んだ報告」も持つ) |
| `camera.md` | カメラ空間(`camera`。これまでの `setup` の会話) | カメラ空間の見え方の調整と、新しいカメラ空間 |
| `hero.md` | ゲームデザイン(`design`) | **依頼**(2026-12-26):`play3d` の仮の人物を、新しい主人公のモデルに差し替える。差分は `hero-swap.patch` |

## 始め方(新しい会話に貼る1行)

```
megalodon-1414/hitotsunagi の docs/handoff/play.md を読んで、遊べる版の会話を始めて
```

```
megalodon-1414/hitotsunagi の docs/handoff/stage.md を読んで、ステージの会話を始めて
```

```
megalodon-1414/hitotsunagi の docs/handoff/design.md を読んで、ゲームデザインの会話を始めて
```

```
megalodon-1414/hitotsunagi の docs/handoff/tools.md を読んで、道具と連携の会話を始めて
```

新しい主人公のモデルの依頼(ゲームデザインの会話に貼る):

```
megalodon-1414/hitotsunagi のブランチ hero-model の docs/handoff/hero.md を読んで、主人公のモデルを差し替えて
```

## 会話がぶつからないための約束(案)

- `play` が動いている間は、`play` が `src/` 全部と `tools/check/` を持つ。`design` は `docs/spec/`、`docs/plan.md`、`docs/roadmap.md`、`docs/backlog.md`。「最後に読んだ報告」も `design` が書き換える。

- **触る場所を分ける。** `stage` は `src/` と `prototypes/routes/`。`camera` は `src/camera-space/` と `prototypes/camera/`。`design` は `docs/spec/`、`docs/plan.md`、`docs/backlog.md`。`tools` は `prototypes/sketch/`、`src/rules/`、`src/data/`。
- **`plan.md` の「最後に読んだ報告」は、`tools` の会話だけが書き換える**(2026-12-18 から。それまでは `design`)。 ほかの会話は触らない(同じ行を3つの会話が書き換えると、差分がぶつかる)。
- **決定の番号は、差分を出す直前に main を取り直して、空いている次の番号を使う。** 
- **ほかの会話に頼みたいことは、報告の「司令塔へ」に書く。** ユーザーが、その会話に伝える。
