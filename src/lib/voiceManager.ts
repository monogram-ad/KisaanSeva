import type { LanguageCode } from '../shared/types.ts';
import { getLanguageBcp47, getLanguageMeta } from '../shared/languages.ts';
import { SPEECH_SPEED_RATE, type SpeechSpeed } from '../shared/appActions.ts';
import { auth } from './firebase.ts';

const SPEED_KEY = 'kisan_mitra_speech_speed_v1';

let activeAudioEl: HTMLAudioElement | null = null;
let speakingCleanup: (() => void) | null = null;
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
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.src = '';
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (speakingCleanup) {
    speakingCleanup();
    speakingCleanup = null;
  }
}

function selectPreferredFemaleVoice(lang: LanguageCode): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const bcp47 = getLanguageBcp47(lang);
  const langPrefix = bcp47.split('-')[0].toLowerCase();

  const exact = voices.filter((v) => v.lang.toLowerCase().startsWith(bcp47.toLowerCase()));
  const prefixMatch = exact.length > 0 ? exact : voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  if (prefixMatch.length === 0) return null;
  const femaleHint = prefixMatch.find((v) =>
    /female|swara|neerja|heera|kalpana|lekha|aditi|kavya|priya|zira|samantha|google.*(हिन्दी|বাংলা|தமிழ்|తెలుగు|मराठी|ગુજરાતી|ಕನ್ನಡ|മലയാളം|ਪੰਜਾਬੀ|اردو)|google uk english female/i.test(
      v.name
    )
  );
  return femaleHint ?? prefixMatch[0] ?? null;
}

export interface SpeakResult {
  usedFallback: boolean;
  notice?: string;
}

/**
 * Speak text using server-side Gemini TTS (warm young cheerful female voice "Zephyr").
 * Requires a signed-in user for server TTS; falls back transparently to browser speechSynthesis
 * when signed out or if TTS fails / language is unsupported.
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
  const rate = SPEECH_SPEED_RATE[speed ?? currentSpeechSpeed];
  stopSpeaking();
  if (muted || !text.trim()) {
    return { usedFallback: false };
  }

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    onEnd?.();
    speakingCleanup = null;
  };
  speakingCleanup = finish;

  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ text: text.slice(0, 1200), language }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          fallback?: boolean;
          audioBase64?: string;
          mimeType?: string;
          reason?: string;
          betaNote?: string;
        };

        if (!data.fallback && data.audioBase64) {
          const audioUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          const el = new Audio(audioUrl);
          el.playbackRate = rate;
          activeAudioEl = el;
          el.onplay = () => onStart?.();
          el.onended = () => {
            activeAudioEl = null;
            finish();
          };
          el.onerror = () => {
            activeAudioEl = null;
            finish();
          };
          try {
            await el.play();
            return { usedFallback: false, notice: data.betaNote || undefined };
          } catch {
            // Autoplay blocked -> fallback cleanly
            activeAudioEl = null;
            finish();
            return {
              usedFallback: true,
              notice: 'Tap "Sunao" to play audio (browser paused autoplay).',
            };
          }
        }

        // Server honestly told us to fall back to browser speech or text
        const fallbackResult = await tryBrowserSpeech(text, language, rate, onStart, finish);
        return {
          usedFallback: true,
          notice: data.reason || fallbackResult.notice,
        };
      }
    } catch {
      // Offline or network error -> try browser speech
    }
  }

  return tryBrowserSpeech(text, language, rate, onStart, finish);
}

function tryBrowserSpeech(
  text: string,
  language: LanguageCode,
  rate: number,
  onStart?: () => void,
  onFinish?: () => void
): Promise<SpeakResult> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onFinish?.();
      resolve({
        usedFallback: true,
        notice: 'Voice playback is unavailable on this device. Showing text reply.',
      });
      return;
    }

    const voice = selectPreferredFemaleVoice(language);
    if (!voice && language !== 'en') {
      const meta = getLanguageMeta(language);
      onFinish?.();
      resolve({
        usedFallback: true,
        notice: meta.ttsNote || `Voice output is not available for ${meta.englishName} on this device. Showing text reply.`,
      });
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    if (voice) utterance.voice = voice;
    utterance.lang = getLanguageBcp47(language);
    utterance.rate = Math.max(0.7, Math.min(1.35, 0.96 * rate));
    utterance.pitch = 1.08;

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onFinish?.();
    utterance.onerror = () => {
      onFinish?.();
      resolve({
        usedFallback: true,
        notice: 'Voice playback unavailable for this language. Please read the text.',
      });
    };

    try {
      window.speechSynthesis.speak(utterance);
      resolve({
        usedFallback: true,
        notice: 'Using device voice fallback.',
      });
    } catch {
      onFinish?.();
      resolve({
        usedFallback: true,
        notice: 'Voice playback unavailable. Please read the text.',
      });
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
