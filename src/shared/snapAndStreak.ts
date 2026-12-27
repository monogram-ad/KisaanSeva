import type { LanguageCode } from './languages.ts';

export type StreakIntervalDays = 1 | 2 | 3;

export const STREAK_STAR_MILESTONES = [3, 7, 15, 30] as const;
export const ENHANCED_THEME_UNLOCK_STREAK = 15;
export const DAILY_SNAP_MIN_SECONDS = 5;
export const DAILY_SNAP_MAX_SECONDS = 10;

export interface SnapActionPrompt {
  id: string;
  label: string;
  hint: string;
}

export const SNAP_ACTION_PROMPTS: readonly SnapActionPrompt[] = [
  {
    id: 'move_closer',
    label: 'Move closer to a single leaf',
    hint: 'Slowly bring the camera closer until one leaf fills most of the screen.',
  },
  {
    id: 'show_underside',
    label: 'Show the underside of a leaf',
    hint: 'Gently turn one leaf over to show the back side in daylight.',
  },
  {
    id: 'tilt_to_light',
    label: 'Tilt the leaf toward daylight',
    hint: 'Slowly tilt the leaf slightly so light shows spots or texture clearly.',
  },
  {
    id: 'pan_stem_to_leaf',
    label: 'Pan from stem to leaf tip',
    hint: 'Start at the plant stem and slowly move along one leaf toward its tip.',
  },
  {
    id: 'compare_two_leaves',
    label: 'Show a healthy and a damaged leaf',
    hint: 'Move gently from one nearby leaf to another so differences are visible.',
  },
] as const;

export function pickRandomSnapPrompt(excludeId?: string): SnapActionPrompt {
  const pool = excludeId
    ? SNAP_ACTION_PROMPTS.filter((p) => p.id !== excludeId)
    : [...SNAP_ACTION_PROMPTS];
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? SNAP_ACTION_PROMPTS[0];
}

export interface StreakStateInput {
  intervalDays: StreakIntervalDays;
  currentStreak: number;
  longestStreak: number;
  lastSnapBucket: number | null;
  lastSnapServerAt?: string | null;
  enhancedThemeUnlocked: boolean;
  serverNowMs: number;
}

export interface StreakUpdateResult {
  credited: boolean;
  alreadyCreditedForInterval: boolean;
  currentBucket: number;
  nextStreak: number;
  nextLongestStreak: number;
  starsEarned: number[];
  newlyUnlockedStar: number | null;
  enhancedThemeUnlocked: boolean;
  newlyUnlockedTheme: boolean;
  streakReset: boolean;
  nextCreditAtISO: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // Authoritative IST day boundary for Indian farmers

export function normalizeStreakInterval(value: unknown): StreakIntervalDays {
  if (value === 1 || value === 2 || value === 3) return value;
  const n = Number(value);
  if (n === 1 || n === 2 || n === 3) return n;
  return 1;
}

/**
 * Computes the server-authoritative interval bucket index in IST.
 * One credit is allowed per bucket of `intervalDays`.
 */
export function getIntervalBucket(serverNowMs: number, intervalDays: StreakIntervalDays): number {
  const istDayIndex = Math.floor((serverNowMs + IST_OFFSET_MS) / MS_PER_DAY);
  return Math.floor(istDayIndex / intervalDays);
}

/**
 * Returns the UTC ms timestamp when the current interval bucket ends in IST.
 */
export function getBucketEndMs(bucket: number, intervalDays: StreakIntervalDays): number {
  const nextStartIstDay = (bucket + 1) * intervalDays;
  return nextStartIstDay * MS_PER_DAY - IST_OFFSET_MS;
}

export function getEarnedStars(streakCount: number): number[] {
  return STREAK_STAR_MILESTONES.filter((m) => streakCount >= m);
}

export function getNextMilestone(streakCount: number): number | null {
  return STREAK_STAR_MILESTONES.find((m) => streakCount < m) ?? null;
}

/**
 * Pure server/client-aligned streak transition logic.
 * - Uses server time only.
 * - Awards at most ONE credit per configured interval (1, 2, or 3 days).
 * - Preserves `enhancedThemeUnlocked` forever once earned at 15 check-ins.
 */
export function evaluateStreakUpdate(input: StreakStateInput): StreakUpdateResult {
  const intervalDays = normalizeStreakInterval(input.intervalDays);
  const currentBucket = getIntervalBucket(input.serverNowMs, intervalDays);
  const nextCreditAtISO = new Date(getBucketEndMs(currentBucket, intervalDays)).toISOString();

  // Already credited inside this interval bucket
  if (input.lastSnapBucket !== null && input.lastSnapBucket === currentBucket) {
    const streak = Math.max(0, input.currentStreak);
    const longest = Math.max(streak, input.longestStreak);
    const themeUnlocked = input.enhancedThemeUnlocked || streak >= ENHANCED_THEME_UNLOCK_STREAK;
    return {
      credited: false,
      alreadyCreditedForInterval: true,
      currentBucket,
      nextStreak: streak,
      nextLongestStreak: longest,
      starsEarned: getEarnedStars(streak),
      newlyUnlockedStar: null,
      enhancedThemeUnlocked: themeUnlocked,
      newlyUnlockedTheme: false,
      streakReset: false,
      nextCreditAtISO,
    };
  }

  let nextStreak = 1;
  let streakReset = false;

  if (input.lastSnapBucket !== null && input.currentStreak > 0) {
    const gapBuckets = currentBucket - input.lastSnapBucket;
    if (gapBuckets === 1) {
      nextStreak = input.currentStreak + 1;
    } else if (gapBuckets <= 0) {
      // Defensive guard against clock skew / bucket shrink after changing interval from 3->1
      // If within the last intervalDays of actual server timestamp, keep streak without double-crediting
      const lastMs = input.lastSnapServerAt ? Date.parse(input.lastSnapServerAt) : NaN;
      if (Number.isFinite(lastMs) && input.serverNowMs - lastMs < intervalDays * MS_PER_DAY) {
        const streak = Math.max(0, input.currentStreak);
        const longest = Math.max(streak, input.longestStreak);
        return {
          credited: false,
          alreadyCreditedForInterval: true,
          currentBucket,
          nextStreak: streak,
          nextLongestStreak: longest,
          starsEarned: getEarnedStars(streak),
          newlyUnlockedStar: null,
          enhancedThemeUnlocked: input.enhancedThemeUnlocked || streak >= ENHANCED_THEME_UNLOCK_STREAK,
          newlyUnlockedTheme: false,
          streakReset: false,
          nextCreditAtISO,
        };
      }
      nextStreak = input.currentStreak + 1;
    } else {
      // Missed at least one full interval -> reset to 1, keep longest & unlocked theme
      nextStreak = 1;
      streakReset = true;
    }
  }

  const prevStars = getEarnedStars(input.currentStreak);
  const nextStars = getEarnedStars(nextStreak);
  const newlyUnlockedStar = nextStars.find((m) => !prevStars.includes(m)) ?? null;
  const themeWasUnlocked = Boolean(input.enhancedThemeUnlocked);
  const enhancedThemeUnlocked = themeWasUnlocked || nextStreak >= ENHANCED_THEME_UNLOCK_STREAK;

  return {
    credited: true,
    alreadyCreditedForInterval: false,
    currentBucket,
    nextStreak,
    nextLongestStreak: Math.max(nextStreak, input.longestStreak),
    starsEarned: nextStars,
    newlyUnlockedStar,
    enhancedThemeUnlocked,
    newlyUnlockedTheme: !themeWasUnlocked && enhancedThemeUnlocked,
    streakReset,
    nextCreditAtISO,
  };
}

export interface StreakReminderStatus {
  shouldRemind: boolean;
  bucketKey: string;
  hoursRemaining: number;
  streakAtRisk: number;
  message: string;
}

/**
 * Checks whether to send a gentle pre-break reminder without affecting alerts/help.
 * Only reminds when the farmer has an active streak (>0), has NOT checked in for the
 * current interval yet, and the interval window ends within the reminder threshold.
 */
export function checkStreakReminder(params: {
  streakCount: number;
  intervalDays: StreakIntervalDays;
  lastSnapBucket: number | null;
  lastRemindedBucketKey?: string | null;
  serverNowMs: number;
  language?: LanguageCode;
}): StreakReminderStatus {
  const intervalDays = normalizeStreakInterval(params.intervalDays);
  const currentBucket = getIntervalBucket(params.serverNowMs, intervalDays);
  const bucketKey = `${intervalDays}:${currentBucket}`;
  const endMs = getBucketEndMs(currentBucket, intervalDays);
  const hoursRemaining = Math.max(0, Math.ceil((endMs - params.serverNowMs) / (60 * 60 * 1000)));
  const thresholdHours = intervalDays === 1 ? 10 : 18;

  if (
    params.streakCount <= 0 ||
    params.lastSnapBucket === currentBucket ||
    params.lastRemindedBucketKey === bucketKey ||
    hoursRemaining <= 0 ||
    hoursRemaining > thresholdHours
  ) {
    return {
      shouldRemind: false,
      bucketKey,
      hoursRemaining,
      streakAtRisk: params.streakCount,
      message: '',
    };
  }

  const msg =
    params.language === 'hi'
      ? `आपकी ${params.streakCount} चेक-इन की स्ट्रीक अगले ${hoursRemaining} घंटे में टूट सकती है। समय मिले तो एक छोटा लाइव डेली स्नैप ले लें। (यह ज़रूरी अलर्ट या मदद को प्रभावित नहीं करता।)`
      : `Your ${params.streakCount}-check-in streak ends in about ${hoursRemaining} hours. Take a quick live Daily Snap when convenient. (Streaks never affect alerts or help.)`;

  return {
    shouldRemind: true,
    bucketKey,
    hoursRemaining,
    streakAtRisk: params.streakCount,
    message: msg,
  };
}

/**
 * Computes Hamming distance between two hex perceptual hashes (e.g. 64-bit aHash).
 */
export function hexHashHammingDistance(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  if (len === 0 || a.length !== b.length) return Number.POSITIVE_INFINITY;
  let dist = 0;
  for (let i = 0; i < len; i++) {
    const x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    if (Number.isNaN(x)) return Number.POSITIVE_INFINITY;
    let v = x;
    while (v > 0) {
      dist += v & 1;
      v >>= 1;
    }
  }
  return dist;
}

/**
 * Client-side frame diversity check using 64-bit average perceptual hashes.
 * Rejects repeated or near-identical frame sets (distance <= 3 across all pairs).
 */
export function arePerceptualHashesTooSimilar(hashes: string[], minUniquePairsDistance = 4): boolean {
  if (hashes.length < 2) return true;
  let maxDist = 0;
  let identicalPairs = 0;
  for (let i = 0; i < hashes.length; i++) {
    for (let j = i + 1; j < hashes.length; j++) {
      const d = hexHashHammingDistance(hashes[i], hashes[j]);
      if (d > maxDist) maxDist = d;
      if (d <= 1) identicalPairs += 1;
    }
  }
  const totalPairs = (hashes.length * (hashes.length - 1)) / 2;
  if (identicalPairs === totalPairs) return true;
  return maxDist < minUniquePairsDistance;
}
