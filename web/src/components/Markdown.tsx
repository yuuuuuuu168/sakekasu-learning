import { Check, Copy } from 'lucide-react';
import { useRef, useState, type ComponentPropsWithoutRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { codeText } from '../lib/code';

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
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
          ...(copyCode ? { pre: ({ node: _node, ...props }) => <CodeBlock {...props} /> } : {}),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
