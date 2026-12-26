import type { LandUnit, LanguageCode, SeverityLevel } from './types.ts';

/**
 * Canonical storage values ensure every saved farm record uses one language-independent format
 * (slugs / standard English enums), while confirmations are displayed and spoken in the farmer's language.
 */
export const CANONICAL_CROPS = [
  'wheat',
  'rice',
  'tomato',
  'potato',
  'cotton',
  'mustard',
  'maize',
  'sugarcane',
  'soybean',
  'groundnut',
  'onion',
  'chickpea',
  'other',
] as const;
export type CanonicalCrop = (typeof CANONICAL_CROPS)[number];

export const CANONICAL_SEASONS = ['Rabi', 'Kharif', 'Zaid'] as const;
export type CanonicalSeason = (typeof CANONICAL_SEASONS)[number];

export const CANONICAL_SOILS = [
  'Alluvial / Loamy',
  'Clay / Heavy',
  'Sandy / Light',
  'Black cotton soil',
  'Red soil',
] as const;

export const CANONICAL_WATER_SOURCES = [
  'Tube well / Borewell',
  'Canal irrigation',
  'Rainfed only',
  'Drip / Sprinkler',
] as const;

export const CANONICAL_LOSS_CAUSES = [
  'disease',
  'pest',
  'flood_excess_rain',
  'drought_heat',
  'hailstorm',
  'frost_cold',
  'strong_wind',
  'other',
] as const;
export type CanonicalLossCause = (typeof CANONICAL_LOSS_CAUSES)[number];

const CROP_ALIASES: Array<[CanonicalCrop, RegExp]> = [
  ['wheat', /(wheat|gehu|gehun|गेहूं|गेहूँ|ਕਣਕ|গম|गहू|ઘઉં|கோதுமை|గోధుమ|ಗೋಧಿ|ഗോതമ്പ്|ଗହମ|گندم|ঘেঁহু)/i],
  ['rice', /(rice|paddy|dhan|chawal|धान|चावल|ਝੋਨਾ|ধান|भात|ડાંગર|நெல்|వరి|ಭತ್ತ|നെല്ല്|ଧାନ|دھان)/i],
  ['tomato', /(tomato|tamatar|टमाटर|ਟਮਾਟਰ|টমেটো|टोमॅटो|ટામેટા|தக்காளி|టమాటా|ಟೊಮೆಟೊ|തക്കാളി|ଟମାଟୋ|ٹماٹر|বিলাহী)/i],
  ['potato', /(potato|aloo|alu|आलू|ਆਲੂ|আলু|बटाटा|બટાકા|உருளை|బంగాళాదుంప|ಆಲೂಗಡ್ಡೆ|ഉരുളക്കിഴങ്ങ്|ଆଳୁ|آلو)/i],
  ['cotton', /(cotton|kapas|narma|कपास|नरमा|ਨਰਮਾ|কपास|કાપસ|பருத்தி|పత్తి|ಹತ್ತಿ|പരുത്തി|କପା|کپاس)/i],
  ['mustard', /(mustard|sarson|sarso|सरसों|ਸਰ੍ਹੋਂ|সরিষা|मोहरी|રાઈ|கடுகு|ఆవాలు|ಸಾಸಿವೆ|കടുക്|ସୋରିଷ|سرسوں|সৰিয়হ)/i],
  ['maize', /(maize|corn|makka|makki|मक्का|ਮੱਕੀ|ভুট্টা|मका|મકાઈ|மக்காச்சோளம்|మొక్కజొన్న|ಮೆಕ್ಕೆಜೋಳ|ചോളം|ମକା|مکئی)/i],
  ['sugarcane', /(sugarcane|ganna|गन्ना|ਗੰਨਾ|আখ|ऊस|શેરડી|கரும்பு|చెరకు|ಕಬ್ಬು|കരിമ്പ്|ଆଖୁ|گنا)/i],
  ['soybean', /(soybean|soya|सोयाबीन|ਸੋਇਆਬੀਨ|সয়াবিন|सोयाबीन|સોયાબીન)/i],
  ['groundnut', /(groundnut|peanut|moongfali|मूंगफली|ਮੂੰਗਫਲੀ|চিনাবাদাম|भुईमूग|મગફળી)/i],
  ['onion', /(onion|pyaj|pyaz|प्याज|ਪਿਆਜ਼|পেঁয়াজ|कांदा|ડુંગળી|வெங்காயம்|ఉల్లిపాయ|ಈರುಳ್ಳಿ|സവാള|ପିଆଜ|پیاز)/i],
  ['chickpea', /(chickpea|chana|gram|चना|ਛੋਲੇ|ছোলা|हरभरा|ચણા|கொண்டைக்கடலை|శనగ|ಕಡಲೆ|കടല|ବୁଟ|چنا)/i],
];

export function normalizeCropValue(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return 'other';
  for (const [slug, re] of CROP_ALIASES) {
    if (re.test(s)) return slug;
  }
  return s.toLowerCase().replace(/[^a-z0-9_\s-]/g, '').trim() || 'other';
}

export function normalizeSeasonValue(raw: string): CanonicalSeason {
  const s = (raw || '').trim().toLowerCase();
  if (/(kharif|monsoon|barsat|खरीफ|ਸਾਉਣੀ|খরিফ|खरीप|ખરીફ|காரிஃப்|ఖరీఫ్|ಖರೀಫ್|खরিফ|خریف)/i.test(s)) return 'Kharif';
  if (/(zaid|summer|garmi|जायद|ਗਰਮੀ|জায়দ|उन्हाळी|ઉનાળુ|கோடை|వేసవి|ಜಾಯಿದ್|گرما)/i.test(s)) return 'Zaid';
  return 'Rabi';
}

export function normalizeLandUnit(raw: string): LandUnit {
  const s = (raw || '').trim().toLowerCase();
  if (/(hectare|ha\b|हेक्टेयर|ਹੈਕਟੇਅਰ|হেক্টর|हेक्टर|હેક્ટર|ஹெக்டேர்|హెక్టార్|ಹೆಕ್ಟೇರ್|ഹെക്ടർ|ହେକ୍ଟର|ہیکٹر)/i.test(s)) return 'hectare';
  if (/(bigha|beegha|बीघा|ਬਿੱਘਾ|বিঘা|વિઘા|بیگھہ|বিঘা)/i.test(s)) return 'bigha';
  return 'acre';
}

export function normalizeSeverity(raw: string): SeverityLevel {
  const s = (raw || '').trim().toLowerCase();
  if (/(severe|high|heavy|bad|बहुत|गंभीर|ज्यादा|ਭਾਰੀ|গুরুতর|तीव्र|ગંભીર|கடுமை|తీవ్ర|ತೀವ್ರ|തീവ്ര|شدید)/i.test(s)) return 'severe';
  if (/(mild|low|slight|light|हल्का|कम|थोड़ा|ਥੋੜ੍ਹਾ|হালকা|कमी|ઓછું|லேசான|తక్కువ|ಸಣ್ಣ|കുറഞ്ഞ|ہلکا)/i.test(s)) return 'mild';
  if (/(moderate|medium|मध्यम|दरमियान|درمیانہ)/i.test(s)) return 'moderate';
  return 'unknown';
}

export function normalizeSoilValue(raw: string): string {
  const s = (raw || '').trim().toLowerCase();
  if (/(clay|heavy|चिकनी|ਚੀਕਣੀ|এঁটেল|चिकण|માટી)/i.test(s)) return 'Clay / Heavy';
  if (/(sandy|light|रेतीली|ਰੇਤਲੀ|বেলে|वाळू|રેતાળ)/i.test(s)) return 'Sandy / Light';
  if (/(black|regur|काली|ਕਾਲੀ|কালো|काळी|કાળી)/i.test(s)) return 'Black cotton soil';
  if (/(red|लाल|ਲਾਲ|লাল|લાલ)/i.test(s)) return 'Red soil';
  return 'Alluvial / Loamy';
}

export function normalizeWaterValue(raw: string): string {
  const s = (raw || '').trim().toLowerCase();
  if (/(canal|nahar|नहर|ਨਹਿਰ|খাল|कालवा|નહેર)/i.test(s)) return 'Canal irrigation';
  if (/(rain|barish|वर्षा|ਬਾਰਿਸ਼|বৃষ্টি|पाऊस|વરસાદ)/i.test(s)) return 'Rainfed only';
  if (/(drip|sprinkler|टपक|ਫੁਹਾਰਾ|ড্রিপ|ठिबक|ટપક)/i.test(s)) return 'Drip / Sprinkler';
  return 'Tube well / Borewell';
}

export function normalizeLossCause(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return 'other';
  if (/(flood|waterlog|excess rain|heavy rain|बाढ़|जलभराव|ਹੜ੍ਹ|বন্যা|पूर|પૂર|வெள்ளம்|వరద|ಪ್ರವಾಹ|വെള്ളപ്പൊക്കം|ବନ୍ୟା|سیلاب)/i.test(s)) return 'flood_excess_rain';
  if (/(drought|dry|heat|सूखा|गर्मी|ਸੋਕਾ|খরা|दुष्काळ|દુકાળ|வறட்சி|కరువు|ಬರ|വരൾച്ച|خشک سالی)/i.test(s)) return 'drought_heat';
  if (/(hail|ola|ओला|ओले|ਗੜੇ|শিলা|गारपीट|કરા|ஆலங்கட்டி|వడగళ్ల|ژالہ باری)/i.test(s)) return 'hailstorm';
  if (/(frost|cold|pala|पाला|ठंड|ਕੋਰਾ|শীত|थंडी|ઠંડી|பனி|చలి|کہرا)/i.test(s)) return 'frost_cold';
  if (/(wind|storm|आंधी|तेज हवा|ਤੂਫ਼ਾਨ|ঝড়|वादळ|વાવાઝોડું|காற்று|గాలి|آندھی)/i.test(s)) return 'strong_wind';
  if (/(pest|insect|locust|worm|borer|कीड़ा|कीट|सुंडी|ਕੀੜੇ|পোকা|कीड|જીવાત|பூச்சி|పురుగు|کیڑا)/i.test(s)) return 'pest';
  if (/(disease|rust|blight|wilt|rot|fungus|रोग|बीमारी|झुलसा|ਰੋਗ|রোগ|रोग|રોગ|நோய்|తెగులు|بیماری)/i.test(s)) return 'disease';
  return s.toLowerCase().replace(/[^a-z0-9_\s-]/g, '').trim() || 'other';
}

/**
 * Normalizes any allowed form field value into canonical standard format before saving/state update.
 */
export function standardizeFormField(form: string, field: string, rawValue: string): string {
  if (field === 'crop' || field === 'previousCrop') return normalizeCropValue(rawValue);
  if (field === 'season') return normalizeSeasonValue(rawValue);
  if (field === 'unit' || field === 'landUnit') return normalizeLandUnit(rawValue);
  if (field === 'severity') return normalizeSeverity(rawValue);
  if (field === 'soilType') return normalizeSoilValue(rawValue);
  if (field === 'waterSource') return normalizeWaterValue(rawValue);
  if (field === 'cause') return normalizeLossCause(rawValue);
  if (field === 'sownArea' || field === 'areaLost') {
    const cleaned = rawValue.replace(/[^\d.]/g, '');
    return cleaned || rawValue.trim();
  }
  if (form === 'weather' && field === 'searchQuery') return rawValue.trim();
  return rawValue.trim();
}

export const CROP_LABEL_SHORT: Partial<Record<LanguageCode, Record<string, string>>> = {
  hi: { wheat: 'गेहूँ', rice: 'धान', tomato: 'टमाटर', potato: 'आलू', cotton: 'कपास', mustard: 'सरसों', maize: 'मक्का', sugarcane: 'गन्ना' },
  pa: { wheat: 'ਕਣਕ', rice: 'ਝੋਨਾ', tomato: 'ਟਮਾਟਰ', potato: 'ਆਲੂ', cotton: 'ਨਰਮਾ', mustard: 'ਸਰ੍ਹੋਂ', maize: 'ਮੱਕੀ', sugarcane: 'ਗੰਨਾ' },
  ur: { wheat: 'گندم', rice: 'دھان', tomato: 'ٹماٹر', potato: 'آلو', cotton: 'کپاس', mustard: 'سرسوں', maize: 'مکئی', sugarcane: 'گنا' },
  bn: { wheat: 'গম', rice: 'ধান', tomato: 'টমেটো', potato: 'আলু', cotton: 'তুলা', mustard: 'সরিষা', maize: 'ভুট্টা', sugarcane: 'আখ' },
  mr: { wheat: 'गहू', rice: 'भात', tomato: 'टोमॅटो', potato: 'बटाटा', cotton: 'कापूस', mustard: 'मोहरी', maize: 'मका', sugarcane: 'ऊस' },
  gu: { wheat: 'ઘઉં', rice: 'ડાંગર', tomato: 'ટામેટા', potato: 'બટાકા', cotton: 'કપાસ', mustard: 'રાઈ', maize: 'મકાઈ', sugarcane: 'શેરડી' },
  ta: { wheat: 'கோதுமை', rice: 'நெல்', tomato: 'தக்காளி', potato: 'உருளைக்கிழங்கு', cotton: 'பருத்தி', mustard: 'கடுகு', maize: 'மக்காச்சோளம்', sugarcane: 'கரும்பு' },
  te: { wheat: 'గోధుమ', rice: 'వరి', tomato: 'టమాటా', potato: 'బంగాళాదుంప', cotton: 'పత్తి', mustard: 'ఆవాలు', maize: 'మొక్కజొన్న', sugarcane: 'చెరకు' },
  kn: { wheat: 'ಗೋಧಿ', rice: 'ಭತ್ತ', tomato: 'ಟೊಮೆಟೊ', potato: 'ಆಲೂಗಡ್ಡೆ', cotton: 'ಹತ್ತಿ', mustard: 'ಸಾಸಿವೆ', maize: 'ಮೆಕ್ಕೆಜೋಳ', sugarcane: 'ಕಬ್ಬು' },
  ml: { wheat: 'ഗോതമ്പ്', rice: 'നെല്ല്', tomato: 'തക്കാളി', potato: 'ഉരുളക്കിഴങ്ങ്', cotton: 'പരുത്തി', mustard: 'കടുക്', maize: 'ചോളം', sugarcane: 'കരിമ്പ്' },
  or: { wheat: 'ଗହମ', rice: 'ଧାନ', tomato: 'ଟମାଟୋ', potato: 'ଆଳୁ', cotton: 'କପା', mustard: 'ସୋରିଷ', maize: 'ମକା', sugarcane: 'ଆଖୁ' },
  as: { wheat: 'ঘেঁহু', rice: 'ধান', tomato: 'বিলাহী', potato: 'আলু', cotton: 'কপাহ', mustard: 'সৰিয়হ', maize: 'মাকৈ', sugarcane: 'কুঁহিয়াৰ' },
};

export function getDisplayCropLabel(slug: string, lang: LanguageCode): string {
  const key = normalizeCropValue(slug);
  const localized = CROP_LABEL_SHORT[lang]?.[key];
  if (localized) return localized;
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
}

/**
 * Deterministic mapping from AI reply intent to avatar video clip name.
 * Never picks clips randomly.
 */
export function intentToAvatarClip(
  intent: string | undefined | null
): 'greet' | 'idle' | 'ask' | 'happy' | 'concerned' | 'alert' | 'bye' {
  switch (intent) {
    case 'greet':
      return 'greet';
    case 'explain':
      return 'idle';
    case 'ask':
      return 'ask';
    case 'happy':
      return 'happy';
    case 'concerned':
      return 'concerned';
    case 'alert':
      return 'alert';
    case 'goodbye':
      return 'bye';
    default:
      return 'idle';
  }
}
