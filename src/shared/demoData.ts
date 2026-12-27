import sampleTomatoLeaf from '../assets/images/sample_tomato_leaf_1798364498384.jpg';
import sampleHealthyLeaf from '../assets/images/sample_healthy_leaf_1798364529379.jpg';
import sampleWheatRust from '../assets/images/sample_wheat_rust_1798364528917.jpg';
import { getCurrentIndianSeason } from './distressConfig.ts';
import { findSeededRemedy } from './remedies.ts';
import type {
  AppNotification,
  CropCheckRecord,
  DailySnapRecord,
  DiaryEntry,
  FarmerProfile,
  LanguageCode,
  LossReport,
  OfficerRequest,
  WeatherSnapshot,
} from './types.ts';

export const DEMO_FARMER_UID = 'demo_farmer_local';
export const DEMO_SAMPLE_BLIGHT_IMAGE = sampleTomatoLeaf;
export const DEMO_SAMPLE_HEALTHY_IMAGE = sampleHealthyLeaf;
export const DEMO_SAMPLE_WHEAT_RUST_IMAGE = sampleWheatRust;

export interface DemoDataBundle {
  profile: FarmerProfile;
  cropChecks: CropCheckRecord[];
  dailySnaps: DailySnapRecord[];
  diary: DiaryEntry[];
  lossReports: LossReport[];
  notifications: AppNotification[];
  officerRequests: OfficerRequest[];
  weatherSnapshot: WeatherSnapshot;
}

function isoDaysAgo(daysAgo: number, hourIST = 9): string {
  const ms = Date.now() - daysAgo * 24 * 60 * 60 * 1000;
  const d = new Date(ms);
  d.setHours(hourIST, 15, 0, 0);
  return d.toISOString();
}

/**
 * Generates a fresh, clearly labelled fictional dataset for Demo Mode.
 * NEVER written to Firestore or mixed with real farmer records.
 */
export function createDemoBundle(language: LanguageCode = 'en'): DemoDataBundle {
  const season = getCurrentIndianSeason();
  const now = new Date().toISOString();
  const d6 = isoDaysAgo(6);
  const d4 = isoDaysAgo(4);
  const d3 = isoDaysAgo(3);
  const d1 = isoDaysAgo(1);
  const d0 = isoDaysAgo(0, 8);

  const tomatoRemedy = findSeededRemedy('tomato', 'early_blight');
  const wheatRemedy = findSeededRemedy('wheat', 'yellow_rust');

  const profile: FarmerProfile = {
    uid: DEMO_FARMER_UID,
    phone: '9800000000',
    name: 'Asha Devi (Demo)',
    village: 'Khanna (Demo)',
    pincode: '141401',
    district: 'Ludhiana',
    state: 'Punjab',
    landArea: 4,
    landUnit: 'acre',
    mainCrops: ['tomato', 'wheat'],
    language,
    addressTerm: 'behen',
    officerConsent: false,
    location: {
      label: 'Khanna (Demo fictional farm), Ludhiana, Punjab',
      village: 'Khanna (Demo)',
      district: 'Ludhiana',
      state: 'Punjab',
      pincode: '141401',
      lat: 30.7046,
      lng: 76.2222,
      source: 'profile',
      confirmed: true,
      confirmedAt: d6,
    },
    replyCount: 4,
    streakIntervalDays: 1,
    streakCount: 7,
    longestStreak: 7,
    lastSnapServerAt: d0,
    streakStars: [3, 7],
    enhancedThemeUnlocked: false,
    enhancedThemeEnabled: false,
    isDemo: true,
    createdAt: d6,
    updatedAt: now,
  };

  const dailySnaps: DailySnapRecord[] = [
    // North plot (tomato) -> IMPROVING
    {
      id: 'demo_snap_n1',
      ownerId: DEMO_FARMER_UID,
      crop: 'tomato',
      fieldName: 'North plot',
      actionPromptId: 'move_closer',
      actionPromptLabel: 'Move closer to a single leaf',
      durationSec: 6.2,
      frameCount: 4,
      thumbnailDataUrl: sampleTomatoLeaf,
      analysis: {
        isClearLeaf: true,
        identifiedCrop: 'Tomato',
        detectedCropKey: 'tomato',
        healthy: false,
        likelyDisease: 'Early Blight (Alternaria leaf spot)',
        diseaseKey: 'early_blight',
        confidence: 'high',
        severity: 'moderate',
        visibleSigns: ['Brown concentric ring spots on lower leaf', 'Mild yellowing around spots'],
        possibleCauses: ['Fungal spores splashing from soil during damp mornings'],
        spokenSummary: '[DEMO] Moderate early blight spots on tomato leaf in North plot.',
      },
      remedy: tomatoRemedy,
      serverTimeISO: d6,
      streakCredited: true,
      streakCountAfter: 1,
      intervalDays: 1,
      createdAt: d6,
    },
    {
      id: 'demo_snap_n2',
      ownerId: DEMO_FARMER_UID,
      crop: 'tomato',
      fieldName: 'North plot',
      actionPromptId: 'underside_leaf',
      actionPromptLabel: 'Show the underside of a leaf',
      durationSec: 6.8,
      frameCount: 4,
      thumbnailDataUrl: sampleTomatoLeaf,
      analysis: {
        isClearLeaf: true,
        identifiedCrop: 'Tomato',
        detectedCropKey: 'tomato',
        healthy: false,
        likelyDisease: 'Early Blight (Alternaria leaf spot)',
        diseaseKey: 'early_blight',
        confidence: 'medium',
        severity: 'mild',
        visibleSigns: ['Fewer dark spots after removing affected lower leaves'],
        possibleCauses: ['Residual humidity'],
        spokenSummary: '[DEMO] Mild early blight remaining — fewer spots than earlier.',
      },
      remedy: tomatoRemedy,
      serverTimeISO: d3,
      streakCredited: true,
      streakCountAfter: 4,
      intervalDays: 1,
      createdAt: d3,
    },
    {
      id: 'demo_snap_n3',
      ownerId: DEMO_FARMER_UID,
      crop: 'tomato',
      fieldName: 'North plot',
      actionPromptId: 'tilt_daylight',
      actionPromptLabel: 'Tilt the leaf toward daylight',
      durationSec: 5.9,
      frameCount: 4,
      thumbnailDataUrl: sampleHealthyLeaf,
      analysis: {
        isClearLeaf: true,
        identifiedCrop: 'Tomato',
        detectedCropKey: 'tomato',
        healthy: true,
        likelyDisease: '',
        diseaseKey: '',
        confidence: 'high',
        severity: 'unknown',
        visibleSigns: ['Bright even green surface on new foliage'],
        possibleCauses: [],
        spokenSummary: '[DEMO] New leaf in North plot looks healthy and clean.',
      },
      remedy: null,
      serverTimeISO: d0,
      streakCredited: true,
      streakCountAfter: 7,
      intervalDays: 1,
      createdAt: d0,
    },
    // South plot (wheat) -> WORSE
    {
      id: 'demo_snap_s1',
      ownerId: DEMO_FARMER_UID,
      crop: 'wheat',
      fieldName: 'South plot',
      actionPromptId: 'pan_stem',
      actionPromptLabel: 'Pan from stem to leaf tip',
      durationSec: 7.1,
      frameCount: 4,
      thumbnailDataUrl: sampleHealthyLeaf,
      analysis: {
        isClearLeaf: true,
        identifiedCrop: 'Wheat',
        detectedCropKey: 'wheat',
        healthy: true,
        likelyDisease: '',
        diseaseKey: '',
        confidence: 'high',
        severity: 'unknown',
        visibleSigns: ['Clean leaves with no yellow stripes'],
        possibleCauses: [],
        spokenSummary: '[DEMO] Earlier South plot check looked clear.',
      },
      remedy: null,
      serverTimeISO: d4,
      streakCredited: true,
      streakCountAfter: 3,
      intervalDays: 1,
      createdAt: d4,
    },
    {
      id: 'demo_snap_s2',
      ownerId: DEMO_FARMER_UID,
      crop: 'wheat',
      fieldName: 'South plot',
      actionPromptId: 'move_closer',
      actionPromptLabel: 'Move closer to a single leaf',
      durationSec: 6.4,
      frameCount: 4,
      thumbnailDataUrl: sampleWheatRust,
      analysis: {
        isClearLeaf: true,
        identifiedCrop: 'Wheat',
        detectedCropKey: 'wheat',
        healthy: false,
        likelyDisease: 'Wheat Yellow / Stripe Rust',
        diseaseKey: 'yellow_rust',
        confidence: 'high',
        severity: 'moderate',
        visibleSigns: ['Yellow-orange powdery stripes running lengthwise on the leaf'],
        possibleCauses: ['Cool damp mornings spreading wind-borne rust spores'],
        spokenSummary: '[DEMO] Yellow rust stripes spotted in South plot wheat — share with officer after checking wind.',
      },
      remedy: wheatRemedy,
      serverTimeISO: d1,
      streakCredited: true,
      streakCountAfter: 6,
      intervalDays: 1,
      createdAt: d1,
    },
    // East plot -> UNSURE (single low-confidence snap)
    {
      id: 'demo_snap_e1',
      ownerId: DEMO_FARMER_UID,
      crop: 'tomato',
      fieldName: 'East plot',
      actionPromptId: 'show_both',
      actionPromptLabel: 'Show a healthy and a damaged leaf',
      durationSec: 5.5,
      frameCount: 4,
      thumbnailDataUrl: sampleTomatoLeaf,
      analysis: {
        isClearLeaf: true,
        identifiedCrop: 'Tomato',
        detectedCropKey: 'tomato',
        healthy: false,
        likelyDisease: 'Possible leaf spot',
        diseaseKey: 'unknown',
        confidence: 'low',
        severity: 'unknown',
        visibleSigns: ['Slight shadow on leaf edge'],
        possibleCauses: [],
        spokenSummary: '[DEMO] Image slightly unclear — take a closer daylight snap.',
      },
      remedy: null,
      serverTimeISO: d3,
      streakCredited: false,
      streakCountAfter: 4,
      intervalDays: 1,
      createdAt: d3,
    },
  ];

  const cropChecks: CropCheckRecord[] = [
    {
      id: 'demo_chk_1',
      ownerId: DEMO_FARMER_UID,
      crop: 'tomato',
      fieldName: 'North plot',
      identifiedCrop: 'Tomato',
      detectedCropKey: 'tomato',
      sourceType: 'photo',
      photoDataUrl: sampleTomatoLeaf,
      analysis: dailySnaps[0].analysis,
      remedy: tomatoRemedy,
      season,
      createdAt: d6,
    },
    {
      id: 'demo_chk_2',
      ownerId: DEMO_FARMER_UID,
      crop: 'wheat',
      fieldName: 'South plot',
      identifiedCrop: 'Wheat',
      detectedCropKey: 'wheat',
      sourceType: 'photo',
      photoDataUrl: sampleWheatRust,
      analysis: dailySnaps[4].analysis,
      remedy: wheatRemedy,
      season,
      createdAt: d1,
    },
  ];

  const diary: DiaryEntry[] = [
    {
      id: 'demo_diary_1',
      ownerId: DEMO_FARMER_UID,
      type: 'crop_check',
      crop: 'tomato',
      season,
      title: '[DEMO] North plot improved — new tomato leaf healthy',
      summary: 'Fictional demo record showing improvement after picking off spotted lower leaves and watering at the base.',
      spokenText: 'Demo record: North plot tomato leaf is looking healthy now.',
      details: { fieldName: 'North plot', isDemo: true },
      photoDataUrl: sampleHealthyLeaf,
      previousPhotoDataUrl: sampleTomatoLeaf,
      dateISO: d0,
      createdAt: d0,
    },
    {
      id: 'demo_diary_2',
      ownerId: DEMO_FARMER_UID,
      type: 'crop_check',
      crop: 'wheat',
      season,
      title: '[DEMO] South plot — possible wheat yellow rust',
      summary: 'Fictional demo record showing yellow-orange powdery stripes. Check wind & rain forecast before any spray and ask an officer.',
      spokenText: 'Demo record: South plot shows possible wheat yellow rust.',
      details: { fieldName: 'South plot', isDemo: true },
      photoDataUrl: sampleWheatRust,
      dateISO: d1,
      createdAt: d1,
    },
    {
      id: 'demo_diary_3',
      ownerId: DEMO_FARMER_UID,
      type: 'weather_warning',
      crop: 'general',
      season,
      title: '[DEMO] Rain & gusty wind watch for Khanna (Demo)',
      summary: 'Fictional forecast: 65% rain chance and 24 km/h gusts expected today. Avoid spraying to prevent wash-off and drift.',
      spokenText: 'Demo weather warning: rain and strong wind expected today.',
      details: { isDemo: true },
      dateISO: d0,
      createdAt: d0,
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'demo_notif_alert',
      ownerId: DEMO_FARMER_UID,
      type: 'urgent',
      title: '[DEMO] Officer Alert: Yellow rust cluster (Fictional)',
      body: 'Fictional demo alert: 3 nearby demo plots near Khanna (Demo) reported yellow rust stripes in wheat. Inspect your downwind rows and check spray safety before taking action.',
      spokenText: 'Demo alert: fictional yellow rust cluster reported nearby. Please inspect your wheat field.',
      read: false,
      source: 'demo_officer_alert',
      createdAt: d0,
    },
    {
      id: 'demo_notif_reply',
      ownerId: DEMO_FARMER_UID,
      type: 'action',
      title: '[DEMO] Officer replied: North plot tomato',
      body: 'Fictional officer reply: Good job removing the spotted lower leaves. Keep watering only at the base in the morning and take another snap in 3 days.',
      spokenText: 'Demo officer reply: keep watering at the base in the morning and snap again in three days.',
      read: false,
      source: 'officer_reply',
      createdAt: d1,
    },
  ];

  const officerRequests: OfficerRequest[] = [
    {
      id: 'demo_req_1',
      farmerUid: DEMO_FARMER_UID,
      farmerName: 'Asha Devi (Demo)',
      farmerPhone: '9800000000',
      village: 'Khanna (Demo)',
      district: 'Ludhiana',
      state: 'Punjab',
      pincode: '141401',
      crop: 'tomato',
      fieldName: 'North plot',
      question: '[DEMO] Should I keep pruning the lower yellow leaves on my tomato plot?',
      sharePhoto: true,
      photoDataUrl: sampleTomatoLeaf,
      shareHistory: true,
      historySummary: [
        {
          dateISO: d6,
          crop: 'tomato',
          fieldName: 'North plot',
          status: 'issue',
          disease: 'Early Blight',
          severity: 'moderate',
        },
        {
          dateISO: d3,
          crop: 'tomato',
          fieldName: 'North plot',
          status: 'issue',
          disease: 'Early Blight',
          severity: 'mild',
        },
      ],
      consentGiven: true,
      consentAt: d3,
      status: 'replied',
      officerReply:
        '[DEMO] Yes, remove heavily spotted lower leaves early and dispose of them away from the field. Avoid spraying on windy or rainy days.',
      repliedAt: d1,
      repliedByEmail: 'demo-officer@kisanmitra.example',
      isDemo: true,
      createdAt: d3,
      updatedAt: d1,
    },
  ];

  const todayStr = now.slice(0, 10);
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const day2Str = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  const weatherSnapshot: WeatherSnapshot = {
    location: profile.location!,
    current: {
      tempC: 23,
      humidity: 76,
      windKmh: 21,
      rainMm: 0.2,
      weatherCode: 61,
      time: now,
    },
    daily: [
      {
        date: todayStr,
        weatherCode: 61,
        tempMax: 25,
        tempMin: 14,
        rainMm: 4.5,
        rainProb: 65,
        windMaxKmh: 24,
      },
      {
        date: tomorrowStr,
        weatherCode: 2,
        tempMax: 26,
        tempMin: 13,
        rainMm: 0.0,
        rainProb: 15,
        windMaxKmh: 10,
      },
      {
        date: day2Str,
        weatherCode: 0,
        tempMax: 27,
        tempMin: 13,
        rainMm: 0.0,
        rainProb: 5,
        windMaxKmh: 8,
      },
    ],
    advice: [
      '[DEMO FORECAST] 65% chance of rain and 24 km/h gusts today — hold off on spraying.',
      '[DEMO FORECAST] Tomorrow looks calmer (10 km/h wind, 15% rain chance).',
    ],
    attribution: 'Fictional DEMO weather data (does not reflect live conditions)',
    fetchedAt: now,
  };

  return {
    profile,
    cropChecks,
    dailySnaps,
    diary,
    lossReports: [],
    notifications,
    officerRequests,
    weatherSnapshot,
  };
}
