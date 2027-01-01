import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { LabDetailResponse, QuestionProgress } from '../../../shared/types';
import { Markdown } from '../components/Markdown';
import { ErrorMessage, Loading } from '../components/Status';
import { api } from '../lib/api';
import { labCommands, labMasteryLabel, taskBody } from '../lib/lab';
import { MASTERY_UI } from '../lib/mastery-ui';
import { useApiResource } from '../lib/useApiResource';

export function LabPage() {
  const { category = '', exam = '', id = '' } = useParams();
  // 前後の課題へ同じ画面のまま移るので、前の課題の応答が後から届いても捨てる
  const key = `${category}/${exam}/labs/${id}`;
  const { data: lab, error, reload } = useApiResource(key, () => api.lab(category, exam, id));

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (!lab) return <Loading />;
  // 課題ごとに作り直し、開いたヒントや記録の表示を次の課題へ持ち越さない
  return <LabView key={key} category={category} exam={exam} lab={lab} />;
}

/**
 * 実技ラボ 1 課題分の画面。課題は手元の kind で解き、採点もコマンドで行う。
 * この画面は課題文を読み、合否を記録するところまでを受け持つ
 */
function LabView({ category, exam, lab }: { category: string; exam: string; lab: LabDetailResponse }) {
  const [progress, setProgress] = useState<QuestionProgress>(lab.progress);
  const [saving, setSaving] = useState(false);
  /** この画面で最後に記録した合否 */
  const [recorded, setRecorded] = useState<boolean | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const examPath = `/exams/${category}/${exam}`;
  const labPath = (labId: string) => `${examPath}/labs/${encodeURIComponent(labId)}`;
  const meta = [lab.domain, lab.minutes && `目安 ${lab.minutes} 分`].filter(Boolean).join('・');

  const record = async (passed: boolean) => {
    setSaving(true);
    setSaveError(null);
    try {
      setProgress((await api.labResult(category, exam, lab.id, passed)).progress);
      setRecorded(passed);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const card = 'rounded-2xl border border-grid bg-surface p-5 shadow-sm';
  const secondary =
    'flex items-center justify-center gap-2 rounded-xl bg-surface px-4 py-3 font-semibold text-ink-2 ring-1 ring-grid hover:bg-plane disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="space-y-5">
      <Link to={examPath} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" />
        課題一覧
      </Link>

      <article className={`space-y-4 ${card}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="tabular-nums text-muted">
            <span className="font-semibold text-ink-2">実技ラボ {lab.number}</span> / {lab.total}
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-2" title={MASTERY_UI[progress.mastery].description}>
            <span className={`size-2.5 rounded-full ${MASTERY_UI[progress.mastery].dot}`} />
            {labMasteryLabel(progress.mastery)}
          </span>
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-bold leading-snug">{lab.title}</h1>
          {meta && <p className="text-xs text-muted">{meta}</p>}
        </div>
        <Markdown copyCode>{taskBody(lab.task)}</Markdown>
      </article>

      <section className={`space-y-3 ${card}`}>
        <h2 className="font-semibold">手元での進め方</h2>
        <p className="text-sm text-ink-2">問題データのリポジトリ（sakekasu-learning-content）で実行します。</p>
        <ol className="space-y-2">
          {labCommands(lab.id).map(({ command, what }) => (
            <li key={command} className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3">
              <code className="rounded bg-surface-2 px-2 py-1 font-mono text-sm text-ink">{command}</code>
              <span className="text-sm text-muted">{what}</span>
            </li>
          ))}
        </ol>
      </section>

      {lab.hints && <Disclosure title="ヒント">{lab.hints}</Disclosure>}
      <Disclosure title="模範解答と解説">{lab.solution}</Disclosure>

      <section className={`space-y-3 ${card}`}>
        <h2 className="font-semibold">結果の記録</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            onClick={() => void record(true)}
            disabled={saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 font-semibold text-on-fill hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            合格を記録
          </button>
          <button onClick={() => void record(false)} disabled={saving} className={`flex-1 ${secondary}`}>
            不合格を記録
          </button>
        </div>
        {recorded !== null && !saveError && (
          <p role="status" className="text-sm text-ink-2">
            {recorded ? '合格' : '不合格'}を記録しました（これまでの記録 <span className="tabular-nums">{progress.attempts}</span> 回）
          </p>
        )}
        {saveError && (
          <p role="alert" className="text-sm text-danger">
            {saveError}
          </p>
        )}
      </section>

      <nav className="flex flex-col gap-2 sm:flex-row" aria-label="前後の課題">
        {lab.prev && (
          <Link to={labPath(lab.prev)} className={`flex-1 ${secondary}`}>
            <ArrowLeft className="size-4" />
            前の課題
          </Link>
        )}
        {lab.next && (
          <Link to={labPath(lab.next)} className={`flex-1 ${secondary}`}>
            次の課題
            <ArrowRight className="size-4" />
          </Link>
        )}
      </nav>
    </div>
  );
}

/** 押すと開く Markdown の欄。解説と同じ見た目にそろえる。コマンドを手元へ写せるよう、コードブロックにコピーのボタンを付ける */
function Disclosure({ title, children }: { title: string; children: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-grid bg-surface shadow-sm">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 p-4 text-left">
        <span className="font-semibold">{title}</span>
        <ChevronDown className={`ml-auto size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-grid p-4">
          <Markdown className="prose-sm" copyCode>
            {children}
          </Markdown>
        </div>
      )}
    </div>
  );
}
