import type { CropAdviceResult, LanguageCode } from './types.ts';

type SeasonKey = 'Rabi' | 'Kharif' | 'Zaid';

function normalizeSeason(season: string): SeasonKey | null {
  const s = season.trim().toLowerCase();
  if (s === 'rabi') return 'Rabi';
  if (s === 'kharif') return 'Kharif';
  if (s === 'zaid') return 'Zaid';
  return null;
}

const DEFAULT_PRESETS: Record<LanguageCode, Record<SeasonKey, CropAdviceResult>> = {
  en: {
    Rabi: {
      options: [
        { cropName: 'Wheat', waterNeed: 'medium', durationNote: '110–130 days', reason: 'Well-suited to cool winter temperatures and alluvial loam with borewell irrigation.', mainRisks: ['Yellow rust', 'Late heat stress'] },
        { cropName: 'Mustard', waterNeed: 'low', durationNote: '95–110 days', reason: 'Good rotation option that needs fewer irrigations than cereals.', mainRisks: ['Aphid attack', 'White rust in damp weather'] },
        { cropName: 'Chickpea (Gram)', waterNeed: 'low', durationNote: '100–115 days', reason: 'Pulse crop that naturally helps restore soil nitrogen after heavy-feeding crops.', mainRisks: ['Wilt disease', 'Pod borer'] },
      ],
      spokenSummary: 'These are estimates only. For Rabi on alluvial loam with borewell water, good options are Wheat, Mustard, and Chickpea.',
      disclaimer: 'Estimates only for default field settings (no guaranteed yields or prices). Change any field to run live crop analysis.',
    },
    Kharif: {
      options: [
        { cropName: 'Paddy (Rice)', waterNeed: 'high', durationNote: '115–135 days', reason: 'Fits alluvial loam when monsoon rainfall is supported by borewell irrigation.', mainRisks: ['Bacterial leaf blight', 'Stem borer'] },
        { cropName: 'Maize', waterNeed: 'medium', durationNote: '90–105 days', reason: 'Lower-water alternative to paddy that supports better crop rotation.', mainRisks: ['Fall armyworm', 'Waterlogging'] },
        { cropName: 'Green Gram (Moong)', waterNeed: 'low', durationNote: '65–75 days', reason: 'Short-duration pulse that improves soil health before Rabi sowing.', mainRisks: ['Yellow mosaic virus', 'Heavy rain at maturity'] },
      ],
      spokenSummary: 'These are estimates only. For Kharif on alluvial loam with borewell water, consider Paddy, Maize, or Green Gram.',
      disclaimer: 'Estimates only for default field settings (no guaranteed yields or prices). Change any field to run live crop analysis.',
    },
    Zaid: {
      options: [
        { cropName: 'Summer Moong', waterNeed: 'low', durationNote: '60–65 days', reason: 'Fast pulse crop between Rabi and Kharif that helps replenish soil nitrogen.', mainRisks: ['Whitefly and sucking pests', 'Heat stress at flowering'] },
        { cropName: 'Cucumber / Bottle Gourd', waterNeed: 'medium', durationNote: '60–75 days', reason: 'Fits warm summer conditions on loamy soil with regular borewell watering and mulching.', mainRisks: ['Fruit fly', 'Powdery mildew'] },
        { cropName: 'Fodder Maize / Sorghum', waterNeed: 'medium', durationNote: '65–80 days', reason: 'Hardy warm-season option that keeps soil active with scheduled irrigation.', mainRisks: ['Hot dry winds', 'Stem borer'] },
      ],
      spokenSummary: 'These are estimates only. For Zaid on alluvial loam with borewell water, consider Summer Moong, Cucumber or Bottle Gourd, or Fodder Maize.',
      disclaimer: 'Estimates only for default field settings (no guaranteed yields or prices). Change any field to run live crop analysis.',
    },
  },
  hi: {
    Rabi: {
      options: [
        { cropName: 'गेहूँ', waterNeed: 'medium', durationNote: '110–130 दिन', reason: 'ठंडी सर्दी और बोरवेल सिंचाई वाली दोमट मिट्टी के लिए उपयुक्त विकल्प।', mainRisks: ['पीला रतुआ', 'देर से गर्मी का दबाव'] },
        { cropName: 'सरसों', waterNeed: 'low', durationNote: '95–110 दिन', reason: 'अनाज की तुलना में कम पानी में अच्छा फसल-चक्र विकल्प।', mainRisks: ['माहू कीट', 'नमी में सफेद रतुआ'] },
        { cropName: 'चना', waterNeed: 'low', durationNote: '100–115 दिन', reason: 'दलहनी फसल जो मिट्टी में प्राकृतिक रूप से नाइट्रोजन बढ़ाती है।', mainRisks: ['उकठा रोग', 'फली छेदक'] },
      ],
      spokenSummary: 'ये केवल अनुमान हैं। रबी मौसम में दोमट मिट्टी और बोरवेल पानी के लिए गेहूँ, सरसों और चना अच्छे विकल्प हैं।',
      disclaimer: 'ये डिफ़ॉल्ट खेत जानकारी के लिए केवल अनुमान हैं (कोई पक्की उपज या भाव नहीं)। लाइव विश्लेषण के लिए कोई भी जानकारी बदलें।',
    },
    Kharif: {
      options: [
        { cropName: 'धान', waterNeed: 'high', durationNote: '115–135 दिन', reason: 'मानसून और बोरवेल सिंचाई मिलने पर दोमट मिट्टी में उपयुक्त।', mainRisks: ['जीवाणु झुलसा', 'तना छेदक'] },
        { cropName: 'मक्का', waterNeed: 'medium', durationNote: '90–105 दिन', reason: 'धान की तुलना में कम पानी और बेहतर फसल-चक्र का विकल्प।', mainRisks: ['फॉल आर्मीवर्म', 'जलभराव'] },
        { cropName: 'मूंग', waterNeed: 'low', durationNote: '65–75 दिन', reason: 'कम अवधि की दलहन जो रबी बुवाई से पहले मिट्टी सुधारती है।', mainRisks: ['पीला मोज़ेक रोग', 'पकते समय तेज़ बारिश'] },
      ],
      spokenSummary: 'ये केवल अनुमान हैं। खरीफ मौसम में दोमट मिट्टी और बोरवेल पानी के लिए धान, मक्का और मूंग उपयुक्त विकल्प हैं।',
      disclaimer: 'ये डिफ़ॉल्ट खेत जानकारी के लिए केवल अनुमान हैं (कोई पक्की उपज या भाव नहीं)। लाइव विश्लेषण के लिए कोई भी जानकारी बदलें।',
    },
    Zaid: {
      options: [
        { cropName: 'गर्मी की मूंग', waterNeed: 'low', durationNote: '60–65 दिन', reason: 'रबी और खरीफ के बीच कम समय में मिट्टी की उर्वरता बढ़ाने वाली फसल।', mainRisks: ['सफेद मक्खी व रस चूसक कीट', 'फूल आते समय लू'] },
        { cropName: 'खीरा / लौकी', waterNeed: 'medium', durationNote: '60–75 दिन', reason: 'मल्चिंग और नियमित बोरवेल सिंचाई के साथ गर्म मौसम में उपयुक्त।', mainRisks: ['फल मक्खी', 'चूर्णिल फफूंदी'] },
        { cropName: 'चारा मक्का / ज्वार', waterNeed: 'medium', durationNote: '65–80 दिन', reason: 'नियमित सिंचाई से गर्मियों में टिकाऊ और उपयोगी विकल्प।', mainRisks: ['गर्म शुष्क हवाएँ', 'तना छेदक'] },
      ],
      spokenSummary: 'ये केवल अनुमान हैं। जायद मौसम में दोमट मिट्टी और बोरवेल पानी के लिए गर्मी की मूंग, खीरा या लौकी, और चारा मक्का देख सकते हैं।',
      disclaimer: 'ये डिफ़ॉल्ट खेत जानकारी के लिए केवल अनुमान हैं (कोई पक्की उपज या भाव नहीं)। लाइव विश्लेषण के लिए कोई भी जानकारी बदलें।',
    },
  },
  pa: {
    Rabi: {
      options: [
        { cropName: 'ਕਣਕ', waterNeed: 'medium', durationNote: '110–130 ਦਿਨ', reason: 'ਠੰਡੀ ਸਰਦੀ ਅਤੇ ਬੋਰਵੈੱਲ ਸਿੰਚਾਈ ਵਾਲੀ ਦੋਮਟ ਮਿੱਟੀ ਲਈ ਵਧੀਆ ਵਿਕਲਪ।', mainRisks: ['ਪੀਲੀ ਕੁੰਗੀ', 'ਗਰਮੀ ਦਾ ਦਬਾਅ'] },
        { cropName: 'ਸਰ੍ਹੋਂ', waterNeed: 'low', durationNote: '95–110 ਦਿਨ', reason: 'ਘੱਟ ਪਾਣੀ ਵਿੱਚ ਚੰਗਾ ਫ਼ਸਲ-ਚੱਕਰ ਵਿਕਲਪ।', mainRisks: ['ਚੇਪਾ ਕੀੜਾ', 'ਸਫ਼ੈਦ ਕੁੰਗੀ'] },
        { cropName: 'ਛੋਲੇ', waterNeed: 'low', durationNote: '100–115 ਦਿਨ', reason: 'ਦਾਲਾਂ ਵਾਲੀ ਫ਼ਸਲ ਜੋ ਮਿੱਟੀ ਦੀ ਉਪਜਾਊ ਸ਼ਕਤੀ ਵਧਾਉਂਦੀ ਹੈ।', mainRisks: ['ਉਖੇੜਾ ਰੋਗ', 'ਫਲੀ ਗੜੂੰਆ'] },
      ],
      spokenSummary: 'ਇਹ ਸਿਰਫ਼ ਅੰਦਾਜ਼ੇ ਹਨ। ਹਾੜ੍ਹੀ ਦੇ ਮੌਸਮ ਲਈ ਕਣਕ, ਸਰ੍ਹੋਂ ਅਤੇ ਛੋਲੇ ਚੰਗੇ ਵਿਕਲਪ ਹਨ।',
      disclaimer: 'ਇਹ ਡਿਫ਼ਾਲਟ ਖੇਤ ਵੇਰਵਿਆਂ ਲਈ ਸਿਰਫ਼ ਅੰਦਾਜ਼ੇ ਹਨ। ਲਾਈਵ ਸਲਾਹ ਲਈ ਕੋਈ ਵੀ ਜਾਣਕਾਰੀ ਬਦਲੋ।',
    },
    Kharif: {
      options: [
        { cropName: 'ਝੋਨਾ', waterNeed: 'high', durationNote: '115–135 ਦਿਨ', reason: 'ਮੌਨਸੂਨ ਅਤੇ ਬੋਰਵੈੱਲ ਪਾਣੀ ਨਾਲ ਦੋਮਟ ਮਿੱਟੀ ਵਿੱਚ ਢੁਕਵਾਂ।', mainRisks: ['ਝੁਲਸ ਰੋਗ', 'ਤਣਾ ਗੜੂੰਆ'] },
        { cropName: 'ਮੱਕੀ', waterNeed: 'medium', durationNote: '90–105 ਦਿਨ', reason: 'ਝੋਨੇ ਨਾਲੋਂ ਘੱਟ ਪਾਣੀ ਵਾਲਾ ਚੰਗਾ ਬਦਲ।', mainRisks: ['ਫਾਲ ਆਰਮੀਵਰਮ', 'ਪਾਣੀ ਖੜ੍ਹਨਾ'] },
        { cropName: 'ਮੂੰਗੀ', waterNeed: 'low', durationNote: '65–75 ਦਿਨ', reason: 'ਘੱਟ ਸਮੇਂ ਵਿੱਚ ਮਿੱਟੀ ਨੂੰ ਨਾਈਟ੍ਰੋਜਨ ਦਿੰਦੀ ਹੈ।', mainRisks: ['ਪੀਲਾ ਮੋਜ਼ੇਕ', 'ਪੱਕਣ ਵੇਲੇ ਭਾਰੀ ਮੀਂਹ'] },
      ],
      spokenSummary: 'ਇਹ ਸਿਰਫ਼ ਅੰਦਾਜ਼ੇ ਹਨ। ਸਾਉਣੀ ਲਈ ਝੋਨਾ, ਮੱਕੀ ਅਤੇ ਮੂੰਗੀ ਚੰਗੇ ਵਿਕਲਪ ਹਨ।',
      disclaimer: 'ਇਹ ਡਿਫ਼ਾਲਟ ਖੇਤ ਵੇਰਵਿਆਂ ਲਈ ਸਿਰਫ਼ ਅੰਦਾਜ਼ੇ ਹਨ। ਲਾਈਵ ਸਲਾਹ ਲਈ ਕੋਈ ਵੀ ਜਾਣਕਾਰੀ ਬਦਲੋ।',
    },
    Zaid: {
      options: [
        { cropName: 'ਗਰਮੀ ਦੀ ਮੂੰਗੀ', waterNeed: 'low', durationNote: '60–65 ਦਿਨ', reason: 'ਹਾੜ੍ਹੀ ਅਤੇ ਸਾਉਣੀ ਵਿਚਕਾਰ ਮਿੱਟੀ ਸੁਧਾਰਨ ਵਾਲੀ ਫ਼ਸਲ।', mainRisks: ['ਚਿੱਟੀ ਮੱਖੀ', 'ਗਰਮੀ ਦਾ ਅਸਰ'] },
        { cropName: 'ਖੀਰਾ / ਘੀਆ', waterNeed: 'medium', durationNote: '60–75 ਦਿਨ', reason: 'ਨਿਯਮਤ ਸਿੰਚਾਈ ਨਾਲ ਗਰਮ ਮੌਸਮ ਲਈ ਢੁਕਵਾਂ।', mainRisks: ['ਫਲ ਦੀ ਮੱਖੀ', 'ਚਿੱਟਾ ਰੋਗ'] },
        { cropName: 'ਚਾਰਾ ਮੱਕੀ', waterNeed: 'medium', durationNote: '65–80 ਦਿਨ', reason: 'ਗਰਮੀਆਂ ਵਿੱਚ ਟਿਕਾਊ ਅਤੇ ਲਾਭਦਾਇਕ ਵਿਕਲਪ।', mainRisks: ['ਗਰਮ ਹਵਾਵਾਂ', 'ਤਣਾ ਗੜੂੰਆ'] },
      ],
      spokenSummary: 'ਇਹ ਸਿਰਫ਼ ਅੰਦਾਜ਼ੇ ਹਨ। ਗਰਮੀ ਦੇ ਮੌਸਮ ਲਈ ਮੂੰਗੀ, ਖੀਰਾ ਜਾਂ ਘੀਆ ਅਤੇ ਚਾਰਾ ਮੱਕੀ ਦੇਖੋ।',
      disclaimer: 'ਇਹ ਡਿਫ਼ਾਲਟ ਖੇਤ ਵੇਰਵਿਆਂ ਲਈ ਸਿਰਫ਼ ਅੰਦਾਜ਼ੇ ਹਨ। ਲਾਈਵ ਸਲਾਹ ਲਈ ਕੋਈ ਵੀ ਜਾਣਕਾਰੀ ਬਦਲੋ।',
    },
  },
  bn: {
    Rabi: {
      options: [
        { cropName: 'গম', waterNeed: 'medium', durationNote: '১১০–১৩০ দিন', reason: 'শীতকালীন তাপমাত্রা ও সেচসহ দোআঁশ মাটির জন্য উপযুক্ত।', mainRisks: ['হলুদ মরিচা', 'দেরিতে গরম পড়া'] },
        { cropName: 'সরিষা', waterNeed: 'low', durationNote: '৯৫–১১০ দিন', reason: 'কম সেচে ভালো ফসল-চক্রের বিকল্প।', mainRisks: ['জাব পোকা', 'সাদা মরিচা'] },
        { cropName: 'ছোলা', waterNeed: 'low', durationNote: '১০০–১১৫ দিন', reason: 'ডাল ফসল যা মাটির নাইট্রোজেন বাড়াতে সাহায্য করে।', mainRisks: ['উইল্ট রোগ', 'ফল ছিদ্রকারী পোকা'] },
      ],
      spokenSummary: 'এগুলো কেবল অনুমান। রবি মৌসুমে গম, সরিষা ও ছোলা ভালো বিকল্প।',
      disclaimer: 'ডিফল্ট তথ্যের জন্য কেবল অনুমান। লাইভ বিশ্লেষণের জন্য যেকোনো তথ্য পরিবর্তন করুন।',
    },
    Kharif: {
      options: [
        { cropName: 'ধান', waterNeed: 'high', durationNote: '১১৫–১৩৫ দিন', reason: 'বর্ষা ও বোরওয়েল সেচ থাকলে দোআঁশ মাটিতে উপযুক্ত।', mainRisks: ['পাতা পোড়া রোগ', 'মাজরা পোকা'] },
        { cropName: 'ভুট্টা', waterNeed: 'medium', durationNote: '৯০–১০৫ দিন', reason: 'ধানের তুলনায় কম জলের বিকল্প।', mainRisks: ['ফল আর্মিওয়ার্ম', 'জলাবদ্ধতা'] },
        { cropName: 'মুগ ডাল', waterNeed: 'low', durationNote: '৬৫–৭৫ দিন', reason: 'স্বল্পমেয়াদি ডাল যা মাটির স্বাস্থ্য ভালো রাখে।', mainRisks: ['হলুদ মোজাইক', 'পাকার সময় ভারী বৃষ্টি'] },
      ],
      spokenSummary: 'এগুলো কেবল অনুমান। খরিফ মৌসুমে ধান, ভুট্টা ও মুগ ডাল ভাবতে পারেন।',
      disclaimer: 'ডিফল্ট তথ্যের জন্য কেবল অনুমান। লাইভ বিশ্লেষণের জন্য যেকোনো তথ্য পরিবর্তন করুন।',
    },
    Zaid: {
      options: [
        { cropName: 'গ্রীষ্মকালীন মুগ', waterNeed: 'low', durationNote: '৬০–৬৫ দিন', reason: 'রবি ও খরিফের মাঝে মাটি উর্বর রাখতে সহায়ক।', mainRisks: ['সাদা মাছি', 'তাপপ্রবাহ'] },
        { cropName: 'শসা / লাউ', waterNeed: 'medium', durationNote: '৬০–৭৫ দিন', reason: 'নিয়মিত সেচ ও মালচিংয়ের সাথে গ্রীষ্মে উপযুক্ত।', mainRisks: ['ফলের মাছি', 'পাউডারি মিলডিউ'] },
        { cropName: 'গো-খাদ্য ভুট্টা', waterNeed: 'medium', durationNote: '৬৫–৮০ দিন', reason: 'গরম আবহাওয়ায় নির্ভরযোগ্য বিকল্প।', mainRisks: ['গরম শুষ্ক বাতাস', 'মাজরা পোকা'] },
      ],
      spokenSummary: 'এগুলো কেবল অনুমান। গ্রীষ্মে মুগ, শসা বা লাউ ও ভুট্টা উপযুক্ত হতে পারে।',
      disclaimer: 'ডিফল্ট তথ্যের জন্য কেবল অনুমান। লাইভ বিশ্লেষণের জন্য যেকোনো তথ্য পরিবর্তন করুন।',
    },
  },
  mr: {
    Rabi: {
      options: [
        { cropName: 'गहू', waterNeed: 'medium', durationNote: '११०–१३० दिवस', reason: 'थंड हवामान आणि बोरवेल पाण्यासह गाळाच्या जमिनीसाठी योग्य.', mainRisks: ['तांबेरा रोग', 'उशिरा उष्णता'] },
        { cropName: 'मोहरी', waterNeed: 'low', durationNote: '९५–११० दिवस', reason: 'कमी पाण्यात चांगला पीक-फेरपालट पर्याय.', mainRisks: ['मावा किड', 'पांढरा तांबेरा'] },
        { cropName: 'हरभरा', waterNeed: 'low', durationNote: '१००–११५ दिवस', reason: 'डाळवर्गीय पीक जे जमिनीत नत्र वाढवण्यास मदत करते.', mainRisks: ['मर रोग', 'घाटे अळी'] },
      ],
      spokenSummary: 'हे फक्त अंदाज आहेत. रब्बी हंगामासाठी गहू, मोहरी आणि हरभरा हे चांगले पर्याय आहेत.',
      disclaimer: 'डिफॉल्ट माहितीसाठी फक्त अंदाज. थेट विश्लेषणासाठी कोणतीही माहिती बदला.',
    },
    Kharif: {
      options: [
        { cropName: 'भात', waterNeed: 'high', durationNote: '११५–१३५ दिवस', reason: 'पाऊस आणि बोरवेल सिंचन असल्यास गाळाच्या जमिनीत योग्य.', mainRisks: ['करपा रोग', 'खोडकीडा'] },
        { cropName: 'मका', waterNeed: 'medium', durationNote: '९०–१०५ दिवस', reason: 'भातापेक्षा कमी पाण्याचा चांगला पर्याय.', mainRisks: ['लष्करी अळी', 'पाणी साचणे'] },
        { cropName: 'मूग', waterNeed: 'low', durationNote: '६५–७५ दिवस', reason: 'कमी कालावधीचे पीक जे रब्बीपूर्वी जमीन सुधारते.', mainRisks: ['पिवळा मोझॅक', 'काढणीवेळी पाऊस'] },
      ],
      spokenSummary: 'हे फक्त अंदाज आहेत. खरीप हंगामासाठी भात, मका आणि मूग योग्य आहेत.',
      disclaimer: 'डिफॉल्ट माहितीसाठी फक्त अंदाज. थेट विश्लेषणासाठी कोणतीही माहिती बदला.',
    },
    Zaid: {
      options: [
        { cropName: 'उन्हाळी मूग', waterNeed: 'low', durationNote: '६०–६५ दिवस', reason: 'रब्बी व खरिपामध्ये जमिनीचा पोत सुधारणारे पीक.', mainRisks: ['पांढरी माशी', 'उष्णतेचा ताण'] },
        { cropName: 'काकडी / दुधी भोपळा', waterNeed: 'medium', durationNote: '६०–७५ दिवस', reason: 'नियमित पाण्यावर उन्हाळ्यात चांगला पर्याय.', mainRisks: ['फळमाशी', 'भुरी रोग'] },
        { cropName: 'चारा मका / ज्वारी', waterNeed: 'medium', durationNote: '६५–८० दिवस', reason: 'उष्ण हवामानात टिकाऊ पर्याय.', mainRisks: ['गरम वारे', 'खोडकीडा'] },
      ],
      spokenSummary: 'हे फक्त अंदाज आहेत. उन्हाळी हंगामासाठी मूग, काकडी किंवा भोपळा आणि चारा मका निवडू शकता.',
      disclaimer: 'डिफॉल्ट माहितीसाठी फक्त अंदाज. थेट विश्लेषणासाठी कोणतीही माहिती बदला.',
    },
  },
  gu: {
    Rabi: {
      options: [
        { cropName: 'ઘઉં', waterNeed: 'medium', durationNote: '૧૧૦–૧૩૦ દિવસ', reason: 'ઠંડા શિયાળા અને બોરવેલ સિંચાઈવાળી ગોરાડુ જમીન માટે યોગ્ય.', mainRisks: ['પીળો ગેરુ', 'પાછોતરી ગરમી'] },
        { cropName: 'રાઈ', waterNeed: 'low', durationNote: '૯૫–૧૧૦ દિવસ', reason: 'ઓછા પાણીમાં સારો પાક-ફેરબદલી વિકલ્પ.', mainRisks: ['મોલોમશી', 'સફેદ ગેરુ'] },
        { cropName: 'ચણા', waterNeed: 'low', durationNote: '૧૦૦–૧૧૫ દિવસ', reason: 'કઠોળ પાક જે જમીનમાં નાઇટ્રોજન વધારે છે.', mainRisks: ['સુકારો', 'પોપટા કોરી ખાનાર ઈયળ'] },
      ],
      spokenSummary: 'આ માત્ર અંદાજો છે. રવિ સીઝન માટે ઘઉં, રાઈ અને ચણા સારા વિકલ્પો છે.',
      disclaimer: 'ડિફોલ્ટ માહિતી માટે માત્ર અંદાજ. લાઇવ વિશ્લેષણ માટે કોઈપણ માહિતી બદલો.',
    },
    Kharif: {
      options: [
        { cropName: 'ડાંગર', waterNeed: 'high', durationNote: '૧૧૫–૧૩૫ દિવસ', reason: 'વરસાદ અને બોરવેલ પાણી સાથે ગોરાડુ જમીનમાં યોગ્ય.', mainRisks: ['જીવાણુ સુકારો', 'ગાભમારાની ઈયળ'] },
        { cropName: 'મકાઈ', waterNeed: 'medium', durationNote: '૯૦–૧૦૫ દિવસ', reason: 'ડાંગર કરતાં ઓછા પાણીનો સારો વિકલ્પ.', mainRisks: ['ફોલ આર્મીવર્મ', 'પાણી ભરાવવું'] },
        { cropName: 'મગ', waterNeed: 'low', durationNote: '૬૫–૭૫ દિવસ', reason: 'ટૂંકા ગાળાનો પાક જે જમીનની ફળદ્રુપતા વધારે છે.', mainRisks: ['પીળો પચરંગિયો', 'લણણી વખતે વરસાદ'] },
      ],
      spokenSummary: 'આ માત્ર અંદાજો છે. ખરીફ સીઝન માટે ડાંગર, મકાઈ અને મગ વિચારી શકો.',
      disclaimer: 'ડિફોલ્ટ માહિતી માટે માત્ર અંદાજ. લાઇવ વિશ્લેષણ માટે કોઈપણ માહિતી બદલો.',
    },
    Zaid: {
      options: [
        { cropName: 'ઉનાળુ મગ', waterNeed: 'low', durationNote: '૬૦–૬૫ દિવસ', reason: 'રવિ અને ખરીફ વચ્ચે જમીન સુધારવા માટે યોગ્ય.', mainRisks: ['સફેદ માખી', 'ગરમીનો તાણ'] },
        { cropName: 'કાકડી / દૂધી', waterNeed: 'medium', durationNote: '૬૦–૭૫ દિવસ', reason: 'નિયમિત પાણી સાથે ઉનાળામાં યોગ્ય વિકલ્પ.', mainRisks: ['ફળમાખી', 'ભૂકી છારો'] },
        { cropName: 'ચારા મકાઈ / જુવાર', waterNeed: 'medium', durationNote: '૬૫–૮૦ દિવસ', reason: 'ગરમ ઋતુમાં ટકાઉ વિકલ્પ.', mainRisks: ['ગરમ પવન', 'ગાભમારાની ઈયળ'] },
      ],
      spokenSummary: 'આ માત્ર અંદાજો છે. ઉનાળુ સીઝન માટે મગ, કાકડી કે દૂધી અને ચારા મકાઈ જોઈ શકો.',
      disclaimer: 'ડિફોલ્ટ માહિતી માટે માત્ર અંદાજ. લાઇવ વિશ્લેષણ માટે કોઈપણ માહિતી બદલો.',
    },
  },
  ta: {
    Rabi: {
      options: [
        { cropName: 'கோதுமை', waterNeed: 'medium', durationNote: '110–130 நாட்கள்', reason: 'குளிர்ந்த பருவநிலை மற்றும் ஆழ்துளை கிணற்று நீர்ப்பாசனத்திற்கு ஏற்றது.', mainRisks: ['மஞ்சள் துரு நோய்', 'பிற்பகுதி வெப்ப அழுத்தம்'] },
        { cropName: 'கடுகு', waterNeed: 'low', durationNote: '95–110 நாட்கள்', reason: 'குறைந்த நீரில் நல்ல பயிர் சுழற்சி விருப்பம்.', mainRisks: ['அசுவினி பூச்சி', 'வெள்ளை துரு நோய்'] },
        { cropName: 'கொண்டைக்கடலை', waterNeed: 'low', durationNote: '100–115 நாட்கள்', reason: 'மண்ணில் தழைச்சத்தை இயற்கையாக சேர்க்கும் பயறு வகை.', mainRisks: ['வாடல் நோய்', 'காய்ப்புழு'] },
      ],
      spokenSummary: 'இவை மதிப்பீடுகள் மட்டுமே. ரபி பருவத்திற்கு கோதுமை, கடுகு மற்றும் கொண்டைக்கடலை நல்ல விருப்பங்கள்.',
      disclaimer: 'இயல்புநிலை விவரங்களுக்கான மதிப்பீடுகள் மட்டுமே. நேரடி ஆய்வுக்கு எந்த தகவலையும் மாற்றவும்.',
    },
    Kharif: {
      options: [
        { cropName: 'நெல்', waterNeed: 'high', durationNote: '115–135 நாட்கள்', reason: 'பருவமழை மற்றும் கிணற்று நீர் வசதி உள்ள வண்டல் மண்ணிற்கு ஏற்றது.', mainRisks: ['பாக்டீரியா இலை கருகல்', 'தண்டு துளைப்பான்'] },
        { cropName: 'மக்காச்சோளம்', waterNeed: 'medium', durationNote: '90–105 நாட்கள்', reason: 'நெல்லுக்கு பதிலாக குறைந்த நீர் தேவைப்படும் பயிர்.', mainRisks: ['படைப்புழு', 'நீர் தேங்குதல்'] },
        { cropName: 'பாசிப்பயறு', waterNeed: 'low', durationNote: '65–75 நாட்கள்', reason: 'குறுகிய காலப் பயிர்; மண் வளத்தை மேம்படுத்தும்.', mainRisks: ['மஞ்சள் தேமல் நோய்', 'அறுவடை நேர மழை'] },
      ],
      spokenSummary: 'இவை மதிப்பீடுகள் மட்டுமே. காரீஃப் பருவத்திற்கு நெல், மக்காச்சோளம், பாசிப்பயறு ஏற்றவை.',
      disclaimer: 'இயல்புநிலை விவரங்களுக்கான மதிப்பீடுகள் மட்டுமே. நேரடி ஆய்வுக்கு எந்த தகவலையும் மாற்றவும்.',
    },
    Zaid: {
      options: [
        { cropName: 'கோடை பாசிப்பயறு', waterNeed: 'low', durationNote: '60–65 நாட்கள்', reason: 'இரு பருவங்களுக்கு இடையே மண்ணை வளப்படுத்தும் பயிர்.', mainRisks: ['வெள்ளை ஈ', 'வெப்ப அழுத்தம்'] },
        { cropName: 'வெள்ளரி / சுரைக்காய்', waterNeed: 'medium', durationNote: '60–75 நாட்கள்', reason: 'தொடர் நீர்ப்பாசனத்துடன் கோடைக்கு ஏற்றது.', mainRisks: ['பழ ஈ', 'சாம்பல் நோய்'] },
        { cropName: 'தீவன மக்காச்சோளம்', waterNeed: 'medium', durationNote: '65–80 நாட்கள்', reason: 'வெப்பமான காலநிலைக்கு தாங்கும் விருப்பம்.', mainRisks: ['வறண்ட காற்று', 'தண்டு துளைப்பான்'] },
      ],
      spokenSummary: 'இவை மதிப்பீடுகள் மட்டுமே. கோடைப் பருவத்திற்கு பாசிப்பயறு, வெள்ளரி மற்றும் தீவன மக்காச்சோளம் பார்க்கலாம்.',
      disclaimer: 'இயல்புநிலை விவரங்களுக்கான மதிப்பீடுகள் மட்டுமே. நேரடி ஆய்வுக்கு எந்த தகவலையும் மாற்றவும்.',
    },
  },
  te: {
    Rabi: {
      options: [
        { cropName: 'గోధుమ', waterNeed: 'medium', durationNote: '110–130 రోజులు', reason: 'చల్లని శీతాకాలం మరియు బోర్‌వెల్ నీటి వసతి ఉన్న నేలకు అనుకూలం.', mainRisks: ['పసుపు తుప్పు తెగులు', 'వేసవి ఉష్ణ ఒత్తిడి'] },
        { cropName: 'ఆవాలు', waterNeed: 'low', durationNote: '95–110 రోజులు', reason: 'తక్కువ నీటితో మంచి పంట మార్పిడి ఎంపిక.', mainRisks: ['పేనుబంక', 'తెల్ల తుప్పు తెగులు'] },
        { cropName: 'శనగ', waterNeed: 'low', durationNote: '100–115 రోజులు', reason: 'నేలలో నత్రజనిని పెంచే పప్పుధాన్య పంట.', mainRisks: ['ఎండు తెగులు', 'కాయ తొలుచు పురుగు'] },
      ],
      spokenSummary: 'ఇవి అంచనాలు మాత్రమే. రబీ సీజన్‌కు గోధుమ, ఆవాలు మరియు శనగ మంచి ఎంపికలు.',
      disclaimer: 'డిఫాల్ట్ వివరాలకు అంచనాలు మాత్రమే. లైవ్ విశ్లేషణ కోసం ఏదైనా వివరం మార్చండి.',
    },
    Kharif: {
      options: [
        { cropName: 'వరి', waterNeed: 'high', durationNote: '115–135 రోజులు', reason: 'వర్షం మరియు బోర్‌వెల్ నీరు ఉన్న నేలకు అనుకూలం.', mainRisks: ['బాక్టీరియా ఆకు ఎండు', 'కాండం తొలుచు పురుగు'] },
        { cropName: 'మొక్కజొన్న', waterNeed: 'medium', durationNote: '90–105 రోజులు', reason: 'వరి కంటే తక్కువ నీరు అవసరమయ్యే మంచి ప్రత్యామ్నాయం.', mainRisks: ['కత్తెర పురుగు', 'నీరు నిలవడం'] },
        { cropName: 'పెసలు', waterNeed: 'low', durationNote: '65–75 రోజులు', reason: 'తక్కువ కాలపు పంట; నేల సారాన్ని మెరుగుపరుస్తుంది.', mainRisks: ['పసుపు మొజాయిక్', 'కోత సమయంలో వర్షం'] },
      ],
      spokenSummary: 'ఇవి అంచనాలు మాత్రమే. ఖరీఫ్ సీజన్‌కు వరి, మొక్కజొన్న మరియు పెసలు పరిగణించవచ్చు.',
      disclaimer: 'డిఫాల్ట్ వివరాలకు అంచనాలు మాత్రమే. లైవ్ విశ్లేషణ కోసం ఏదైనా వివరం మార్చండి.',
    },
    Zaid: {
      options: [
        { cropName: 'వేసవి పెసలు', waterNeed: 'low', durationNote: '60–65 రోజులు', reason: 'రబీ, ఖరీఫ్ మధ్య నేల ఆరోగ్యాన్ని పెంచే పంట.', mainRisks: ['తెల్ల దోమ', 'వేడి ఒత్తిడి'] },
        { cropName: 'దోస / సొరకాయ', waterNeed: 'medium', durationNote: '60–75 రోజులు', reason: 'నిరంతర నీటిపారుదలతో వేసవికి అనుకూలం.', mainRisks: ['పండు ఈగ', 'బూడిద తెగులు'] },
        { cropName: 'పశుగ్రాస మొక్కజొన్న', waterNeed: 'medium', durationNote: '65–80 రోజులు', reason: 'వేడి వాతావరణాన్ని తట్టుకునే ఎంపిక.', mainRisks: ['వేడి గాలులు', 'కాండం తొలుచు పురుగు'] },
      ],
      spokenSummary: 'ఇవి అంచనాలు మాత్రమే. వేసవి సీజన్‌కు పెసలు, దోస మరియు పశుగ్రాస మొక్కజొన్న చూడవచ్చు.',
      disclaimer: 'డిఫాల్ట్ వివరాలకు అంచనాలు మాత్రమే. లైవ్ విశ్లేషణ కోసం ఏదైనా వివరం మార్చండి.',
    },
  },
  kn: {
    Rabi: {
      options: [
        { cropName: 'ಗೋಧಿ', waterNeed: 'medium', durationNote: '110–130 ದಿನಗಳು', reason: 'ತಂಪಾದ ಚಳಿಗಾಲ ಮತ್ತು ಬೋರ್‌ವೆಲ್ ನೀರಾವರಿ ಇರುವ ಮಣ್ಣಿಗೆ ಸೂಕ್ತ.', mainRisks: ['ಹಳದಿ ತುಕ್ಕು ರೋಗ', 'ಬಿಸಿಲಿನ ಒತ್ತಡ'] },
        { cropName: 'ಸಾಸಿವೆ', waterNeed: 'low', durationNote: '95–110 ದಿನಗಳು', reason: 'ಕಡಿಮೆ ನೀರಿನಲ್ಲಿ ಉತ್ತಮ ಬೆಳೆ ಪರಿವರ್ತನೆ ಆಯ್ಕೆ.', mainRisks: ['ಹೇನು ಬಾಧೆ', 'ಬಿಳಿ ತುಕ್ಕು ರೋಗ'] },
        { cropName: 'ಕಡಲೆ', waterNeed: 'low', durationNote: '100–115 ದಿನಗಳು', reason: 'ಮಣ್ಣಿನಲ್ಲಿ ಸಾರಜನಕ ಹೆಚ್ಚಿಸುವ ದ್ವಿದಳ ಧಾನ್ಯ.', mainRisks: ['ಸೊರಗು ರೋಗ', 'ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು'] },
      ],
      spokenSummary: 'ಇವು ಅಂದಾಜುಗಳು ಮಾತ್ರ. ರಬಿ ಹಂಗಾಮಿಗೆ ಗೋಧಿ, ಸಾಸಿವೆ ಮತ್ತು ಕಡಲೆ ಉತ್ತಮ ಆಯ್ಕೆಗಳು.',
      disclaimer: 'ಡಿಫಾಲ್ಟ್ ವಿವರಗಳಿಗೆ ಅಂದಾಜು ಮಾತ್ರ. ಲೈವ್ ವಿಶ್ಲೇಷಣೆಗಾಗಿ ಯಾವುದೇ ಮಾಹಿತಿ ಬದಲಾಯಿಸಿ.',
    },
    Kharif: {
      options: [
        { cropName: 'ಭತ್ತ', waterNeed: 'high', durationNote: '115–135 ದಿನಗಳು', reason: 'ಮಳೆ ಮತ್ತು ಬೋರ್‌ವೆಲ್ ನೀರಾವರಿ ಇರುವ ಮಣ್ಣಿಗೆ ಸೂಕ್ತ.', mainRisks: ['ಬ್ಯಾಕ್ಟೀರಿಯಾ ಎಲೆ ಒಣಗು', 'ಕಾಂಡ ಕೊರೆಯುವ ಹುಳು'] },
        { cropName: 'ಮೆಕ್ಕೆಜೋಳ', waterNeed: 'medium', durationNote: '90–105 ದಿನಗಳು', reason: 'ಭತ್ತಕ್ಕಿಂತ ಕಡಿಮೆ ನೀರಿನ ಉತ್ತಮ ಪರ್ಯಾಯ.', mainRisks: ['ಫಾಲ್ ಆರ್ಮಿವರ್ಮ್', 'ನೀರು ನಿಲ್ಲುವುದು'] },
        { cropName: 'ಹೆಸರುಕಾಳು', waterNeed: 'low', durationNote: '65–75 ದಿನಗಳು', reason: 'ಕಡಿಮೆ ಅವಧಿಯ ಬೆಳೆ; ಮಣ್ಣಿನ ಫಲವತ್ತತೆ ಹೆಚ್ಚಿಸುತ್ತದೆ.', mainRisks: ['ಹಳದಿ ಮೊಸಾಯಿಕ್', 'ಕೊಯ್ಲು ವೇಳೆ ಮಳೆ'] },
      ],
      spokenSummary: 'ಇವು ಅಂದಾಜುಗಳು ಮಾತ್ರ. ಖರೀಫ್ ಹಂಗಾಮಿಗೆ ಭತ್ತ, ಮೆಕ್ಕೆಜೋಳ ಮತ್ತು ಹೆಸರುಕಾಳು ಸೂಕ್ತ.',
      disclaimer: 'ಡಿಫಾಲ್ಟ್ ವಿವರಗಳಿಗೆ ಅಂದಾಜು ಮಾತ್ರ. ಲೈವ್ ವಿಶ್ಲೇಷಣೆಗಾಗಿ ಯಾವುದೇ ಮಾಹಿತಿ ಬದಲಾಯಿಸಿ.',
    },
    Zaid: {
      options: [
        { cropName: 'ಬೇಸಿಗೆ ಹೆಸರುಕಾಳು', waterNeed: 'low', durationNote: '60–65 ದಿನಗಳು', reason: 'ಎರಡು ಹಂಗಾಮುಗಳ ನಡುವೆ ಮಣ್ಣಿನ ಗುಣಮಟ್ಟ ಸುಧಾರಿಸುತ್ತದೆ.', mainRisks: ['ಬಿಳಿ ನೊಣ', 'ಬಿಸಿಲಿನ ಒತ್ತಡ'] },
        { cropName: 'ಸೌತೆಕಾಯಿ / ಸೋರೆಕಾಯಿ', waterNeed: 'medium', durationNote: '60–75 ದಿನಗಳು', reason: 'ನಿಯಮಿತ ನೀರಾವರಿಯೊಂದಿಗೆ ಬೇಸಿಗೆಗೆ ಸೂಕ್ತ.', mainRisks: ['ಹಣ್ಣಿನ ನೊಣ', 'ಬೂದಿ ರೋಗ'] },
        { cropName: 'ಮೇವು ಮೆಕ್ಕೆಜೋಳ', waterNeed: 'medium', durationNote: '65–80 ದಿನಗಳು', reason: 'ಬಿಸಿ ಹವಾಮಾನದಲ್ಲಿ ತಾಳಿಕೊಳ್ಳುವ ಆಯ್ಕೆ.', mainRisks: ['ಒಣ ಗಾಳಿ', 'ಕಾಂಡ ಕೊರೆಯುವ ಹುಳು'] },
      ],
      spokenSummary: 'ಇವು ಅಂದಾಜುಗಳು ಮಾತ್ರ. ಬೇಸಿಗೆಗೆ ಹೆಸರುಕಾಳು, ಸೌತೆಕಾಯಿ ಮತ್ತು ಮೇವು ಮೆಕ್ಕೆಜೋಳ ನೋಡಬಹುದು.',
      disclaimer: 'ಡಿಫಾಲ್ಟ್ ವಿವರಗಳಿಗೆ ಅಂದಾಜು ಮಾತ್ರ. ಲೈವ್ ವಿಶ್ಲೇಷಣೆಗಾಗಿ ಯಾವುದೇ ಮಾಹಿತಿ ಬದಲಾಯಿಸಿ.',
    },
  },
  ml: {
    Rabi: {
      options: [
        { cropName: 'ഗോതമ്പ്', waterNeed: 'medium', durationNote: '110–130 ദിവസം', reason: 'തണുത്ത കാലാവസ്ഥയും കുഴൽക്കിണർ ജലസേചനവുമുള്ള മണ്ണിന് അനുയോജ്യം.', mainRisks: ['മഞ്ഞ തുരുമ്പ് രോഗം', 'ചൂടിന്റെ സമ്മർദ്ദം'] },
        { cropName: 'കടുക്', waterNeed: 'low', durationNote: '95–110 ദിവസം', reason: 'കുറഞ്ഞ വെള്ളത്തിൽ നല്ല വിളപരിക്രമണ മാർഗം.', mainRisks: ['മുഞ്ഞ ആക്രമണം', 'വെള്ള തുരുമ്പ്'] },
        { cropName: 'കടല', waterNeed: 'low', durationNote: '100–115 ദിവസം', reason: 'മണ്ണിൽ നൈട്രജൻ വർദ്ധിപ്പിക്കുന്ന പയർവർഗ്ഗ വിള.', mainRisks: ['വാട്ട രോഗം', 'കായ്തുരപ്പൻ'] },
      ],
      spokenSummary: 'ഇവ ഏകദേശ കണക്കുകൾ മാത്രമാണ്. റബി സീസണിൽ ഗോതമ്പ്, കടുക്, കടല എന്നിവ നല്ല മാർഗങ്ങളാണ്.',
      disclaimer: 'ഡിഫോൾട്ട് വിവരങ്ങൾക്കുള്ള ഏകദേശ നിർദ്ദേശങ്ങൾ മാത്രം. തത്സമയ വിശകലനത്തിനായി വിവരങ്ങൾ മാറ്റുക.',
    },
    Kharif: {
      options: [
        { cropName: 'നെല്ല്', waterNeed: 'high', durationNote: '115–135 ദിവസം', reason: 'മഴയും ജലസേചനവും ഉള്ള എക്കൽ മണ്ണിന് അനുയോജ്യം.', mainRisks: ['ഇലകരിച്ചിൽ രോഗം', 'തണ്ടുതുരപ്പൻ'] },
        { cropName: 'ചോളം', waterNeed: 'medium', durationNote: '90–105 ദിവസം', reason: 'നെല്ലിനേക്കാൾ കുറഞ്ഞ വെള്ളം മതിയാകുന്ന നല്ല പകരം വിള.', mainRisks: ['ഫാൾ ആർമിവേം', 'വെള്ളക്കെട്ട്'] },
        { cropName: 'ചെറുപയർ', waterNeed: 'low', durationNote: '65–75 ദിവസം', reason: 'മണ്ണിന്റെ ഫലഭൂയിഷ്ഠത മെച്ചപ്പെടുത്തുന്ന ഹ്രസ്വകാല വിള.', mainRisks: ['മഞ്ഞ മൊസൈക്', 'വിളവെടുപ്പ് സമയത്തെ മഴ'] },
      ],
      spokenSummary: 'ഇവ ഏകദേശ കണക്കുകൾ മാത്രമാണ്. ഖരീഫ് സീസണിൽ നെല്ല്, ചോളം, ചെറുപയർ എന്നിവ പരിഗണിക്കാം.',
      disclaimer: 'ഡിഫോൾട്ട് വിവരങ്ങൾക്കുള്ള ഏകദേശ നിർദ്ദേശങ്ങൾ മാത്രം. തത്സമയ വിശകലനത്തിനായി വിവരങ്ങൾ മാറ്റുക.',
    },
    Zaid: {
      options: [
        { cropName: 'വേനൽ ചെറുപയർ', waterNeed: 'low', durationNote: '60–65 ദിവസം', reason: 'ഇരു വിളകൾക്കിടയിൽ മണ്ണ് സമ്പുഷ്ടമാക്കുന്നു.', mainRisks: ['വെള്ളീച്ച', 'ചൂടിന്റെ സമ്മർദ്ദം'] },
        { cropName: 'വെള്ളരി / ചുരയ്ക്ക', waterNeed: 'medium', durationNote: '60–75 ദിവസം', reason: 'കൃത്യമായ നനയോടെ വേനൽക്കാലത്തിന് അനുയോജ്യം.', mainRisks: ['കായീച്ച', 'ചൂർണ്ണരോഗം'] },
        { cropName: 'തീറ്റചോളം', waterNeed: 'medium', durationNote: '65–80 ദിവസം', reason: 'ചൂട് കാലാവസ്ഥയെ അതിജീവിക്കുന്ന വിള.', mainRisks: ['വരണ്ട കാറ്റ്', 'തണ്ടുതുരപ്പൻ'] },
      ],
      spokenSummary: 'ഇവ ഏകദേശ കണക്കുകൾ മാത്രമാണ്. വേനൽക്കാലത്ത് ചെറുപയർ, വെള്ളരി, തീറ്റചോളം എന്നിവ നോക്കാം.',
      disclaimer: 'ഡിഫോൾട്ട് വിവരങ്ങൾക്കുള്ള ഏകദേശ നിർദ്ദേശങ്ങൾ മാത്രം. തത്സമയ വിശകലനത്തിനായി വിവരങ്ങൾ മാറ്റുക.',
    },
  },
  or: {
    Rabi: {
      options: [
        { cropName: 'ଗହମ', waterNeed: 'medium', durationNote: '୧୧୦–୧୩୦ ଦିନ', reason: 'ଶୀତଳ ପାଗ ଓ ବୋରୱେଲ ଜଳସେଚନ ଥିବା ଦୋଆଁଶ ମାଟି ପାଇଁ ଉପଯୁକ୍ତ।', mainRisks: ['ହଳଦିଆ କଳଙ୍କି', 'ଗରମ ଚାପ'] },
        { cropName: 'ସୋରିଷ', waterNeed: 'low', durationNote: '୯୫–୧୧୦ ଦିନ', reason: 'କମ ପାଣିରେ ଭଲ ଫସଲ ଚକ୍ର ବିକଳ୍ପ।', mainRisks: ['ଜଉ ପୋକ', 'ଧଳା କଳଙ୍କି'] },
        { cropName: 'ବୁଟ', waterNeed: 'low', durationNote: '୧୦୦–୧୧୫ ଦିନ', reason: 'ମାଟିରେ ନାଇଟ୍ରୋଜେନ ବଢ଼ାଉଥିବା ଡାଲି ଜାତୀୟ ଫସଲ।', mainRisks: ['ମରୁଡ଼ି ରୋଗ', 'ଛୁଇଁ ବିନ୍ଧା ପୋକ'] },
      ],
      spokenSummary: 'ଏଗୁଡ଼ିକ କେବଳ ଅନୁମାନ। ରବି ଋତୁରେ ଗହମ, ସୋରିଷ ଓ ବୁଟ ଭଲ ବିକଳ୍ପ।',
      disclaimer: 'ଡିଫଲ୍ଟ ତଥ୍ୟ ପାଇଁ କେବଳ ଅନୁମାନ। ଲାଇଭ ବିଶ୍ଳେଷଣ ପାଇଁ ଯେକୌଣସି ତଥ୍ୟ ବଦଳାନ୍ତୁ।',
    },
    Kharif: {
      options: [
        { cropName: 'ଧାନ', waterNeed: 'high', durationNote: '୧୧୫–୧୩୫ ଦିନ', reason: 'ବର୍ଷା ଓ ଜଳସେଚନ ଥିବା ଦୋଆଁଶ ମାଟି ପାଇଁ ଉପଯୁକ୍ତ।', mainRisks: ['ପତ୍ର ପୋଡ଼ା ରୋଗ', 'କାଣ୍ଡ ବିନ୍ଧା ପୋକ'] },
        { cropName: 'ମକା', waterNeed: 'medium', durationNote: '୯୦–୧୦୫ ଦିନ', reason: 'ଧାନ ଅପେକ୍ଷା କମ ପାଣି ଦରକାର ହେଉଥିବା ବିକଳ୍ପ।', mainRisks: ['ଫଲ୍ ଆର୍ମିୱର୍ମ', 'ଜଳବନ୍ଦୀ'] },
        { cropName: 'ମୁଗ', waterNeed: 'low', durationNote: '୬୫–୭୫ ଦିନ', reason: 'ସ୍ୱଳ୍ପ ସମୟର ଡାଲି ଫସଲ ଯାହା ମାଟି ସୁଧାରେ।', mainRisks: ['ହଳଦିଆ ମୋଜାଇକ', 'ଅମଳ ସମୟରେ ବର୍ଷା'] },
      ],
      spokenSummary: 'ଏଗୁଡ଼ିକ କେବଳ ଅନୁମାନ। ଖରିଫ ପାଇଁ ଧାନ, ମକା ଓ ମୁଗ ଭାବିପାରିବେ।',
      disclaimer: 'ଡିଫଲ୍ଟ ତଥ୍ୟ ପାଇଁ କେବଳ ଅନୁମାନ। ଲାଇଭ ବିଶ୍ଳେଷଣ ପାଇଁ ଯେକୌଣସି ତଥ୍ୟ ବଦଳାନ୍ତୁ।',
    },
    Zaid: {
      options: [
        { cropName: 'ଖରା ମୁଗ', waterNeed: 'low', durationNote: '୬୦–୬୫ ଦିନ', reason: 'ରବି ଓ ଖରିଫ ମଧ୍ୟରେ ମାଟିର ଉର୍ବରତା ବଢ଼ାଏ।', mainRisks: ['ଧଳା ମାଛି', 'ଖରା ଚାପ'] },
        { cropName: 'କାକୁଡ଼ି / ଲାଉ', waterNeed: 'medium', durationNote: '୬୦–୭୫ ଦିନ', reason: 'ନିୟମିତ ଜଳସେଚନ ସହିତ ଖରାଦିନେ ଉପଯୁକ୍ତ।', mainRisks: ['ଫଳ ମାଛି', 'ପାଉଁଶିଆ ରୋଗ'] },
        { cropName: 'ଗୋ-ଖାଦ୍ୟ ମକା', waterNeed: 'medium', durationNote: '୬୫–୮୦ ଦିନ', reason: 'ଗରମ ପାଗରେ ସହିବା ଯୋଗ୍ୟ ବିକଳ୍ପ।', mainRisks: ['ଗରମ ପବନ', 'କାଣ୍ଡ ବିନ୍ଧା'] },
      ],
      spokenSummary: 'ଏଗୁଡ଼ିକ କେବଳ ଅନୁମାନ। ଖରାଦିନେ ମୁଗ, କାକୁଡ଼ି ଓ ଗୋ-ଖାଦ୍ୟ ମକା ଦେଖିପାରିବେ।',
      disclaimer: 'ଡିଫଲ୍ଟ ତଥ୍ୟ ପାଇଁ କେବଳ ଅନୁମାନ। ଲାଇଭ ବିଶ୍ଳେଷଣ ପାଇଁ ଯେକୌଣସି ତଥ୍ୟ ବଦଳାନ୍ତୁ।',
    },
  },
  ur: {
    Rabi: {
      options: [
        { cropName: 'گندم', waterNeed: 'medium', durationNote: '110–130 دن', reason: 'سرد موسم اور بورویل آبپاشی والی میرا زمین کے لیے موزوں۔', mainRisks: ['پیلا زنگ', 'گرمی کا دباؤ'] },
        { cropName: 'سرسوں', waterNeed: 'low', durationNote: '95–110 دن', reason: 'کم پانی میں بہتر فصل گردش کا انتخاب۔', mainRisks: ['تیلا کیڑا', 'سفید زنگ'] },
        { cropName: 'چنا', waterNeed: 'low', durationNote: '100–115 دن', reason: 'دال کی فصل جو زمین میں نائٹروجن بڑھانے میں مدد دیتی ہے۔', mainRisks: ['اکھیڑا بیماری', 'پھلی سنڈی'] },
      ],
      spokenSummary: 'یہ صرف اندازے ہیں۔ ربیع کے موسم میں گندم، سرسوں اور چنا اچھے انتخاب ہیں۔',
      disclaimer: 'پہلے سے درج تفصیلات کے لیے صرف اندازے۔ لائیو تجزیے کے لیے کوئی بھی خانہ بدلیں۔',
    },
    Kharif: {
      options: [
        { cropName: 'دھان', waterNeed: 'high', durationNote: '115–135 دن', reason: 'بارش اور بورویل پانی کے ساتھ میرا زمین میں موزوں۔', mainRisks: ['بیکٹیریل جھلسا', 'تنا کی سنڈی'] },
        { cropName: 'مکئی', waterNeed: 'medium', durationNote: '90–105 دن', reason: 'دھان کے مقابلے کم پانی والا متبادل۔', mainRisks: ['فال آرمی ورم', 'پانی جمع ہونا'] },
        { cropName: 'مونگ', waterNeed: 'low', durationNote: '65–75 دن', reason: 'کم مدت کی فصل جو زمین کی زرخیزی بڑھاتی ہے۔', mainRisks: ['پیلا موزیک', 'کٹائی پر بارش'] },
      ],
      spokenSummary: 'یہ صرف اندازے ہیں۔ خریف میں دھان، مکئی اور مونگ بہتر انتخاب ہیں۔',
      disclaimer: 'پہلے سے درج تفصیلات کے لیے صرف اندازے۔ لائیو تجزیے کے لیے کوئی بھی خانہ بدلیں۔',
    },
    Zaid: {
      options: [
        { cropName: 'گرمی کی مونگ', waterNeed: 'low', durationNote: '60–65 دن', reason: 'ربیع اور خریف کے درمیان زمین بہتر بنانے والی فصل۔', mainRisks: ['سفید مکھی', 'گرمی کا اثر'] },
        { cropName: 'کھیرا / لوکی', waterNeed: 'medium', durationNote: '60–75 دن', reason: 'باقاعدہ آبپاشی کے ساتھ گرمیوں میں موزوں۔', mainRisks: ['پھل کی مکھی', 'سفید پھپھوندی'] },
        { cropName: 'چارہ مکئی', waterNeed: 'medium', durationNote: '65–80 دن', reason: 'گرم موسم میں پائیدار انتخاب۔', mainRisks: ['گرم ہوائیں', 'تنا کی سنڈی'] },
      ],
      spokenSummary: 'یہ صرف اندازے ہیں۔ گرمیوں میں مونگ، کھیرا یا لوکی اور چارہ مکئی دیکھ سکتے ہیں۔',
      disclaimer: 'پہلے سے درج تفصیلات کے لیے صرف اندازے۔ لائیو تجزیے کے لیے کوئی بھی خانہ بدلیں۔',
    },
  },
  as: {
    Rabi: {
      options: [
        { cropName: 'ঘেঁহু', waterNeed: 'medium', durationNote: '১১০–১৩০ দিন', reason: 'শীতকালীন বতৰ আৰু জলসিঞ্চন থকা দোৱঁনীয়া মাটিৰ বাবে উপযোগী।', mainRisks: ['হালধীয়া মামৰ', 'গৰমৰ চাপ'] },
        { cropName: 'সৰিয়হ', waterNeed: 'low', durationNote: '৯৫–১১০ দিন', reason: 'কম পানীত ভাল শস্য-চক্ৰৰ বিকল্প।', mainRisks: ['মোৱা পোক', 'বগা মামৰ'] },
        { cropName: 'বুটমাহ', waterNeed: 'low', durationNote: '১০০–১১৫ দিন', reason: 'মাটিত নাইট্ৰজেন বৃদ্ধি কৰা মাহজাতীয় শস্য।', mainRisks: ['লেৰেলি যোৱা ৰোগ', 'চিৰা বিন্ধা পোক'] },
      ],
      spokenSummary: 'এইবোৰ কেৱল অনুমান। ৰবি বতৰৰ বাবে ঘেঁহু, সৰিয়হ আৰু বুটমাহ ভাল বিকল্প।',
      disclaimer: 'ডিফল্ট তথ্যৰ বাবে কেৱল অনুমান। লাইভ বিশ্লেষণৰ বাবে যিকোনো তথ্য সলনি কৰক।',
    },
    Kharif: {
      options: [
        { cropName: 'ধান', waterNeed: 'high', durationNote: '১১৫–১৩৫ দিন', reason: 'বাৰিষা আৰু বৰৱেল পানীৰ সৈতে উপযোগী।', mainRisks: ['পাত শুকোৱা ৰোগ', 'মাজখোৱা পোক'] },
        { cropName: 'মাকৈ', waterNeed: 'medium', durationNote: '৯০–১০৫ দিন', reason: 'ধানতকৈ কম পানীৰ ভাল বিকল্প।', mainRisks: ['ফল আৰ্মিৱৰ্ম', 'পানী জমা হোৱা'] },
        { cropName: 'মগুমাহ', waterNeed: 'low', durationNote: '৬৫–৭৫ দিন', reason: 'কম সময়ত মাটিৰ উৰ্বৰতা বৃদ্ধি কৰে।', mainRisks: ['হালধীয়া মোজাইক', 'পকাৰ সময়ত বৰষুণ'] },
      ],
      spokenSummary: 'এইবোৰ কেৱল অনুমান। খাৰিফৰ বাবে ধান, মাকৈ আৰু মগুমাহ ভাবিব পাৰে।',
      disclaimer: 'ডিফল্ট তথ্যৰ বাবে কেৱল অনুমান। লাইভ বিশ্লেষণৰ বাবে যিকোনো তথ্য সলনি কৰক।',
    },
    Zaid: {
      options: [
        { cropName: 'জহাকালীন মগুমাহ', waterNeed: 'low', durationNote: '৬০–৬৫ দিন', reason: 'দুটা বতৰৰ মাজত মাটি উন্নত কৰে।', mainRisks: ['বগা মাখি', 'গৰমৰ প্ৰভাৱ'] },
        { cropName: 'তিয়ঁহ / লাউ', waterNeed: 'medium', durationNote: '৬০–৭৫ দিন', reason: 'নিয়মীয়া জলসিঞ্চনৰ সৈতে গৰমত উপযোগী।', mainRisks: ['ফল মাখি', 'পাউডাৰী মিলডিউ'] },
        { cropName: 'পশুখাদ্য মাকৈ', waterNeed: 'medium', durationNote: '৬৫–৮০ দিন', reason: 'গৰম বতৰত সহনশীল বিকল্প।', mainRisks: ['শুকান বতাহ', 'মাজখোৱা পোক'] },
      ],
      spokenSummary: 'এইবোৰ কেৱল অনুমান। গৰম বতৰত মগুমাহ, তিয়ঁহ বা লাউ আৰু পশুখাদ্য মাকৈ চাব পাৰে।',
      disclaimer: 'ডিফল্ট তথ্যৰ বাবে কেৱল অনুমান। লাইভ বিশ্লেষণৰ বাবে যিকোনো তথ্য সলনি কৰক।',
    },
  },
  mai: {
    Rabi: {
      options: [
        { cropName: 'गहूँ', waterNeed: 'medium', durationNote: '110–130 दिन', reason: 'ठंढा मौसम आ बोरवेल पटवन वाला दोमट माटि लेल उपयुक्त।', mainRisks: ['पीयर रतुआ', 'गर्मीक दबाव'] },
        { cropName: 'सरिसो', waterNeed: 'low', durationNote: '95–110 दिन', reason: 'कम पानि मे नीक फसल-चक्र विकल्प।', mainRisks: ['लाही कीड़ा', 'उज्जर रतुआ'] },
        { cropName: 'चना', waterNeed: 'low', durationNote: '100–115 दिन', reason: 'दलहनी फसल जे माटि मे नाइट्रोजन बढ़ाबैत अछि।', mainRisks: ['उकठा रोग', 'फली छेदक'] },
      ],
      spokenSummary: 'ई केवल अनुमान अछि। रबी मौसम मे गहूँ, सरिसो आ चना नीक विकल्प अछि।',
      disclaimer: 'डिफ़ॉल्ट जानकारी लेल केवल अनुमान। लाइव विश्लेषण लेल कोनो जानकारी बदलि दिअ।',
    },
    Kharif: {
      options: [
        { cropName: 'धान', waterNeed: 'high', durationNote: '115–135 दिन', reason: 'बरसा आ बोरवेल पानि मिलला पर दोमट माटि मे नीक।', mainRisks: ['झुलसा रोग', 'तना छेदक'] },
        { cropName: 'मकै', waterNeed: 'medium', durationNote: '90–105 दिन', reason: 'धान सँ कम पानि वाला नीक विकल्प।', mainRisks: ['फॉल आर्मीवर्म', 'पानि जमाव'] },
        { cropName: 'मूंग', waterNeed: 'low', durationNote: '65–75 दिन', reason: 'कम समयक फसल जे माटि सुधारेत अछि।', mainRisks: ['पीयर मोज़ेक', 'पाकला पर बरसा'] },
      ],
      spokenSummary: 'ई केवल अनुमान अछि। खरीफ लेल धान, मकै आ मूंग नीक विकल्प अछि।',
      disclaimer: 'डिफ़ॉल्ट जानकारी लेल केवल अनुमान। लाइव विश्लेषण लेल कोनो जानकारी बदलि दिअ।',
    },
    Zaid: {
      options: [
        { cropName: 'गर्मीक मूंग', waterNeed: 'low', durationNote: '60–65 दिन', reason: 'रबी आ खरीफक बीच माटिक शक्ति बढ़ाबैत अछि।', mainRisks: ['उज्जर माछी', 'लू का असर'] },
        { cropName: 'खीरा / लौका', waterNeed: 'medium', durationNote: '60–75 दिन', reason: 'नियमित पटवन सँ गर्मी मे उपयुक्त।', mainRisks: ['फल माछी', 'फफूंदी रोग'] },
        { cropName: 'चारा मकै', waterNeed: 'medium', durationNote: '65–80 दिन', reason: 'गरम मौसम मे टिकाऊ विकल्प।', mainRisks: ['गरम हवा', 'तना छेदक'] },
      ],
      spokenSummary: 'ई केवल अनुमान अछि। गर्मी मे मूंग, खीरा वा लौका आ चारा मकै देखि सकैत छी।',
      disclaimer: 'डिफ़ॉल्ट जानकारी लेल केवल अनुमान। लाइव विश्लेषण लेल कोनो जानकारी बदलि दिअ।',
    },
  },
  bho: {
    Rabi: {
      options: [
        { cropName: 'गेंहूँ', waterNeed: 'medium', durationNote: '110–130 दिन', reason: 'ठंडा मौसम आ बोरवेल पटवन वाला दोमट माटी खातिर सही बा।', mainRisks: ['पियर रतुआ', 'गर्मी के असर'] },
        { cropName: 'सरसो', waterNeed: 'low', durationNote: '95–110 दिन', reason: 'कम पानी में बढ़िया फसल-चक्र विकल्प।', mainRisks: ['लाही कीड़ा', 'उज्जर रतुआ'] },
        { cropName: 'चना', waterNeed: 'low', durationNote: '100–115 दिन', reason: 'दलहनी फसल जे माटी में नाइट्रोजन बढ़ावेले।', mainRisks: ['उकठा रोग', 'फली छेदक'] },
      ],
      spokenSummary: 'ई खाली अनुमान ह। रबी मौसम खातिर गेंहूँ, सरसो आ चना बढ़िया विकल्प बा।',
      disclaimer: 'डिफ़ॉल्ट जानकारी खातिर खाली अनुमान। लाइव सलाह खातिर कवनो जानकारी बदलीं।',
    },
    Kharif: {
      options: [
        { cropName: 'धान', waterNeed: 'high', durationNote: '115–135 दिन', reason: 'बरखा आ बोरवेल पानी से दोमट माटी में सही।', mainRisks: ['झुलसा रोग', 'तना छेदक'] },
        { cropName: 'मक्का', waterNeed: 'medium', durationNote: '90–105 दिन', reason: 'धान से कम पानी वाला बढ़िया विकल्प।', mainRisks: ['फॉल आर्मीवर्म', 'पानी जमाव'] },
        { cropName: 'मूंग', waterNeed: 'low', durationNote: '65–75 दिन', reason: 'कम दिन में माटी के ताकत बढ़ावेले।', mainRisks: ['पियर मोज़ेक', 'पाकला पर बरखा'] },
      ],
      spokenSummary: 'ई खाली अनुमान ह। खरीफ खातिर धान, मक्का आ मूंग देख सकीला।',
      disclaimer: 'डिफ़ॉल्ट जानकारी खातिर खाली अनुमान। लाइव सलाह खातिर कवनो जानकारी बदलीं।',
    },
    Zaid: {
      options: [
        { cropName: 'गर्मी के मूंग', waterNeed: 'low', durationNote: '60–65 दिन', reason: 'रबी आ खरीफ के बीच माटी सुधार खातिर सही।', mainRisks: ['उज्जर माछी', 'लू के असर'] },
        { cropName: 'खीरा / लौकी', waterNeed: 'medium', durationNote: '60–75 दिन', reason: 'लगातार पटवन से गर्मी में सही विकल्प।', mainRisks: ['फल माछी', 'फफूंदी रोग'] },
        { cropName: 'चारा मक्का', waterNeed: 'medium', durationNote: '65–80 दिन', reason: 'गरम मौसम में टिकाऊ विकल्प।', mainRisks: ['गरम हवा', 'तना छेदक'] },
      ],
      spokenSummary: 'ई खाली अनुमान ह। गर्मी में मूंग, खीरा आ चारा मक्का बढ़िया रही।',
      disclaimer: 'डिफ़ॉल्ट जानकारी खातिर खाली अनुमान। लाइव सलाह खातिर कवनो जानकारी बदलीं।',
    },
  },
  bgc: {
    Rabi: {
      options: [
        { cropName: 'गेहूं', waterNeed: 'medium', durationNote: '110–130 दिन', reason: 'ठंडी सरदी अर बोरवेल सिंचाई आली दोमट माटी खातर बढ़िया।', mainRisks: ['पीला रतुआ', 'गर्मी का दबाव'] },
        { cropName: 'सरसों', waterNeed: 'low', durationNote: '95–110 दिन', reason: 'कम पाणी म्हं बढ़िया फसल-चक्र विकल्प।', mainRisks: ['चैंपा कीड़ा', 'सफेद रतुआ'] },
        { cropName: 'चना', waterNeed: 'low', durationNote: '100–115 दिन', reason: 'दलहनी फसल जो माटी म्हं नाइट्रोजन बढ़ावै सै।', mainRisks: ['उखेड़ा रोग', 'फली छेदक'] },
      ],
      spokenSummary: 'ये बस अंदाजे सैं। रबी खातर गेहूं, सरसों अर चना बढ़िया विकल्प सैं।',
      disclaimer: 'डिफ़ॉल्ट जानकारी खातर बस अंदाजे। लाइव सलाह खातर कोई भी जानकारी बदल द्यो।',
    },
    Kharif: {
      options: [
        { cropName: 'धान', waterNeed: 'high', durationNote: '115–135 दिन', reason: 'बरसात अर बोरवेल पाणी के साथ दोमट माटी म्हं ठीक।', mainRisks: ['झुलसा रोग', 'तना छेदक'] },
        { cropName: 'मक्का', waterNeed: 'medium', durationNote: '90–105 दिन', reason: 'धान तै कम पाणी आला बढ़िया विकल्प।', mainRisks: ['फॉल आर्मीवर्म', 'पाणी भराव'] },
        { cropName: 'मूंग', waterNeed: 'low', durationNote: '65–75 दिन', reason: 'थोड़े दिन म्हं माटी नै सुधारै सै।', mainRisks: ['पीला मोज़ेक', 'पाकै तै पहल्यां बरसात'] },
      ],
      spokenSummary: 'ये बस अंदाजे सैं। खरीफ खातर धान, मक्का अर मूंग देख सको सो।',
      disclaimer: 'डिफ़ॉल्ट जानकारी खातर बस अंदाजे। लाइव सलाह खातर कोई भी जानकारी बदल द्यो।',
    },
    Zaid: {
      options: [
        { cropName: 'गर्मी की मूंग', waterNeed: 'low', durationNote: '60–65 दिन', reason: 'रबी अर खरीफ के बीच माटी सुधारै सै।', mainRisks: ['सफेद मक्खी', 'लू का असर'] },
        { cropName: 'खीरा / घीया', waterNeed: 'medium', durationNote: '60–75 दिन', reason: 'लगातार सिंचाई तै गर्मी म्हं ठीक।', mainRisks: ['फल मक्खी', 'फफूंदी रोग'] },
        { cropName: 'चारा मक्का', waterNeed: 'medium', durationNote: '65–80 दिन', reason: 'गरम मौसम म्हं टिकाऊ विकल्प।', mainRisks: ['लू अर सूखी हवा', 'तना छेदक'] },
      ],
      spokenSummary: 'ये बस अंदाजे सैं। गर्मी म्हं मूंग, खीरा या घीया अर चारा मक्का बढ़िया रैहवैगा।',
      disclaimer: 'डिफ़ॉल्ट जानकारी खातर बस अंदाजे। लाइव सलाह खातर कोई भी जानकारी बदल द्यो।',
    },
  },
};

export function getDefaultCropAdvicePreset(
  language: LanguageCode,
  season: string
): CropAdviceResult | null {
  const seasonKey = normalizeSeason(season);
  if (!seasonKey) return null;
  const langTable = DEFAULT_PRESETS[language] || DEFAULT_PRESETS.en;
  return langTable[seasonKey] ?? null;
}
