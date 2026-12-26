export type LanguageCode =
  | 'hi'
  | 'en'
  | 'pa'
  | 'bn'
  | 'mr'
  | 'gu'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'or'
  | 'ur'
  | 'as'
  | 'mai'
  | 'bho'
  | 'bgc';

export type ReplyIntent =
  | 'greet'
  | 'explain'
  | 'ask'
  | 'happy'
  | 'concerned'
  | 'alert'
  | 'goodbye';

export const REPLY_INTENTS: readonly ReplyIntent[] = [
  'greet',
  'explain',
  'ask',
  'happy',
  'concerned',
  'alert',
  'goodbye',
] as const;

export interface LanguageMeta {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  bcp47: string;
  dir: 'ltr' | 'rtl';
  beta?: boolean;
  promptDescription: string;
  ttsNote?: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    bcp47: 'hi-IN',
    dir: 'ltr',
    promptDescription: 'Hindi (simple everyday spoken Devanagari Hindi)',
  },
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    bcp47: 'en-IN',
    dir: 'ltr',
    promptDescription: 'English (simple, warm spoken Indian English)',
  },
  {
    code: 'pa',
    nativeName: 'ਪੰਜਾਬੀ',
    englishName: 'Punjabi',
    bcp47: 'pa-IN',
    dir: 'ltr',
    promptDescription: 'Punjabi (simple spoken Gurmukhi Punjabi)',
  },
  {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    bcp47: 'bn-IN',
    dir: 'ltr',
    promptDescription: 'Bengali (simple everyday spoken Bangla script)',
  },
  {
    code: 'mr',
    nativeName: 'मराठी',
    englishName: 'Marathi',
    bcp47: 'mr-IN',
    dir: 'ltr',
    promptDescription: 'Marathi (simple everyday spoken Devanagari Marathi)',
  },
  {
    code: 'gu',
    nativeName: 'ગુજરાતી',
    englishName: 'Gujarati',
    bcp47: 'gu-IN',
    dir: 'ltr',
    promptDescription: 'Gujarati (simple everyday spoken Gujarati script)',
  },
  {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    bcp47: 'ta-IN',
    dir: 'ltr',
    promptDescription: 'Tamil (simple everyday spoken Tamil script)',
  },
  {
    code: 'te',
    nativeName: 'తెలుగు',
    englishName: 'Telugu',
    bcp47: 'te-IN',
    dir: 'ltr',
    promptDescription: 'Telugu (simple everyday spoken Telugu script)',
  },
  {
    code: 'kn',
    nativeName: 'ಕನ್ನಡ',
    englishName: 'Kannada',
    bcp47: 'kn-IN',
    dir: 'ltr',
    promptDescription: 'Kannada (simple everyday spoken Kannada script)',
  },
  {
    code: 'ml',
    nativeName: 'മലയാളം',
    englishName: 'Malayalam',
    bcp47: 'ml-IN',
    dir: 'ltr',
    promptDescription: 'Malayalam (simple everyday spoken Malayalam script)',
  },
  {
    code: 'or',
    nativeName: 'ଓଡ଼ିଆ',
    englishName: 'Odia',
    bcp47: 'or-IN',
    dir: 'ltr',
    promptDescription: 'Odia (simple everyday spoken Odia script)',
    ttsNote: 'Voice output for Odia may fall back to text if unavailable on this device.',
  },
  {
    code: 'ur',
    nativeName: 'اردو',
    englishName: 'Urdu',
    bcp47: 'ur-IN',
    dir: 'rtl',
    promptDescription: 'Urdu (simple everyday spoken Nastaliq/Urdu script, written right-to-left)',
  },
  {
    code: 'as',
    nativeName: 'অসমীয়া',
    englishName: 'Assamese',
    bcp47: 'as-IN',
    dir: 'ltr',
    promptDescription: 'Assamese (simple everyday spoken Assamese script)',
    ttsNote: 'Voice output for Assamese may fall back to text if unavailable on this device.',
  },
  {
    code: 'mai',
    nativeName: 'मैथिली',
    englishName: 'Maithili',
    bcp47: 'hi-IN',
    dir: 'ltr',
    beta: true,
    promptDescription: 'Maithili (simple spoken Maithili in Devanagari script)',
    ttsNote: 'Beta regional language spoken using nearest available Indian voice profile.',
  },
  {
    code: 'bho',
    nativeName: 'भोजपुरी',
    englishName: 'Bhojpuri',
    bcp47: 'hi-IN',
    dir: 'ltr',
    beta: true,
    promptDescription: 'Bhojpuri (simple spoken Bhojpuri in Devanagari script)',
    ttsNote: 'Beta regional language spoken using nearest available Indian voice profile.',
  },
  {
    code: 'bgc',
    nativeName: 'हरियाणवी',
    englishName: 'Haryanvi',
    bcp47: 'hi-IN',
    dir: 'ltr',
    beta: true,
    promptDescription: 'Haryanvi (simple spoken Haryanvi in Devanagari script)',
    ttsNote: 'Beta regional language spoken using nearest available Indian voice profile.',
  },
] as const;

export const ALL_LANGUAGE_CODES: readonly LanguageCode[] = SUPPORTED_LANGUAGES.map((l) => l.code);

export function isSupportedLanguage(code: string | undefined | null): code is LanguageCode {
  if (!code) return false;
  return (ALL_LANGUAGE_CODES as readonly string[]).includes(code);
}

export function getLanguageMeta(code: LanguageCode): LanguageMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

export function getLanguageDir(code: LanguageCode): 'ltr' | 'rtl' {
  return getLanguageMeta(code).dir;
}

export function getLanguageBcp47(code: LanguageCode): string {
  return getLanguageMeta(code).bcp47;
}

export function isRtlLanguage(code: LanguageCode): boolean {
  return getLanguageDir(code) === 'rtl';
}

export interface LanguageDetectionResult {
  detectedLanguage: LanguageCode | 'unknown';
  confidence: 'high' | 'medium' | 'low';
  isFullSentenceOtherLang: boolean;
  explicitLanguageChangeRequest: boolean;
}
