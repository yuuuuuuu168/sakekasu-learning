import { Check, Copy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { codeText } from '../lib/code';
import { splitBareUrl } from '../lib/links';

type CopyState = 'idle' | 'copied' | 'failed';
const COPY_LABEL: Record<CopyState, string> = {
  idle: 'コピー',
  copied: 'コピーしました',
  failed: 'コピーできませんでした',
};

/**
 * コピーのボタンが付いたコードブロック。写すのは pre の中身だけで、ボタンの文字は含めない。
 * ボタンはコードに重ねず、ブロックの上端に空けた帯へ置く（index.css の .code-block）
 */
function CodeBlock({ children, ...props }: ComponentPropsWithoutRef<'pre'>) {
  const pre = useRef<HTMLPreElement>(null);
  const [state, setState] = useState<CopyState>('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codeText(pre.current?.textContent ?? ''));
      setState('copied');
    } catch {
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2000);
  };

  return (
    <div className="code-block">
      <pre ref={pre} {...props}>
        {children}
      </pre>
      <button type="button" onClick={copy} className="code-copy">
        {state === 'copied' ? <Check className="size-4" /> : <Copy className="size-4" />}
        <span aria-live="polite">{COPY_LABEL[state]}</span>
      </button>
    </div>
  );
}

/**
 * 横に送れる表。入れ物の幅に収まらない表は、表だけを横スクロールにする（index.css の .table-scroll）。
 * 続きがある側の端を薄く消して、切れているのではなく続きがあると分かるようにする
 */
function TableScroll(props: ComponentPropsWithoutRef<'table'>) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    update();
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // 応答を流している間は表が伸びるので、入れ物と表の両方の大きさを見張る
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [update]);

  const scrollable = more.left || more.right;
  return (
    <div
      ref={box}
      onScroll={update}
      className="table-scroll"
      data-more-left={more.left || undefined}
      data-more-right={more.right || undefined}
      // 横に送れるときだけ、キーボードでも送れるようにする
      tabIndex={scrollable ? 0 : undefined}
      role={scrollable ? 'region' : undefined}
      aria-label={scrollable ? '表（横にスクロールできます）' : undefined}
    >
      <table {...props} />
    </div>
  );
}

export function Markdown({
  children,
  className = '',
  copyCode = false,
}: {
  children: string;
  className?: string;
  /** コードブロックにコピーのボタンを付ける（手元で打つコマンドを載せる実技ラボ用） */
  copyCode?: boolean;
}) {
  return (
    <div
      // code とコードブロックの地と文字色は index.css の .prose-slate でまとめて決める
      className={`prose prose-slate max-w-none ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node: _node, children, href, ...props }) => {
            // URL の直後に全角の補足が続くと、補足までがリンク先に入って開けなくなる。URL の部分だけをリンクにする
            // 文字だけのリンクは、子が文字列 1 つか、文字列 1 つの配列で渡る
            const only = Array.isArray(children) && children.length === 1 ? children[0] : children;
            const bare = typeof only === 'string' ? splitBareUrl(only) : null;
            if (!bare) {
              return (
                <a {...props} href={href} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              );
            }
            return (
              <>
                <a {...props} href={bare.url} target="_blank" rel="noopener noreferrer">
                  {bare.url}
                </a>
                {bare.rest}
              </>
            );
          },
          // 列の多い表は、狭い画面で右の列が切れるか、列が 1 文字幅まで縮む。表だけを横に送れる入れ物に入れる
          table: ({ node: _node, ...props }) => <TableScroll {...props} />,
          ...(copyCode ? { pre: ({ node: _node, ...props }) => <CodeBlock {...props} /> } : {}),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
