import type { SpraySafetyStatus, WeatherSnapshot } from './types.ts';

export interface SpraySafetyEvaluation {
  status: SpraySafetyStatus;
  headline: string;
  rainSummary: string;
  windSummary: string;
  reasons: string[];
  ppeReminders: string[];
  fetchedAt?: string;
  locationLabel?: string;
}

export const PROTECTIVE_GEAR_REMINDERS: string[] = [
  'Wear a clean mask or cloth respirator covering nose and mouth.',
  'Wear chemical-resistant gloves — do not touch spray mix with bare hands.',
  'Wear long-sleeve shirt, full trousers, and closed shoes or boots.',
  'Wear glasses or goggles to protect your eyes from mist and drift.',
  'Spray with the wind behind your back — never spray against the wind.',
  'Wash hands, face, and clothes thoroughly with soap and clean water right after.',
  'Keep children, livestock, and drinking water far away from sprayers and bottles.',
];

export const SPRAY_ADVICE_REGEX =
  /\b(spray|spraying|pesticide|fungicide|insecticide|herbicide|foliar|neem oil|drench|chemical|dose|dosage)\b|छिड़काव|दवा|दवाई|स्प्रे|कीटनाशक|फफूंदनाशक|ਛਿੜਕਾਅ|ਸਪ੍ਰੇ/i;

export function textMentionsSprayAdvice(text: string): boolean {
  return SPRAY_ADVICE_REGEX.test(text || '');
}

/**
 * Evaluates rain and wind forecast before any spray or field-treatment advice.
 * Uses conservative thresholds to reduce wash-off and pesticide drift risk.
 */
export function evaluateSpraySafety(snapshot: WeatherSnapshot | null): SpraySafetyEvaluation {
  if (!snapshot || !snapshot.current || !Array.isArray(snapshot.daily) || snapshot.daily.length === 0) {
    return {
      status: 'check_needed',
      headline: 'Check rain & wind forecast before spraying',
      rainSummary: 'Forecast not loaded yet',
      windSummary: 'Forecast not loaded yet',
      reasons: [
        'Load your local forecast before mixing or spraying so rain does not wash it off and wind does not cause drift.',
      ],
      ppeReminders: PROTECTIVE_GEAR_REMINDERS,
    };
  }

  const cur = snapshot.current;
  const today = snapshot.daily[0];
  const tomorrow = snapshot.daily[1];

  const currentRainMm = Number(cur.rainMm || 0);
  const todayRainProb = Number(today?.rainProb || 0);
  const todayRainMm = Number(today?.rainMm || 0);
  const tomorrowRainProb = Number(tomorrow?.rainProb || 0);

  const currentWind = Number(cur.windKmh || 0);
  const todayWindMax = Number(today?.windMaxKmh || 0);

  const rainSummary = `Today: ${Math.round(todayRainProb)}% chance (${todayRainMm.toFixed(1)} mm) · Now: ${currentRainMm.toFixed(1)} mm`;
  const windSummary = `Now: ${Math.round(currentWind)} km/h · Today max: ${Math.round(todayWindMax)} km/h`;

  const reasons: string[] = [];
  let block = false;
  let caution = false;

  if (currentRainMm >= 0.5) {
    block = true;
    reasons.push(`It is currently raining (${currentRainMm.toFixed(1)} mm). Delay spraying to prevent wash-off.`);
  } else if (todayRainProb >= 50 || todayRainMm >= 2) {
    block = true;
    reasons.push(`High rain risk today (${Math.round(todayRainProb)}%, ${todayRainMm.toFixed(1)} mm). Wait for a dry window.`);
  } else if (tomorrowRainProb >= 60) {
    caution = true;
    reasons.push(`Rain likely tomorrow (${Math.round(tomorrowRainProb)}%). Check drying time before applying anything.`);
  }

  if (currentWind >= 18) {
    block = true;
    reasons.push(`Wind is strong right now (${Math.round(currentWind)} km/h). Avoid spraying to prevent drift onto skin and neighbours.`);
  } else if (todayWindMax >= 22) {
    block = true;
    reasons.push(`Strong gusts expected today (up to ${Math.round(todayWindMax)} km/h). Wait for calmer air.`);
  } else if (currentWind >= 12 || todayWindMax >= 16) {
    caution = true;
    reasons.push(`Moderate wind (${Math.round(currentWind)} km/h now, max ${Math.round(todayWindMax)} km/h). Spray only in calm early morning or evening hours.`);
  }

  let status: SpraySafetyStatus = 'ok_window';
  let headline = 'Calm dry window — still wear protective gear';

  if (block) {
    status = 'do_not_spray';
    headline = 'Hold off on spraying today (rain or wind risk)';
  } else if (caution) {
    status = 'caution';
    headline = 'Spray with caution — check timing carefully';
  } else {
    reasons.push('Rain probability is low and wind looks calm right now. Always verify the product label and avoid spraying in peak midday heat.');
  }

  return {
    status,
    headline,
    rainSummary,
    windSummary,
    reasons,
    ppeReminders: PROTECTIVE_GEAR_REMINDERS,
    fetchedAt: snapshot.fetchedAt,
    locationLabel: snapshot.location?.village || snapshot.location?.label,
  };
}
