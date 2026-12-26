import type { BighaType, DistressBreakdown, DistressTier, SeverityLevel } from './types.ts';

/**
 * Single source of truth for Distress Score weights, thresholds, and land unit conversions.
 */
export const DISTRESS_CONFIG = {
  weights: {
    L: 0.30, // Area lost / sown area
    R: 0.25, // Separate loss reports this season / 3 (reports within 48h count once)
    C: 0.25, // Share of registered farmers within 5 km reporting the same problem
    S: 0.20, // Severity factor
  },
  thresholds: {
    watchlistMin: 40,
    alertMin: 60,
    areaLossOverrideRatio: 0.75,
    maxReportsForFullFactor: 3,
    dedupWindowHours: 48,
    neighbourhoodRadiusKm: 5,
    minNearbyFarmersForC: 5,
    nearbyDiseaseAlertCount: 3,
  },
  severityValues: {
    mild: 0.3,
    moderate: 0.6,
    severe: 0.9,
    unknown: 0.0,
  } as Record<SeverityLevel, number>,
} as const;

export const BIGHA_TO_ACRE: Record<BighaType, { label: string; acres: number }> = {
  pucca_up_bihar: { label: 'Pucca Bigha (UP / Bihar, ~0.625 acre)', acres: 0.625 },
  kachcha_up: { label: 'Kachcha Bigha (Western UP, ~0.208 acre)', acres: 0.208 },
  rajasthan_pucca: { label: 'Pucca Bigha (Rajasthan, ~0.625 acre)', acres: 0.625 },
  punjab_haryana: { label: 'Bigha (Punjab / Haryana, ~0.25 acre)', acres: 0.25 },
  west_bengal_assam: { label: 'Bigha (West Bengal / Assam, ~0.33 acre)', acres: 0.33 },
  gujarat: { label: 'Bigha (Gujarat, ~0.40 acre)', acres: 0.40 },
  other_local: { label: 'Other local bigha (stored as entered)', acres: 0.40 },
};

export function clamp01(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

export function roundTo(n: number, decimals = 3): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/**
 * Haversine distance in kilometers between two coordinates.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, a)));
}

/**
 * Coarse coordinate rounding (~1.1 km grid) so neighbourhood records never expose exact farmer locations.
 */
export function coarsenCoordinate(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Count separate loss reports in a season where reports within 48 hours of the previous counted report count only once.
 */
export function countSeparateReports48h(timestampsIso: string[]): number {
  const parsed = timestampsIso
    .map((ts) => Date.parse(ts))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);

  if (parsed.length === 0) return 0;

  const windowMs = DISTRESS_CONFIG.thresholds.dedupWindowHours * 60 * 60 * 1000;
  let count = 1;
  let lastCounted = parsed[0];

  for (let i = 1; i < parsed.length; i++) {
    if (parsed[i] - lastCounted > windowMs) {
      count += 1;
      lastCounted = parsed[i];
    }
  }
  return count;
}

/**
 * Compute factor C from anonymised neighbourhood signals within 5 km.
 * Returns 0 if fewer than 5 unique registered farmers are nearby.
 */
export function computeNeighbourhoodFactor(params: {
  lat: number;
  lng: number;
  crop: string;
  problemKey: string;
  signals: Array<{
    coarseLat: number;
    coarseLng: number;
    crop: string;
    problemKey: string;
    farmerAnonHash: string;
  }>;
}): { C: number; nearbyFarmerCount: number; nearbyMatchingCount: number } {
  const { lat, lng, crop, problemKey, signals } = params;
  const nearbyFarmers = new Set<string>();
  const matchingFarmers = new Set<string>();
  const normCrop = crop.trim().toLowerCase();
  const normProb = problemKey.trim().toLowerCase();

  for (const s of signals) {
    const dist = haversineKm(lat, lng, s.coarseLat, s.coarseLng);
    if (dist <= DISTRESS_CONFIG.thresholds.neighbourhoodRadiusKm) {
      nearbyFarmers.add(s.farmerAnonHash);
      if (
        s.crop.trim().toLowerCase() === normCrop &&
        s.problemKey.trim().toLowerCase() === normProb
      ) {
        matchingFarmers.add(s.farmerAnonHash);
      }
    }
  }

  const nearbyFarmerCount = nearbyFarmers.size;
  const nearbyMatchingCount = matchingFarmers.size;

  if (nearbyFarmerCount < DISTRESS_CONFIG.thresholds.minNearbyFarmersForC) {
    return { C: 0, nearbyFarmerCount, nearbyMatchingCount };
  }

  return {
    C: clamp01(nearbyMatchingCount / nearbyFarmerCount),
    nearbyFarmerCount,
    nearbyMatchingCount,
  };
}

/**
 * Compute Distress Score from explicit factors (0..1) using config weights and thresholds.
 */
export function computeDistressFromFactors(params: {
  L: number;
  R: number;
  C: number;
  S: number;
  nearbyFarmerCount?: number;
  nearbyMatchingCount?: number;
  separateReportsCount?: number;
}): DistressBreakdown {
  const L = clamp01(params.L);
  const R = clamp01(params.R);
  const C = clamp01(params.C);
  const S = clamp01(params.S);

  const rawScore =
    100 *
    (DISTRESS_CONFIG.weights.L * L +
      DISTRESS_CONFIG.weights.R * R +
      DISTRESS_CONFIG.weights.C * C +
      DISTRESS_CONFIG.weights.S * S);

  const score = Math.round(rawScore);
  const overrideTriggered = L >= DISTRESS_CONFIG.thresholds.areaLossOverrideRatio;

  let tier: DistressTier = 'advice';
  let overrideReason = '';

  if (overrideTriggered) {
    tier = 'alert';
    overrideReason = 'Area lost is 75% or more of sown area — officer alert triggered automatically.';
  } else if (rawScore >= DISTRESS_CONFIG.thresholds.alertMin) {
    tier = 'alert';
    overrideReason = `Composite distress score (${score}) reached alert threshold (${DISTRESS_CONFIG.thresholds.alertMin}).`;
  } else if (rawScore >= DISTRESS_CONFIG.thresholds.watchlistMin) {
    tier = 'watchlist';
  } else {
    tier = 'advice';
  }

  return {
    L: roundTo(L),
    R: roundTo(R),
    C: roundTo(C),
    S: roundTo(S),
    score,
    tier,
    overrideTriggered,
    overrideReason,
    nearbyFarmerCount: params.nearbyFarmerCount ?? 0,
    nearbyMatchingCount: params.nearbyMatchingCount ?? 0,
    separateReportsCount: params.separateReportsCount ?? 0,
  };
}

/**
 * Compute full DistressBreakdown from farmer report inputs.
 */
export function calculateLossDistress(params: {
  sownArea: number;
  areaLost: number;
  severity: SeverityLevel;
  reportTimestampsInSeason: string[];
  lat?: number;
  lng?: number;
  crop: string;
  problemKey: string;
  signals?: Array<{
    coarseLat: number;
    coarseLng: number;
    crop: string;
    problemKey: string;
    farmerAnonHash: string;
  }>;
}): DistressBreakdown {
  const L = params.sownArea > 0 ? clamp01(params.areaLost / params.sownArea) : 0;
  const separateReportsCount = countSeparateReports48h(params.reportTimestampsInSeason);
  const R = clamp01(separateReportsCount / DISTRESS_CONFIG.thresholds.maxReportsForFullFactor);

  let C = 0;
  let nearbyFarmerCount = 0;
  let nearbyMatchingCount = 0;

  if (
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    Array.isArray(params.signals)
  ) {
    const res = computeNeighbourhoodFactor({
      lat: params.lat,
      lng: params.lng,
      crop: params.crop,
      problemKey: params.problemKey,
      signals: params.signals,
    });
    C = res.C;
    nearbyFarmerCount = res.nearbyFarmerCount;
    nearbyMatchingCount = res.nearbyMatchingCount;
  }

  const S = DISTRESS_CONFIG.severityValues[params.severity] ?? 0;

  return computeDistressFromFactors({
    L,
    R,
    C,
    S,
    nearbyFarmerCount,
    nearbyMatchingCount,
    separateReportsCount,
  });
}

export function getCurrentIndianSeason(date = new Date()): string {
  const month = date.getMonth() + 1; // 1..12
  if (month >= 6 && month <= 10) return 'Kharif';
  if (month >= 11 || month <= 3) return 'Rabi';
  return 'Zaid';
}
