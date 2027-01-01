/**
 * コードブロックからクリップボードへ写す文字列。Markdown のコードブロックは末尾に改行が 1 つ付くので外す。
 * 付いたまま端末へ貼ると、最後の行が確認なしに実行される
 */
export function codeText(raw: string): string {
  return raw.replace(/\r?\n$/, '');
}
