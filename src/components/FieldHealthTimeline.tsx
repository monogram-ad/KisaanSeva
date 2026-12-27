import { TrendingUp, TrendingDown, Minus, HelpCircle, Send, Camera } from 'lucide-react';
import { buildFieldHealthTimelines, getTrendMeta } from '../shared/fieldHealth.ts';
import type { CropCheckRecord, DailySnapRecord } from '../shared/types.ts';

interface FieldHealthTimelineProps {
  dailySnaps: DailySnapRecord[];
  cropChecks: CropCheckRecord[];
  onAskOfficerForField?: (fieldName: string, crop: string, photoDataUrl?: string) => void;
  onStartDailySnap?: () => void;
}

export function FieldHealthTimeline({
  dailySnaps,
  cropChecks,
  onAskOfficerForField,
  onStartDailySnap,
}: FieldHealthTimelineProps) {
  const groups = buildFieldHealthTimelines(dailySnaps, cropChecks);

  return (
    <section className="kb-card p-5 space-y-4 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div>
          <h3 className="text-xl text-[var(--kb-primary)] leading-tight">
            Per-field health timeline
          </h3>
          <p className="text-sm text-[var(--kb-text-muted)] mt-0.5">
            Built from your Daily Snaps over time (oldest to newest thumbnails).
          </p>
        </div>
        {onStartDailySnap && (
          <button
            type="button"
            onClick={onStartDailySnap}
            className="min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center gap-1.5 hover:border-[var(--kb-primary)]"
          >
            <Camera className="w-4 h-4 text-[var(--kb-primary)]" />
            <span>New snap</span>
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <p className="text-base text-[var(--kb-text-muted)]">
          No snaps recorded yet. Take a Live Daily Snap to start tracking each field as improving, same, worse, or unsure.
        </p>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const meta = getTrendMeta(group.trend);
            const TrendIcon =
              group.trend === 'improving'
                ? TrendingUp
                : group.trend === 'worse'
                  ? TrendingDown
                  : group.trend === 'same'
                    ? Minus
                    : HelpCircle;
            const latestThumb = group.snaps[group.snaps.length - 1]?.thumbnailDataUrl;

            return (
              <article key={group.fieldKey} className={`${meta.slipClass} p-4 space-y-3`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-lg font-bold text-[var(--kb-text)] flex flex-wrap items-center gap-2">
                      <span>{group.fieldName}</span>
                      <span className="text-sm font-semibold text-[var(--kb-text-muted)] capitalize">
                        · {group.crop}
                      </span>
                    </h4>
                    <p className="text-sm text-[var(--kb-text-muted)] mt-0.5 tabular-nums">
                      {group.snaps.length} {group.snaps.length === 1 ? 'snap' : 'snaps'} · Latest {group.latestDateISO.slice(0, 10)}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border text-sm font-bold shrink-0 ${meta.badgeClass}`}
                  >
                    <TrendIcon className="w-4 h-4 shrink-0" />
                    <span>{meta.label}</span>
                  </span>
                </div>

                <p className="text-sm text-[var(--kb-text)] leading-relaxed">{group.reason}</p>

                {/* Horizontal oldest -> newest thumbnail strip */}
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {group.snaps.map((pt, idx) => (
                    <figure
                      key={pt.id}
                      className={`shrink-0 w-36 bg-[var(--kb-surface)] border rounded-[6px] overflow-hidden ${
                        idx === group.snaps.length - 1
                          ? 'border-[var(--kb-primary)]'
                          : 'border-[var(--kb-border)]'
                      }`}
                    >
                      {pt.thumbnailDataUrl ? (
                        <img
                          src={pt.thumbnailDataUrl}
                          alt={`${group.fieldName} snap on ${pt.dateISO.slice(0, 10)}`}
                          className="w-full h-24 object-cover bg-[var(--kb-bg)]"
                        />
                      ) : (
                        <div className="w-full h-24 bg-[var(--kb-bg)] flex items-center justify-center text-xs text-[var(--kb-text-muted)]">
                          No image
                        </div>
                      )}
                      <figcaption className="p-2 space-y-0.5 text-xs">
                        <p className="font-bold text-[var(--kb-text)] tabular-nums">
                          {pt.dateISO.slice(5, 10)}
                        </p>
                        <p className="text-[var(--kb-text-muted)] truncate">
                          {pt.score === null
                            ? 'Unclear'
                            : pt.healthy
                              ? 'Healthy'
                              : `${pt.severity} issue`}
                        </p>
                      </figcaption>
                    </figure>
                  ))}
                </div>

                {onAskOfficerForField && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onAskOfficerForField(group.fieldName, group.crop, latestThumb)}
                      className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-primary)] bg-[var(--kb-surface)] text-[var(--kb-primary)] text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[var(--kb-info-bg)] transition-colors"
                    >
                      <Send className="w-4 h-4" />
                      <span>Ask an officer about {group.fieldName}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
