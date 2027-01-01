import type { Mastery } from '../../../shared/mastery';
import { MASTERY_UI } from './mastery-ui';

/**
 * 実技ラボの習熟度の呼び方。問題と同じく直近 2 回の合否で決めるが、
 * 一度も記録していない課題は「未回答」ではなく「未着手」と呼ぶ
 */
export function labMasteryLabel(mastery: Mastery): string {
  return mastery === 'unanswered' ? '未着手' : MASTERY_UI[mastery].label;
}

/**
 * 課題文の先頭にある題名の見出し（# 題名）を外す。
 * 課題文は手元のコマンドでも単体で表示するので題名から始まるが、画面では題名を別に出している
 */
export function taskBody(task: string): string {
  return task.replace(/^# [^\n]*\n+/, '');
}

/** 手元の content リポジトリで打つコマンド */
export function labCommands(id: string): { command: string; what: string }[] {
  return [
    { command: `./lab.sh start ${id}`, what: '初期状態を作る' },
    // クラスタは Kubernetes の版ごとに分かれるので、どの課題のクラスタかを課題 ID で指定する
    { command: `./lab.sh shell ${id}`, what: 'この課題のクラスタにつながるシェルを開く' },
    { command: `./lab.sh check ${id}`, what: '採点する' },
  ];
}
