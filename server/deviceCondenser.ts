import type { GoogleGenAI } from '@google/genai';
import { SERVER_AI_MODELS } from './aiGuard.ts';

export const DEVICE_MAX_CHARS = 120;
export const DEVICE_FALLBACK_MESSAGE = 'Naya jawab app par dekhein';

/**
 * Common pesticide, fungicide, herbicide, insecticide, and dosage patterns
 * that must NEVER appear on the tiny ESP32 screen (per safety rule).
 */
const CHEMICAL_OR_DOSE_REGEX =
  /\b(imidacloprid|mancozeb|chlorpyrifos|carbendazim|glyphosate|roundup|paraquat|malathion|monocrotophos|cypermethrin|propiconazole|azoxystrobin|thiamethoxam|metalaxyl|tebuconazole|fipronil|acetamiprid|emamectin|spinosad|dimethoate|profenofos|lambda[- ]?cyhalothrin|bifenthrin|quinalphos|captan|ziram|thiram|copper\s+oxychloride|bavistin|confidor|coragen|amistar|tilt|score|atrazine|pendimethalin|2,4-d|butachlor|fungicide|insecticide|herbicide|pesticide)\b|\b\d+(\.\d+)?\s*(ml|gm|g\/l|ml\/l|g\/acre|ml\/acre|kg\/acre|kg\/ha|ppm)\b/i;

function normalizeToPrintableAscii(raw: string): string {
  return (raw || '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u0964|\u0965/g, '. ') // Devanagari danda
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isPlainPrintableAscii(text: string): boolean {
  return /^[\x20-\x7E]+$/.test(text);
}

/**
 * Truncates text strictly on a word boundary so no word is ever cut in half.
 */
export function truncateAtWordBoundary(text: string, maxLen = DEVICE_MAX_CHARS): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;

  const words = clean.split(' ');
  let out = '';
  for (const word of words) {
    const candidate = out ? `${out} ${word}` : word;
    if (candidate.length <= maxLen) {
      out = candidate;
    } else {
      break;
    }
  }
  // Remove trailing punctuation artifacts like dangling comma/colon/hyphen
  out = out.replace(/[,;:\-\s]+$/, '').trim();
  return out;
}

/**
 * Enforces all ESP32 screen safety and formatting rules:
 * - plain printable ASCII only
 * - <= 120 chars, word-boundary safe
 * - zero pesticide/chemical names or doses
 * - falls back cleanly to "Naya jawab app par dekhein"
 */
export function enforceDeviceTextRules(
  rawText: string,
  opts?: { urgent?: boolean }
): string {
  let clean = normalizeToPrintableAscii(rawText);
  if (!clean || clean.length < 3) return DEVICE_FALLBACK_MESSAGE;

  // Enforce zero pesticide names or doses
  if (CHEMICAL_OR_DOSE_REGEX.test(clean)) {
    const urgentPrefix =
      opts?.urgent || /\b(urgent|alert|danger|warning|emergency|112|14416|savdhaan|khatra)\b/i.test(clean)
        ? 'Alert: '
        : '';
    return `${urgentPrefix}Details app par dekhein`;
  }

  // Keep prefix for urgent messages if not already clearly marked
  if (opts?.urgent && !/\b(alert|urgent|warning|danger|savdhaan|khatra|112|14416)\b/i.test(clean)) {
    clean = `ALERT: ${clean}`;
  }

  // Never allow more than 120 chars; never cut a word in half
  if (clean.length > DEVICE_MAX_CHARS) {
    clean = truncateAtWordBoundary(clean, DEVICE_MAX_CHARS);
  }

  // Final strict ASCII + length check
  if (!clean || clean.length < 3 || clean.length > DEVICE_MAX_CHARS || !isPlainPrintableAscii(clean)) {
    return DEVICE_FALLBACK_MESSAGE;
  }
  return clean;
}

/**
 * Condenses an Avni reply, alert, weather warning, or officer message into
 * a safe <=120-character plain printable ASCII string (romanised Hinglish or English).
 * Falls back to "Naya jawab app par dekhein" on any error or non-ASCII response.
 */
export async function condenseForDevice(
  ai: GoogleGenAI | null,
  rawText: string,
  opts?: {
    source?: string;
    urgent?: boolean;
    hasGeminiKey?: boolean;
  }
): Promise<string> {
  const sourceText = (rawText || '').trim();
  if (!sourceText) return DEVICE_FALLBACK_MESSAGE;

  // Fast path: already short plain ASCII and safe
  if (
    isPlainPrintableAscii(sourceText) &&
    sourceText.length <= DEVICE_MAX_CHARS - (opts?.urgent ? 7 : 0) &&
    !CHEMICAL_OR_DOSE_REGEX.test(sourceText)
  ) {
    return enforceDeviceTextRules(sourceText, { urgent: opts?.urgent });
  }

  // Plain ASCII long text with no Gemini key -> word-safe deterministic summary or safe fallback
  const canCallAi = Boolean(ai && (opts?.hasGeminiKey ?? Boolean(process.env.GEMINI_API_KEY)));
  if (!canCallAi) {
    if (isPlainPrintableAscii(sourceText)) {
      if (CHEMICAL_OR_DOSE_REGEX.test(sourceText)) {
        return opts?.urgent ? 'Alert: Details app par dekhein' : 'Details app par dekhein';
      }
      const shortened = truncateAtWordBoundary(sourceText, DEVICE_MAX_CHARS - 26);
      const withHint = shortened ? `${shortened}. Details app par dekhein` : DEVICE_FALLBACK_MESSAGE;
      return enforceDeviceTextRules(withHint, { urgent: opts?.urgent });
    }
    return DEVICE_FALLBACK_MESSAGE;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Device condense timeout')), 10000);
    });
    const res = await Promise.race([
      ai!.interactions.create({
        model: SERVER_AI_MODELS.text,
        system_instruction:
          'You convert farming advisor messages into tiny ESP32 screen text. ' +
          'Rules: Output ONLY 1 or 2 very short sentences, STRICTLY under 120 characters total. ' +
          'Use ONLY plain printable ASCII letters, numbers, and basic punctuation (romanised Hinglish or simple English). ' +
          'NO emojis, NO Hindi/Punjabi/Urdu/regional scripts, NO quotes, NO markdown. ' +
          'Keep the single most important action and any safety/weather warning. ' +
          'If any pesticide, fungicide, chemical name, or dose appears, DO NOT name it — write "details app par dekhein". ' +
          'Keep phone numbers like 14416 or 112 intact if present. Never end mid-word.',
        input: `Type: ${opts?.source || 'reply'}${opts?.urgent ? ' (URGENT)' : ''}\nMessage: ${sourceText.slice(0, 1200)}`,
        generation_config: {
          thinking_level: 'minimal',
          max_output_tokens: 180,
        },
        store: false,
      }),
      timeoutPromise,
    ]);

    const out = (res.output_text || '').trim();
    if (!out) return DEVICE_FALLBACK_MESSAGE;
    const enforced = enforceDeviceTextRules(out, { urgent: opts?.urgent });
    return enforced;
  } catch {
    // Graceful fallback: never fail or cut words
    if (isPlainPrintableAscii(sourceText)) {
      if (CHEMICAL_OR_DOSE_REGEX.test(sourceText)) {
        return opts?.urgent ? 'Alert: Details app par dekhein' : 'Details app par dekhein';
      }
      return enforceDeviceTextRules(sourceText, { urgent: opts?.urgent });
    }
    return DEVICE_FALLBACK_MESSAGE;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
