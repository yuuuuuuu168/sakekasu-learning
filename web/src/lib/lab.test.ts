import { describe, expect, it } from 'vitest';
import { labCommands, labMasteryLabel, taskBody } from './lab';

describe('実技ラボの表示', () => {
  it('先頭の題名の見出しだけを外す', () => {
    expect(taskBody('# 題名\n\n本文\n\n# コード中ではない見出し\n')).toBe('本文\n\n# コード中ではない見出し\n');
  });

  it('題名の見出しが無ければそのまま返す', () => {
    expect(taskBody('本文だけ')).toBe('本文だけ');
    expect(taskBody('## 小見出し\n本文')).toBe('## 小見出し\n本文');
  });

  it('記録の無い課題は未着手と呼ぶ', () => {
    expect(labMasteryLabel('unanswered')).toBe('未着手');
    expect(labMasteryLabel('mastered')).toBe('バッチリ');
  });

  it('どのコマンドにも課題 ID を入れる', () => {
    // shell も課題 ID が要る（クラスタが Kubernetes の版ごとに分かれるため）
    expect(labCommands('CKA-L001').map((c) => c.command)).toEqual([
      './lab.sh start CKA-L001',
      './lab.sh shell CKA-L001',
      './lab.sh check CKA-L001',
    ]);
  });
});
