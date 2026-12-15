# 自動チェック

`npm run check` で実行する。GitHub でも、差分(プルリクエスト)と main への取り込みのたびに動く。

## 今あるチェック

### 文書の決まり(docs.mjs)

- 一覧を持つフォルダ(`docs/spec`、`decisions`、`research`、`playtests`、`archive`)で、すべての文書が `README.md` の一覧に載っているか。
- 文書の頭に「状態:」があるか。

### ページ(smoke.mjs)

各ページを、スマホの縦向きの大きさ(390×844)で開いて確かめる。ページは、手元に立てた小さなサーバー(`server.mjs`)経由で開く(ES モジュールはファイルを直接開くと読み込めないため)。

- 読み込みと操作の途中で、エラーが出ないか。
- CPUを4倍遅くした状態で、1秒あたりのコマ数(fps)を測る。
- 画面を撮って `check-output/` に保存する。結果は `check-output/report.json`。

エラーがあれば失敗(終了コード1)。fps は今は記録だけ(目標の数値が決まったら、下回ったら失敗にする。`FPS_MIN=50 npm run check` で試せる)。

今は入口のページ、箱庭の大きさの見比べ、道筋の試し、監視カメラの試し。試作ができたら、`smoke.mjs` の `PAGES` に足し、遊ばせ方を `PLAYERS` に足す。

## これから足すチェック(`docs/plan.md` の試-0)

- 接続表のテスト:`docs/spec/connections.md` の1行ずつを「この2つを繋ぐと、こうなるはず」の例にして、画面なしで確かめる。
- 試作のページを、映像を選んで繋ぐ操作つきで開く。

## ブラウザを自動で取得できない環境では

クラウドのセッションのように `npx playwright install chromium` ができない環境では、チェックが自動で次の順にブラウザを探す。

1. `CHROMIUM_PATH` に書いた場所
2. Playwright が取ってきたブラウザ
3. よくある場所(`/opt/pw-browsers/` など)に入っている Chromium

それでも見つからないときは、手元の Chromium の場所を渡す。

```
CHROMIUM_PATH=/path/to/chrome npm run check
```
