import { Archive, ArchiveRestore, ArrowLeft, ChevronRight, Play, RotateCcw, StepForward } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { QuestionListResponse } from '../../../shared/types';
import { MasteryBar } from '../components/MasteryBar';
import { ErrorMessage, Loading } from '../components/Status';
import { api } from '../lib/api';
import { archivedDate } from '../lib/archive';
import { shuffledOrder } from '../lib/choices';
import { labMasteryLabel } from '../lib/lab';
import { MASTERY_UI } from '../lib/mastery-ui';
import { useApiResource } from '../lib/useApiResource';
import { FILTERS, ORDERS, startSession, type StudyFilter, type StudyOrder } from '../lib/study-session';

export function ExamPage() {
  const { category = '', exam = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useApiResource<QuestionListResponse>(`${category}/${exam}`, () =>
    api.questions(category, exam),
  );
  const [filter, setFilter] = useState<StudyFilter>('all');
  const [order, setOrder] = useState<StudyOrder>('random');
  const [resetError, setResetError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);
  /** 番号順のときに、何番の問題から出すか（空なら最初から） */
  const [from, setFrom] = useState('');
  const fromNumber = order === 'sequential' ? Math.max(1, Math.trunc(Number(from)) || 1) : 1;

  const targets = useMemo(
    () =>
      data?.questions
        .filter((q) => FILTERS[filter].includes(q.mastery) && q.number >= fromNumber)
        .map((q) => q.id) ?? [],
    [data, filter, fromNumber],
  );

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const questionPath = (id: string) => `/exams/${category}/${exam}/q/${encodeURIComponent(id)}`;
  const labPath = (id: string) => `/exams/${category}/${exam}/labs/${encodeURIComponent(id)}`;
  const { drill, labs } = data;
  // 実技だけの資格（CKA など）では、選択式の演習と問題マップを出さない
  const hasQuestions = data.questions.length > 0;
  const counts = [
    hasQuestions && `全 ${data.questions.length} 問`,
    labs.length > 0 && `実技ラボ ${labs.length} 課題`,
  ].filter(Boolean);

  const start = async () => {
    const queue = order === 'random' ? shuffledOrder(targets.length).map((i) => targets[i]) : targets;
    if (queue.length === 0) return;
    if (drill && !window.confirm('途中の演習の続きは消えます。新しく始めますか？')) return;
    setStarting(true);
    let drillId: string | undefined;
    try {
      drillId = (await api.startDrill(category, exam, { filter, order, queue })).id;
    } catch {
      // 続きを残せなくても演習は解ける（「次の問題へ」はタブの並びでたどる）
    }
    startSession(category, exam, queue, drillId);
    navigate(questionPath(queue[0]));
  };

  const resume = () => {
    if (!drill) return;
    startSession(category, exam, drill.queue, drill.id);
    navigate(questionPath(drill.current));
  };

  const openQuestion = (id: string) => {
    // 一覧から選んだときは、その問題から順番に解き進める
    const ids = data.questions.map((q) => q.id);
    startSession(category, exam, ids.slice(ids.indexOf(id)));
    navigate(questionPath(id));
  };

  const reset = async () => {
    if (!window.confirm(`${data.exam.name} の回答履歴をすべて消去します。よろしいですか？`)) return;
    setResetError(null);
    try {
      await api.resetProgress(category, exam);
      reload();
    } catch (err) {
      // 一覧ごとエラー表示に替えず、ボタンの近くに出す
      setResetError((err as Error).message);
    }
  };

  const toggleArchive = async () => {
    const archive = !data.archivedAt;
    if (
      archive &&
      !window.confirm(`${data.exam.name} をアーカイブします。資格一覧の下にまとめて表示します。回答履歴は残ります。`)
    ) {
      return;
    }
    setArchiveError(null);
    setArchiving(true);
    try {
      await (archive ? api.archive(category, exam) : api.unarchive(category, exam));
      reload();
    } catch (err) {
      setArchiveError((err as Error).message);
    } finally {
      setArchiving(false);
    }
  };

  const option = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm ring-1 transition-colors ${
      active ? 'bg-accent text-on-fill ring-accent' : 'bg-surface text-ink-2 ring-grid hover:bg-plane'
    }`;

  return (
    <div className="space-y-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" />
        資格一覧
      </Link>

      <section className="space-y-4 rounded-2xl border border-grid bg-surface p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs tabular-nums text-muted">
              {[data.exam.code, ...counts].filter(Boolean).join('・')}
            </p>
            <h1 className="text-xl font-bold leading-snug">{data.exam.name}</h1>
          </div>
          {!data.archivedAt && (
            <button
              onClick={() => void toggleArchive()}
              disabled={archiving}
              className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-plane hover:text-ink disabled:opacity-40"
            >
              <Archive className="size-3.5" />
              アーカイブ
            </button>
          )}
        </div>
        {data.archivedAt && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-plane px-4 py-3">
            <p className="text-sm tabular-nums text-ink-2">{archivedDate(data.archivedAt)} にアーカイブしました</p>
            <button
              onClick={() => void toggleArchive()}
              disabled={archiving}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-ink-2 ring-1 ring-grid hover:bg-surface disabled:opacity-40"
            >
              <ArchiveRestore className="size-3.5" />
              アーカイブから戻す
            </button>
          </div>
        )}
        {archiveError && (
          <p role="alert" className="text-xs text-danger">
            {archiveError}
          </p>
        )}
        {hasQuestions && <MasteryBar counts={data.mastery} total={data.questions.length} />}
      </section>

      {hasQuestions && (
        <>
          <section className="space-y-4 rounded-2xl border border-grid bg-surface p-5 shadow-sm">
            <h2 className="font-semibold">演習を始める</h2>
            {drill && (
              <div className="flex flex-col gap-3 rounded-xl bg-plane p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm">
                  <p className="font-semibold">途中の演習があります</p>
                  <p className="text-muted">
                    {FILTERS[drill.filter].label}・{ORDERS[drill.order]}、
                    <span className="tabular-nums">
                      {drill.queue.length} 問中 {drill.queue.indexOf(drill.current) + 1} 問目から
                    </span>
                  </p>
                </div>
                <button
                  onClick={resume}
                  className="flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 font-semibold text-on-fill hover:bg-accent-hover"
                >
                  <StepForward className="size-4" />
                  続きから解く
                </button>
              </div>
            )}
            <div className="space-y-2">
              <p className="text-xs text-muted">出題する問題</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(FILTERS) as StudyFilter[]).map((f) => (
                  <button key={f} className={option(filter === f)} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                    {FILTERS[f].label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs text-muted">出題順</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(ORDERS) as StudyOrder[]).map((o) => (
                  <button key={o} className={option(order === o)} aria-pressed={order === o} onClick={() => setOrder(o)}>
                    {ORDERS[o]}
                  </button>
                ))}
              </div>
              {order === 'sequential' && (
                <label className="flex items-center gap-2 text-sm text-ink-2">
                  問
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={data.questions.length}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    placeholder="1"
                    className="w-20 rounded-lg bg-surface px-2 py-1.5 text-right text-base tabular-nums ring-1 ring-grid focus:outline-none focus:ring-accent sm:text-sm"
                  />
                  から出題する
                </label>
              )}
            </div>
            <button
              onClick={() => void start()}
              disabled={targets.length === 0 || starting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 font-semibold text-on-fill hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
            >
              <Play className="size-4" />
              {targets.length > 0 ? `${targets.length} 問を解く` : '該当する問題がありません'}
            </button>
          </section>

          <section className="space-y-3 rounded-2xl border border-grid bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">問題マップ</h2>
              <button onClick={() => void reset()} className="flex items-center gap-1 text-xs text-muted hover:text-danger">
                <RotateCcw className="size-3.5" />
                履歴をリセット
              </button>
            </div>
            {resetError && (
              <p role="alert" className="text-xs text-danger">
                {resetError}
              </p>
            )}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {data.questions.map((q) => (
                <button
                  key={q.id}
                  onClick={() => openQuestion(q.id)}
                  title={`問${q.number}：${MASTERY_UI[q.mastery].label}（回答 ${q.attempts} 回）`}
                  className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs ring-1 ring-grid hover:bg-plane"
                >
                  <span className={`size-2.5 shrink-0 rounded-full ${MASTERY_UI[q.mastery].dot}`} />
                  <span className="truncate tabular-nums">問{q.number}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {labs.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-grid bg-surface p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">実技ラボ</h2>
            {!hasQuestions && (
              <button onClick={() => void reset()} className="flex items-center gap-1 text-xs text-muted hover:text-danger">
                <RotateCcw className="size-3.5" />
                履歴をリセット
              </button>
            )}
          </div>
          {!hasQuestions && resetError && (
            <p role="alert" className="text-xs text-danger">
              {resetError}
            </p>
          )}
          <ul className="divide-y divide-grid">
            {labs.map((lab) => (
              <li key={lab.id}>
                <Link to={labPath(lab.id)} className="group flex items-center gap-3 py-3">
                  <span className={`size-2.5 shrink-0 rounded-full ${MASTERY_UI[lab.mastery].dot}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug group-hover:text-accent">{lab.title}</span>
                    <span className="block text-xs text-muted">
                      {[lab.domain, lab.minutes && `目安 ${lab.minutes} 分`].filter(Boolean).join('・')}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-ink-2">{labMasteryLabel(lab.mastery)}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted transition-colors group-hover:text-accent" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
