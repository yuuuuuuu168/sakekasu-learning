import { describe, expect, it } from 'vitest';
import { splitBareUrl } from './links';

describe('URL をそのまま書いたリンク', () => {
  it('全角の括弧より前を URL、残りを地の文に分ける', () => {
    expect(splitBareUrl('https://example.com/docs/traces/（解説に載っている参考リンク）')).toEqual({
      url: 'https://example.com/docs/traces/',
      rest: '（解説に載っている参考リンク）',
    });
  });

  it('句読点で終わる文の中の URL も分ける', () => {
    expect(splitBareUrl('https://example.com/a.html。詳しくはこちら')).toEqual({
      url: 'https://example.com/a.html',
      rest: '。詳しくはこちら',
    });
  });

  it('URL だけなら分けない', () => {
    expect(splitBareUrl('https://example.com/docs/#rolling-update')).toBeNull();
  });

  it('日本語を含む URL は、記号が来るまで URL として残す', () => {
    expect(splitBareUrl('https://example.com/wiki/東京')).toBeNull();
    expect(splitBareUrl('https://example.com/wiki/東京（補足）')).toEqual({
      url: 'https://example.com/wiki/東京',
      rest: '（補足）',
    });
  });

  it('URL で始まらない文字列は対象にしない', () => {
    expect(splitBareUrl('公式ドキュメント（英語）')).toBeNull();
  });
});
