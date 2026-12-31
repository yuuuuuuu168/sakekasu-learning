# 実技ラボ

CKA・CKAD・CKS のような実技試験の練習用の課題。選択式の問題と違い、手元の kind で実際に手を動かして解く。

- 課題のデータ（課題文、ヒント、模範解答、初期状態を作るスクリプト、採点スクリプト）は、問題と同じく
  非公開リポジトリ sakekasu-learning-content に置く（[question-data.md](question-data.md)）
- 解くのと採点は手元で行う。content リポジトリの `lab.sh` が kind のクラスタを用意し、初期状態を作り、採点する
- このサイトは、課題文・ヒント・模範解答を表示し、合否を記録するところまでを受け持つ

## 置き場所と形式

```
content/<分野>/<資格>/labs/<課題ID>/
  lab.json      題名（title）、出題範囲（domain）、目安の分数（minutes）、使う Namespace（namespaces）
  task.md       課題文。1 行目は「# 題名」（手元のコマンドでも単体で表示するため。画面では外す）
  hints.md      ヒント（任意）
  solution.md   模範解答と解説
  setup.sh      初期状態を作る
  check.sh      採点する
  solution.sh   模範解答を当てる（検証用）
  cleanup.sh    Namespace の外に作ったものを消す（任意）
content/<分野>/<資格>/labs/kubernetes-version
                クラスタの Kubernetes の版（kind のノードイメージのタグ）。試験の環境の版に合わせる
```

- 課題 ID は問題番号と同じ文字の決まり（英数字と `. _ -`）。同じ資格の問題番号と重ねない
- ビルド（`infra/scripts/questions/labs.ts`）が読むのは `lab.json` と Markdown だけ。スクリプトは置き忘れが
  無いことだけを確かめる。`kubernetes-version` は `lab.sh` だけが使う
- 課題が正しく採点できるかは、content リポジトリの CI が kind で確かめる（`./lab.sh verify`。初期状態では不合格、
  模範解答を当てると合格）

## 出力と API

- 資格のファイル（`questions/<category>/<exam>.json`）に `labs` を、カタログの資格に `labIds` を載せる。
  実技ラボの無い資格には、どちらも載せない
- `GET /exams/{category}/{exam}/questions` の応答に、課題の一覧（`labs`。題名と習熟度だけ）を含める
- `GET /exams/{category}/{exam}/labs/{id}` が課題文・ヒント・模範解答を返す
- `POST /exams/{category}/{exam}/labs/{id}/result` が合否（`{ "passed": true }`）を記録する

選択式の問題は採点をサーバーで行い、正解を回答後にしか返さないが、実技ラボは手元で採点するものなので、
合否は自己申告で、模範解答も課題文と一緒に返す（画面では折りたたんでおく）。

## 記録

合否は回答履歴と同じテーブルに、同じ形（直近の合否の並び）で持つ。キーは `<category>/<exam>#lab:<課題ID>`
（`shared/labs.ts`）。問題番号には `:` を使えないので、同じ資格の問題とは重ならない。

- 習熟度は問題と同じく直近 2 回の合否で決める（2 回続けて合格でバッチリ）。記録の無い課題は「未着手」と表示する
- 資格の「履歴をリセット」では、問題の履歴と一緒に消える
- 資格一覧とカタログでは、問題の習熟度とは別に数える（`labCount` と `labMastery`）

## 画面

- 資格のページに「実技ラボ」の一覧を出す。問題の無い資格（実技だけの資格）では、演習と問題マップを出さない
- 課題のページ（`/exams/<category>/<exam>/labs/<課題ID>`）に、課題文、手元で打つコマンド、ヒント、模範解答、
  合否の記録、前後の課題へのリンクを置く
