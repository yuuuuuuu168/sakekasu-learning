/** URL の直後に来ても、URL の一部ではないと見なす全角の記号 */
const FULLWIDTH_BREAK = /[（「『【〔［｛〈《、。，．：；！？　]/;

/**
 * URL をそのまま書いたリンクの文字列を、URL と、そのあとに続く地の文に分ける。分ける必要が無ければ null。
 *
 * Markdown は、URL の直後に空白なしで全角の文字が続くと（「https://example.com/docs/（補足）」）、
 * 補足までを URL に含めてリンクにする。そのまま開くと、存在しないページになる。
 * 全角の括弧や句読点より前までを URL とし、残りは地の文として出す
 */
export function splitBareUrl(text: string): { url: string; rest: string } | null {
  if (!/^https?:\/\//.test(text)) return null;
  const at = text.search(FULLWIDTH_BREAK);
  return at > 0 ? { url: text.slice(0, at), rest: text.slice(at) } : null;
}
