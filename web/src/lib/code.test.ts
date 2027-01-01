import { describe, expect, it } from 'vitest';
import { codeText } from './code';

describe('コードブロックのコピー', () => {
  it('末尾の改行を 1 つだけ外す', () => {
    expect(codeText('kubectl get pods\n')).toBe('kubectl get pods');
    expect(codeText('kubectl get pods\r\n')).toBe('kubectl get pods');
  });

  it('途中の改行と、行末の継続（バックスラッシュ）はそのまま残す', () => {
    const block = 'kubectl label namespace demo \\\n  tier=web\nkubectl get ns demo\n';
    expect(codeText(block)).toBe('kubectl label namespace demo \\\n  tier=web\nkubectl get ns demo');
  });

  it('改行で終わっていなければそのまま返す', () => {
    expect(codeText('echo ok')).toBe('echo ok');
    expect(codeText('')).toBe('');
  });
});
