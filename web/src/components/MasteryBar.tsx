import { MASTERIES, type Mastery } from '../../../shared/mastery';
import { MASTERY_UI } from '../lib/mastery-ui';

/** 習熟度の呼び方。実技ラボでは、記録の無い課題を「未回答」ではなく「未着手」と呼ぶ（lib/lab.ts） */
type LabelOf = (mastery: Mastery) => string;
const defaultLabel: LabelOf = (mastery) => MASTERY_UI[mastery].label;

export function MasteryBar({
  counts,
  total,
  labelOf = defaultLabel,
}: {
  counts: Record<Mastery, number>;
  total: number;
  labelOf?: LabelOf;
}) {
  return (
    <div className="space-y-2">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-2">
        {MASTERIES.filter((m) => m !== 'unanswered').map((m) =>
          counts[m] > 0 ? (
            <div
              key={m}
              className={MASTERY_UI[m].bar}
              style={{ width: `${(counts[m] / Math.max(total, 1)) * 100}%` }}
              title={`${labelOf(m)}: ${counts[m]}`}
            />
          ) : null,
        )}
      </div>
      <MasteryLegend counts={counts} labelOf={labelOf} />
    </div>
  );
}

export function MasteryLegend({
  counts,
  labelOf = defaultLabel,
}: {
  counts: Record<Mastery, number>;
  labelOf?: LabelOf;
}) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
      {MASTERIES.map((m) => (
        <span key={m} className="flex items-center gap-1.5" title={MASTERY_UI[m].description}>
          <span className={`size-2.5 rounded-full ${MASTERY_UI[m].dot}`} />
          {labelOf(m)}
          <span className="font-semibold tabular-nums text-ink">{counts[m]}</span>
        </span>
      ))}
    </div>
  );
}

/** 1 問の習熟度。凡例と同じ「小さな丸 + 文字」で示す（色付きの札にしない） */
export function MasteryChip({ mastery }: { mastery: Mastery }) {
  const ui = MASTERY_UI[mastery];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-2" title={ui.description}>
      <span className={`size-2.5 rounded-full ${ui.dot}`} />
      {ui.label}
    </span>
  );
}
