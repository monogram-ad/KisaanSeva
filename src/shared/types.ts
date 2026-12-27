import type { LanguageCode, ReplyIntent } from './languages.ts';
export type { LanguageCode, ReplyIntent };

export type AddressTerm = 'bhai' | 'behen' | 'kisan_ji';

export type LandUnit = 'acre' | 'hectare' | 'bigha';

export type BighaType =
  | 'pucca_up_bihar'
  | 'kachcha_up'
  | 'rajasthan_pucca'
  | 'punjab_haryana'
  | 'west_bengal_assam'
  | 'gujarat'
  | 'other_local';

export type AvatarState =
  | 'idle'
  | 'greet'
  | 'listen'
  | 'think'
  | 'talk_1'
  | 'talk_2'
  | 'ask'
  | 'point_left'
  | 'point_right'
  | 'point_down'
  | 'look_photo'
  | 'happy'
  | 'concerned'
  | 'alert'
  | 'bye';

export type CropId = 'tomato' | 'potato' | 'wheat' | 'rice' | 'cotton' | 'other';

export type AppTab =
  | 'home'
  | 'crop_check'
  | 'crop_advice'
  | 'weather'
  | 'diary'
  | 'notifications';

export interface ConfirmedLocation {
  label: string;
  village: string;
  district: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  source: 'gps' | 'search' | 'ip_approximate' | 'profile';
  confirmed: boolean;
  confirmedAt?: string;
}

export interface FarmerProfile {
  uid: string;
  phone: string;
  name: string;
  village: string;
  pincode: string;
  district: string;
  state: string;
  landArea: number;
  landUnit: LandUnit;
  bighaType?: BighaType | '';
  mainCrops: string[];
  language: LanguageCode;
  addressTerm: AddressTerm;
  officerConsent: boolean;
  officerConsentAt?: string;
  location?: ConfirmedLocation;
  replyCount: number;
  streakIntervalDays?: 1 | 2 | 3;
  streakCount?: number;
  longestStreak?: number;
  lastSnapServerAt?: string;
  lastSnapBucket?: number;
  streakStars?: number[];
  enhancedThemeUnlocked?: boolean;
  enhancedThemeEnabled?: boolean;
  streakReminderLastBucket?: string;
  isDemo?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type SeverityLevel = 'mild' | 'moderate' | 'severe' | 'unknown';

export interface CropCheckAnalysis {
  isClearLeaf: boolean;
  notLeafReason?: string;
  identifiedCrop?: string;
  detectedCropKey?: string;
  healthy: boolean;
  likelyDisease: string;
  diseaseKey: string;
  confidence: ConfidenceLevel;
  severity: SeverityLevel;
  visibleSigns: string[];
  possibleCauses: string[];
  spokenSummary: string;
}

export interface RemedyEntry {
  crop: string;
  diseaseKey: string;
  displayName: string;
  aliases: string[];
  nonChemicalSteps: string[];
  culturalPrevention: string[];
  whenToEscalate: string;
  verifiedByExpert: false;
  verificationNote: string;
}

export interface CropCheckRecord {
  id: string;
  ownerId: string;
  crop: string;
  fieldName?: string;
  identifiedCrop?: string;
  detectedCropKey?: string;
  sourceType?: 'photo' | 'daily_snap';
  photoDataUrl: string;
  previousPhotoId?: string;
  previousPhotoDataUrl?: string;
  analysis: CropCheckAnalysis;
  remedy?: RemedyEntry | null;
  followUpDueAt?: string;
  season: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DailySnapRecord {
  id: string;
  ownerId: string;
  crop: string;
  fieldName: string;
  actionPromptId: string;
  actionPromptLabel: string;
  durationSec: number;
  frameCount: number;
  thumbnailDataUrl: string;
  analysis: CropCheckAnalysis;
  remedy?: RemedyEntry | null;
  gps?: { lat: number; lng: number; accuracyM?: number };
  serverTimeISO: string;
  streakCredited: boolean;
  streakCountAfter: number;
  intervalDays: 1 | 2 | 3;
  createdAt: string;
}

export interface CropOption {
  cropName: string;
  reason: string;
  waterNeed: 'low' | 'medium' | 'high';
  mainRisks: string[];
  durationNote: string;
}

export interface CropAdviceResult {
  options: CropOption[];
  spokenSummary: string;
  disclaimer: string;
}

export interface WeatherDay {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  rainMm: number;
  rainProb: number;
  windMaxKmh: number;
}

export interface WeatherSnapshot {
  location: ConfirmedLocation;
  current: {
    tempC: number;
    humidity: number;
    windKmh: number;
    rainMm: number;
    weatherCode: number;
    time: string;
  };
  daily: WeatherDay[];
  advice: string[];
  attribution: string;
  fetchedAt: string;
  cached?: boolean;
}

export type DistressTier = 'advice' | 'watchlist' | 'alert';

export interface DistressBreakdown {
  L: number;
  R: number;
  C: number;
  S: number;
  score: number;
  tier: DistressTier;
  overrideTriggered: boolean;
  overrideReason: string;
  nearbyFarmerCount: number;
  nearbyMatchingCount: number;
  separateReportsCount: number;
}

export interface LossReport {
  id: string;
  ownerId: string;
  crop: string;
  cause: string;
  problemKey: string;
  sownArea: number;
  areaLost: number;
  unit: LandUnit;
  bighaType?: BighaType | '';
  severity: SeverityLevel;
  dateOfLoss: string;
  season: string;
  photoDataUrl?: string;
  breakdown: DistressBreakdown;
  alertSentToOfficer: boolean;
  alertBlockedReason?: string;
  confirmedLocation?: ConfirmedLocation;
  isDemo?: boolean;
  createdAt: string;
}

export type DiaryEntryType =
  | 'crop_check'
  | 'crop_advice'
  | 'conversation'
  | 'loss_report'
  | 'weather_warning'
  | 'remedy';

export interface DiaryEntry {
  id: string;
  ownerId: string;
  type: DiaryEntryType;
  crop: string;
  season: string;
  title: string;
  summary: string;
  spokenText: string;
  details?: Record<string, unknown>;
  photoDataUrl?: string;
  previousPhotoDataUrl?: string;
  dateISO: string;
  createdAt: string;
}

export type NotificationType = 'urgent' | 'action' | 'info';

export interface AppNotification {
  id: string;
  ownerId: string;
  type: NotificationType;
  title: string;
  body: string;
  spokenText: string;
  read: boolean;
  acknowledgedAt?: string;
  source?: string;
  createdAt: string;
}

export type AlertStatus = 'new' | 'verified' | 'resolved';

export interface OfficerAlert {
  id: string;
  farmerUid: string;
  farmerName: string;
  farmerPhone: string;
  village: string;
  district: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  crop: string;
  cause: string;
  problemKey: string;
  sownArea: number;
  areaLost: number;
  unit: LandUnit;
  score: number;
  tier: DistressTier;
  breakdown: DistressBreakdown;
  triggerReason: string;
  status: AlertStatus;
  officerNote: string;
  lastOfficerMessage: string;
  acknowledgedByOfficer: boolean;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NeighbourhoodSignal {
  id: string;
  crop: string;
  problemKey: string;
  coarseLat: number;
  coarseLng: number;
  season: string;
  farmerAnonHash: string;
  reportedAt: string;
  isDemo?: boolean;
}

export interface SafetyEvaluation {
  allowed: boolean;
  category: 'safe' | 'self_harm' | 'blocked_sexual' | 'blocked_flirt' | 'blocked_abuse' | 'blocked_violence' | 'blocked_image' | 'cooldown';
  replyMessage?: string;
  cooldownRemainingSeconds?: number;
  supportResources?: {
    teleManas: string;
    emergency: string;
  };
}

export interface QueuedAction {
  id: string;
  kind: 'diary_entry' | 'loss_report' | 'crop_check' | 'notification_ack';
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export type FieldHealthTrend = 'improving' | 'same' | 'worse' | 'unsure';

export type OfficerRequestStatus = 'open' | 'replied' | 'closed';

export interface OfficerRequestHistoryItem {
  dateISO: string;
  crop: string;
  fieldName: string;
  status: 'healthy' | 'issue' | 'unsure';
  disease: string;
  severity: SeverityLevel;
}

export interface OfficerRequest {
  id: string;
  farmerUid: string;
  farmerName: string;
  farmerPhone: string;
  village: string;
  district: string;
  state: string;
  pincode: string;
  crop: string;
  fieldName: string;
  question: string;
  sharePhoto: boolean;
  photoDataUrl?: string;
  shareHistory: boolean;
  historySummary: OfficerRequestHistoryItem[];
  consentGiven: boolean;
  consentAt: string;
  status: OfficerRequestStatus;
  officerReply: string;
  repliedAt: string;
  repliedByEmail: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SpraySafetyStatus = 'ok_window' | 'caution' | 'do_not_spray' | 'check_needed';

