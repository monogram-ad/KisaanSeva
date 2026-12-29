import type { LanguageCode } from '../shared/types.ts';
import { getLanguageBcp47, getLanguageMeta } from '../shared/languages.ts';
import { SPEECH_SPEED_RATE, type SpeechSpeed } from '../shared/appActions.ts';
import { ts } from '../i18n/spokenStrings.ts';
import { auth } from './firebase.ts';

const SPEED_KEY = 'kisan_mitra_speech_speed_v1';

// Bounded client-side cache for real Gemini TTS WAV audio so tapping Sunao / switching back
// never burns the daily TTS quota on repeated phrases.
const CLIENT_TTS_CACHE_MAX = 30;
const clientTtsCache = new Map<string, { audioBase64: string; mimeType: string; betaNote?: string }>();

function getCachedClientTts(key: string) {
  const hit = clientTtsCache.get(key);
  if (!hit) return null;
  clientTtsCache.delete(key);
  clientTtsCache.set(key, hit);
  return hit;
}

function setCachedClientTts(key: string, val: { audioBase64: string; mimeType: string; betaNote?: string }) {
  if (clientTtsCache.size >= CLIENT_TTS_CACHE_MAX) {
    const oldest = clientTtsCache.keys().next().value;
    if (oldest) clientTtsCache.delete(oldest);
  }
  clientTtsCache.set(key, val);
}

let activeAudioEl: HTMLAudioElement | null = null;
let speakingCleanup: (() => void) | null = null;
let currentSpeechSession = 0;
let currentSpeechSpeed: SpeechSpeed = (() => {
  if (typeof window === 'undefined') return 'normal';
  const saved = window.localStorage.getItem(SPEED_KEY);
  return saved === 'slow' || saved === 'fast' ? saved : 'normal';
})();

export function getSpeechSpeed(): SpeechSpeed {
  return currentSpeechSpeed;
}

export function setSpeechSpeed(speed: SpeechSpeed): void {
  currentSpeechSpeed = speed;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SPEED_KEY, speed);
  }
  if (activeAudioEl) {
    activeAudioEl.playbackRate = SPEECH_SPEED_RATE[speed];
  }
}

export function stopSpeaking(): void {
  currentSpeechSession += 1;
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.src = '';
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (speakingCleanup) {
    const fn = speakingCleanup;
    speakingCleanup = null;
    fn();
  }
}

function normalizeLangTag(tag: string): string {
  return (tag || '').replace(/_/g, '-').trim().toLowerCase();
}

const NATIVE_VOICE_HINTS: Partial<Record<LanguageCode, RegExp>> = {
  hi: /hindi|हिन्दी|हिंदी|swara|neerja|heera|kalpana|lekha|aditi|kavya|priya|madhur/i,
  mai: /hindi|हिन्दी|हिंदी|maithili|swara|neerja|lekha|aditi/i,
  bho: /hindi|हिन्दी|हिंदी|bhojpuri|swara|neerja|lekha|aditi/i,
  bgc: /hindi|हिन्दी|हिंदी|haryanvi|swara|neerja|lekha|aditi/i,
  pa: /punjabi|ਪੰਜਾਬੀ|panjabi|gurmukhi/i,
  bn: /bengali|bangla|বাংলা|tanishaa|bashkar/i,
  mr: /marathi|मराठी|aarohi|manohar/i,
  gu: /gujarati|ગુજરાતી|dhwani|niranjan/i,
  ta: /tamil|தமிழ்|pallavi|valluvar/i,
  te: /telugu|తెలుగు|shruti|mohan/i,
  kn: /kannada|ಕನ್ನಡ|sapna|gagan/i,
  ml: /malayalam|മലയാളം|sobhana|midhun/i,
  or: /odia|oriya|ଓଡ଼ିଆ/i,
  ur: /urdu|اردو|uzma|asad|gul|salman/i,
  as: /assamese|অসমীয়া/i,
};

const FEMALE_VOICE_HINT =
  /female|woman|girl|swara|neerja|heera|kalpana|lekha|aditi|kavya|priya|ananya|kajal|aashi|shreya|divya|meera|veena|sangeeta|nisha|rhea|zira|samantha|aria|ava|emma|sonia|natasha|susan|helen|karen|moira|tessa|fiona|victoria|allison|tanishaa|aarohi|dhwani|pallavi|shruti|sapna|sobhana|uzma|gul|achernar|aoede|leda|kore|vindemiatrix|google.*(हिन्दी|বাংলা|தமிழ்|తెలుగు|मराठी|ગુજરાતી|ಕನ್ನಡ|മലയാളം|ਪੰਜਾਬੀ|اردو)|google uk english female/i;

const MALE_VOICE_HINT =
  /\bmale\b|\bman\b|\bboy\b|madhur|prabhat|bashkar|manohar|niranjan|valluvar|mohan|gagan|midhun|asad|salman|rishi|hemant|ravi|amit|rahul|arjun|vikram|david|mark|james|george|daniel|alex|fred|tom|oliver|guy|ryan|andrew|brian|christopher|eric|roger|steffan|google uk english male/i;

/**
 * Wait briefly for browser speechSynthesis voices to finish loading.
 * Chrome, Edge, Safari, and Android WebView frequently return [] on the first synchronous call.
 */
async function loadBrowserVoices(timeoutMs = 800): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const synth = window.speechSynthesis;
  const existing = synth.getVoices();
  if (existing.length > 0) return existing;

  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener('voiceschanged', onChanged);
      resolve(synth.getVoices());
    };
    const onChanged = () => {
      if (synth.getVoices().length > 0) done();
    };
    synth.addEventListener('voiceschanged', onChanged);
    window.setTimeout(done, timeoutMs);
  });
}

function selectPreferredFemaleVoice(
  voices: SpeechSynthesisVoice[],
  lang: LanguageCode
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  const bcp47 = normalizeLangTag(getLanguageBcp47(lang));
  const langPrefix = bcp47.split('-')[0];
  const ownCode = normalizeLangTag(lang);

  // 1. Exact BCP-47 match (normalized so hi_IN == hi-in)
  let candidates = voices.filter((v) => {
    const vl = normalizeLangTag(v.lang);
    return vl === bcp47 || vl.startsWith(`${bcp47}-`);
  });

  // 2. Language code prefix match (e.g., hi, pa, ta, ur, etc.)
  if (candidates.length === 0) {
    candidates = voices.filter((v) => {
      const vl = normalizeLangTag(v.lang);
      const vp = vl.split('-')[0];
      return vp === langPrefix || vp === ownCode;
    });
  }

  // 3. Name-based match for regional voices whose OS tag is generic or inconsistent
  if (candidates.length === 0) {
    const nameHint = NATIVE_VOICE_HINTS[lang];
    if (nameHint) {
      candidates = voices.filter((v) => nameHint.test(v.name));
    }
  }

  // 4. For Devanagari beta dialects (mai/bho/bgc), fall back to Hindi voice only
  if (candidates.length === 0 && (lang === 'mai' || lang === 'bho' || lang === 'bgc')) {
    candidates = voices.filter((v) => normalizeLangTag(v.lang).startsWith('hi'));
  }

  // Never fall back to an English voice for non-English text.
  if (candidates.length === 0) return null;

  const isMale = (v: SpeechSynthesisVoice) => MALE_VOICE_HINT.test(v.name);

  // 1. Prefer an explicitly female voice (and never match a male name)
  const femaleMatch = candidates.find((v) => FEMALE_VOICE_HINT.test(v.name) && !isMale(v));
  if (femaleMatch) return femaleMatch;

  // 2. Otherwise prefer any non-male voice (e.g., Google/Neural regional voices)
  const nonMaleCandidates = candidates.filter((v) => !isMale(v));
  if (nonMaleCandidates.length > 0) {
    return (
      nonMaleCandidates.find((v) => /google|natural|neural|online/i.test(v.name)) ??
      nonMaleCandidates[0]
    );
  }

  // 3. Last resort only if the device has exclusively male voices for this native language
  return candidates[0] ?? null;
}

export interface SpeakResult {
  usedFallback: boolean;
  notice?: string;
}

/**
 * Speak text using server-side Gemini TTS (soft, gentle young female voice "Achernar")
 * explicitly instructed in the selected language.
 * Falls back cleanly to browser speechSynthesis in the matching language when signed out,
 * in Demo Mode, offline, or when server TTS hits quota/errors.
 */
export async function speakText(params: {
  text: string;
  language: LanguageCode;
  muted: boolean;
  speed?: SpeechSpeed;
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<SpeakResult> {
  const { text, language, muted, speed, onStart, onEnd } = params;
  const trimmed = text.trim();
  const rate = SPEECH_SPEED_RATE[speed ?? currentSpeechSpeed];
  stopSpeaking();
  const sessionId = currentSpeechSession;

  if (muted || !trimmed) {
    return { usedFallback: false };
  }

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    onEnd?.();
    if (speakingCleanup === finish) speakingCleanup = null;
  };
  speakingCleanup = finish;

  const langMeta = getLanguageMeta(language);
  const cacheKey = `achernar::${language}::${trimmed.slice(0, 1200)}`;
  const cached = getCachedClientTts(cacheKey);
  if (cached) {
    return playServerAudio(cached.audioBase64, cached.mimeType, rate, language, cached.betaNote, sessionId, onStart, finish);
  }

  let quotaExceeded = false;
  let serverFallbackReason: string | undefined;

  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (sessionId !== currentSpeechSession) return { usedFallback: false };

      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ text: trimmed.slice(0, 1200), language }),
      });

      if (sessionId !== currentSpeechSession) return { usedFallback: false };

      if (resp.ok || resp.status === 429) {
        const data = (await resp.json()) as {
          fallback?: boolean;
          quotaExceeded?: boolean;
          audioBase64?: string;
          mimeType?: string;
          reason?: string;
          betaNote?: string;
        };

        if (!data.fallback && data.audioBase64) {
          setCachedClientTts(cacheKey, {
            audioBase64: data.audioBase64,
            mimeType: data.mimeType || 'audio/wav',
            betaNote: data.betaNote || undefined,
          });
          return playServerAudio(
            data.audioBase64,
            data.mimeType || 'audio/wav',
            rate,
            language,
            data.betaNote || undefined,
            sessionId,
            onStart,
            finish
          );
        }

        quotaExceeded = Boolean(data.quotaExceeded || resp.status === 429);
        serverFallbackReason = data.reason;
      }
    } catch {
      // Offline or network error -> try browser speech in target language
    }
  }

  if (sessionId !== currentSpeechSession) return { usedFallback: false };

  const fallbackResult = await tryBrowserSpeech(trimmed, language, rate, sessionId, onStart, finish);
  if (fallbackResult.spoke) {
    return {
      usedFallback: true,
      notice: quotaExceeded
        ? ts(language, 'ttsQuotaFallback', { lang: langMeta.nativeName })
        : langMeta.beta
          ? ts(language, 'ttsBetaNote')
          : undefined,
    };
  }
  return {
    usedFallback: true,
    notice:
      fallbackResult.notice ||
      (quotaExceeded
        ? ts(language, 'ttsQuotaFallback', { lang: langMeta.nativeName })
        : serverFallbackReason || ts(language, 'ttsUnavailable', { lang: langMeta.nativeName })),
  };
}

async function playServerAudio(
  audioBase64: string,
  mimeType: string,
  rate: number,
  language: LanguageCode,
  betaNote: string | undefined,
  sessionId: number,
  onStart?: () => void,
  finish?: () => void
): Promise<SpeakResult> {
  if (sessionId !== currentSpeechSession) return { usedFallback: false };
  const audioUrl = `data:${mimeType};base64,${audioBase64}`;
  const el = new Audio(audioUrl);
  el.playbackRate = rate;
  activeAudioEl = el;
  el.onplay = () => {
    if (sessionId === currentSpeechSession) onStart?.();
  };
  el.onended = () => {
    if (activeAudioEl === el) activeAudioEl = null;
    finish?.();
  };
  el.onerror = () => {
    if (activeAudioEl === el) activeAudioEl = null;
    finish?.();
  };
  try {
    await el.play();
    return {
      usedFallback: false,
      notice: betaNote ? ts(language, 'ttsBetaNote') : undefined,
    };
  } catch {
    if (activeAudioEl === el) activeAudioEl = null;
    finish?.();
    return {
      usedFallback: true,
      notice: ts(language, 'ttsTapSunao'),
    };
  }
}

async function tryBrowserSpeech(
  text: string,
  language: LanguageCode,
  rate: number,
  sessionId: number,
  onStart?: () => void,
  onFinish?: () => void
): Promise<SpeakResult & { spoke: boolean }> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onFinish?.();
    return {
      usedFallback: true,
      spoke: false,
      notice: ts(language, 'ttsDeviceUnavailable'),
    };
  }

  const voices = await loadBrowserVoices(800);
  if (sessionId !== currentSpeechSession) {
    return { usedFallback: true, spoke: false };
  }

  const voice = selectPreferredFemaleVoice(voices, language);
  const meta = getLanguageMeta(language);

  // Only refuse to speak if the device finished enumerating voices AND has zero matching voice
  // for this non-English language (so we never read Hindi/Tamil/etc. with an English voice).
  if (!voice && language !== 'en' && voices.length > 0) {
    onFinish?.();
    return {
      usedFallback: true,
      spoke: false,
      notice: ts(language, 'ttsUnavailable', { lang: meta.nativeName }),
    };
  }

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    const bcp47 = getLanguageBcp47(language);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || bcp47;
    utterance.rate = Math.max(0.7, Math.min(1.3, 0.94 * rate));
    utterance.pitch = voice && MALE_VOICE_HINT.test(voice.name) ? 1.16 : 1.08;

    let resolved = false;
    let speakTimer: number | null = null;
    let checkTimer: number | null = null;
    const clearTimers = () => {
      if (speakTimer !== null) {
        window.clearTimeout(speakTimer);
        speakTimer = null;
      }
      if (checkTimer !== null) {
        window.clearTimeout(checkTimer);
        checkTimer = null;
      }
    };
    const finishResolve = (spoke: boolean, notice?: string) => {
      if (resolved) return;
      resolved = true;
      clearTimers();
      resolve({ usedFallback: true, spoke, notice });
    };

    utterance.onstart = () => {
      if (sessionId !== currentSpeechSession) {
        finishResolve(false);
        return;
      }
      onStart?.();
      finishResolve(true);
    };
    utterance.onend = () => {
      onFinish?.();
      finishResolve(true);
    };
    utterance.onerror = () => {
      onFinish?.();
      finishResolve(false, ts(language, 'ttsUnavailable', { lang: meta.nativeName }));
    };

    const synth = window.speechSynthesis;
    const startUtterance = () => {
      if (sessionId !== currentSpeechSession) {
        finishResolve(false);
        return;
      }
      try {
        synth.speak(utterance);
        // Only treat speech as started if the engine actually entered speaking/pending state;
        // avoids falsely reporting success when Chrome silently drops an utterance.
        checkTimer = window.setTimeout(() => {
          if (sessionId !== currentSpeechSession) {
            finishResolve(false);
            return;
          }
          if (synth.speaking || synth.pending) {
            finishResolve(true);
          } else {
            onFinish?.();
            finishResolve(false, ts(language, 'ttsUnavailable', { lang: meta.nativeName }));
          }
        }, 350);
      } catch {
        onFinish?.();
        finishResolve(false, ts(language, 'ttsUnavailable', { lang: meta.nativeName }));
      }
    };

    try {
      if (synth.speaking || synth.pending) {
        // Defer speak() slightly after cancel() so Chrome/Edge do not swallow the new utterance
        synth.cancel();
        speakTimer = window.setTimeout(startUtterance, 50);
      } else {
        startUtterance();
      }
    } catch {
      onFinish?.();
      finishResolve(false, ts(language, 'ttsUnavailable', { lang: meta.nativeName }));
    }
  });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.readAsDataURL(blob);
  });
}
