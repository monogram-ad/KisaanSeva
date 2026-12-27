import type {
  CropCheckRecord,
  DailySnapRecord,
  FieldHealthTrend,
  SeverityLevel,
} from './types.ts';

export interface FieldSnapPoint {
  id: string;
  dateISO: string;
  crop: string;
  fieldName: string;
  thumbnailDataUrl: string;
  healthy: boolean;
  isClearLeaf: boolean;
  likelyDisease: string;
  confidence: 'low' | 'medium' | 'high';
  severity: SeverityLevel;
  score: number | null;
  sourceType: 'daily_snap' | 'photo';
  actionPromptLabel?: string;
}

export interface FieldHealthTimelineGroup {
  fieldKey: string;
  fieldName: string;
  crop: string;
  trend: FieldHealthTrend;
  reason: string;
  latestDateISO: string;
  snaps: FieldSnapPoint[];
}

/**
 * Converts a single snap analysis into a deterministic health score (0-100),
 * or null when the snap is unclear / low confidence / unknown severity.
 */
export function scoreSnapHealth(analysis: {
  isClearLeaf: boolean;
  healthy: boolean;
  confidence: 'low' | 'medium' | 'high';
  severity: SeverityLevel;
}): number | null {
  if (!analysis.isClearLeaf || analysis.confidence === 'low') {
    return null;
  }
  if (analysis.healthy) return 100;
  if (analysis.severity === 'mild') return 70;
  if (analysis.severity === 'moderate') return 40;
  if (analysis.severity === 'severe') return 15;
  return null;
}

/**
 * Determines improving / same / worse / unsure from chronologically sorted snaps (oldest -> newest).
 */
export function computeFieldTrend(
  snapsOldestFirst: FieldSnapPoint[]
): { trend: FieldHealthTrend; reason: string } {
  if (snapsOldestFirst.length < 2) {
    return {
      trend: 'unsure',
      reason: 'Need at least 2 clear snaps for this field to compare health over time.',
    };
  }

  const latest = snapsOldestFirst[snapsOldestFirst.length - 1];
  const previous = snapsOldestFirst[snapsOldestFirst.length - 2];

  if (latest.score === null || previous.score === null) {
    return {
      trend: 'unsure',
      reason: 'Latest snap or previous snap is unclear/low confidence. Take a closer daylight snap.',
    };
  }

  const delta = latest.score - previous.score;
  if (delta >= 15) {
    return {
      trend: 'improving',
      reason: `Health improved from ${labelForSnap(previous)} to ${labelForSnap(latest)}.`,
    };
  }
  if (delta <= -15) {
    return {
      trend: 'worse',
      reason: `Health declined from ${labelForSnap(previous)} to ${labelForSnap(latest)}. Consider asking an officer.`,
    };
  }
  return {
    trend: 'same',
    reason: `Condition looks about the same as the previous snap (${labelForSnap(latest)}).`,
  };
}

function labelForSnap(s: FieldSnapPoint): string {
  if (s.score === null) return 'unclear';
  if (s.healthy) return 'healthy';
  return `${s.severity} ${s.likelyDisease || 'issue'}`.trim();
}

/**
 * Groups Daily Snap records (plus optional snap-sourced cropChecks without duplicates)
 * into per-field health timelines ordered newest field activity first,
 * with thumbnails inside each field ordered oldest -> newest.
 */
export function buildFieldHealthTimelines(
  dailySnaps: DailySnapRecord[],
  cropChecks: CropCheckRecord[] = []
): FieldHealthTimelineGroup[] {
  const seenIds = new Set<string>();
  const allPoints: FieldSnapPoint[] = [];

  for (const snap of dailySnaps) {
    if (!snap || seenIds.has(snap.id)) continue;
    seenIds.add(snap.id);
    const fieldName = (snap.fieldName || 'Main field').trim() || 'Main field';
    allPoints.push({
      id: snap.id,
      dateISO: snap.serverTimeISO || snap.createdAt,
      crop: snap.crop || 'other',
      fieldName,
      thumbnailDataUrl: snap.thumbnailDataUrl || '',
      healthy: Boolean(snap.analysis?.healthy),
      isClearLeaf: Boolean(snap.analysis?.isClearLeaf),
      likelyDisease: snap.analysis?.likelyDisease || '',
      confidence: snap.analysis?.confidence || 'low',
      severity: snap.analysis?.severity || 'unknown',
      score: scoreSnapHealth(
        snap.analysis || { isClearLeaf: false, healthy: false, confidence: 'low', severity: 'unknown' }
      ),
      sourceType: 'daily_snap',
      actionPromptLabel: snap.actionPromptLabel,
    });
  }

  for (const chk of cropChecks) {
    if (!chk || seenIds.has(chk.id)) continue;
    if (chk.sourceType !== 'daily_snap') continue;
    seenIds.add(chk.id);
    const fieldName = (chk.fieldName || 'Main field').trim() || 'Main field';
    allPoints.push({
      id: chk.id,
      dateISO: chk.createdAt,
      crop: chk.crop || 'other',
      fieldName,
      thumbnailDataUrl: chk.photoDataUrl || '',
      healthy: Boolean(chk.analysis?.healthy),
      isClearLeaf: Boolean(chk.analysis?.isClearLeaf),
      likelyDisease: chk.analysis?.likelyDisease || '',
      confidence: chk.analysis?.confidence || 'low',
      severity: chk.analysis?.severity || 'unknown',
      score: scoreSnapHealth(
        chk.analysis || { isClearLeaf: false, healthy: false, confidence: 'low', severity: 'unknown' }
      ),
      sourceType: 'photo',
    });
  }

  const buckets = new Map<string, FieldSnapPoint[]>();
  for (const pt of allPoints) {
    const key = pt.fieldName.toLowerCase();
    const list = buckets.get(key) || [];
    list.push(pt);
    buckets.set(key, list);
  }

  const groups: FieldHealthTimelineGroup[] = [];
  for (const [fieldKey, snaps] of buckets.entries()) {
    snaps.sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO));
    const latest = snaps[snaps.length - 1];
    const { trend, reason } = computeFieldTrend(snaps);
    groups.push({
      fieldKey,
      fieldName: latest.fieldName,
      crop: latest.crop,
      trend,
      reason,
      latestDateISO: latest.dateISO,
      snaps,
    });
  }

  groups.sort((a, b) => Date.parse(b.latestDateISO) - Date.parse(a.latestDateISO));
  return groups;
}

export function getTrendMeta(trend: FieldHealthTrend): {
  label: string;
  slipClass: string;
  badgeClass: string;
} {
  switch (trend) {
    case 'improving':
      return {
        label: 'Improving',
        slipClass: 'kb-slip-info bg-[var(--kb-ok-bg)]',
        badgeClass: 'text-[var(--kb-ok)] border-[var(--kb-ok)] bg-[var(--kb-ok-bg)]',
      };
    case 'worse':
      return {
        label: 'Worse',
        slipClass: 'kb-slip-alert',
        badgeClass: 'text-[var(--kb-alert)] border-[var(--kb-alert)] bg-[var(--kb-alert-bg)]',
      };
    case 'same':
      return {
        label: 'Same',
        slipClass: 'kb-slip-info',
        badgeClass: 'text-[var(--kb-primary)] border-[var(--kb-primary)] bg-[var(--kb-info-bg)]',
      };
    case 'unsure':
    default:
      return {
        label: 'Unsure',
        slipClass: 'kb-slip-action',
        badgeClass: 'text-[var(--kb-text)] border-[var(--kb-accent)] bg-[var(--kb-warn-bg)]',
      };
  }
}
