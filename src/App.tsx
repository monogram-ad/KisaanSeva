import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Home,
  Leaf,
  Sprout,
  CloudSun,
  BookOpen,
  Bell,
  Settings,
  AlertTriangle,
  WifiOff,
  RefreshCw,
  Undo2,
  ChevronRight,
  Check,
  X,
  Star,
  Video,
  Send,
  RotateCcw,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase.ts';
import {
  cacheDiaryEntries,
  cacheWeatherSnapshot,
  listOfflineQueue,
  readCachedDiaryEntries,
  readCachedWeatherSnapshot,
  removeOfflineQueueItem,
} from './lib/offlineStore.ts';
import {
  getSpeechSpeed,
  setSpeechSpeed as saveSpeechSpeed,
  speakText,
  stopSpeaking,
} from './lib/voiceManager.ts';
import { aiFetch } from './lib/authFetch.ts';
import { useTheme } from './lib/useTheme.ts';
import { getCurrentIndianSeason } from './shared/distressConfig.ts';
import {
  isUndoCommand,
  validateModelFunctionCall,
  type ClientAppAction,
  type SpeechSpeed,
  type ValidatedAppAction,
} from './shared/appActions.ts';
import {
  ALL_LANGUAGE_CODES,
  getLanguageDir,
  getLanguageMeta,
  isSupportedLanguage,
  type ReplyIntent,
} from './shared/languages.ts';
import { intentToAvatarClip } from './shared/canonicalValues.ts';
import type {
  AddressTerm,
  AppNotification,
  AppTab,
  AvatarState,
  ConfirmedLocation,
  CropCheckRecord,
  DailySnapRecord,
  DiaryEntry,
  FarmerProfile,
  LanguageCode,
  LossReport,
  OfficerRequest,
  SafetyEvaluation,
  WeatherSnapshot,
} from './shared/types.ts';
import { t } from './i18n/translations.ts';
import { ts } from './i18n/spokenStrings.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AvatarStage } from './components/AvatarStage.tsx';
import { LanguageSelector } from './components/LanguageSelector.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { VoiceBar } from './components/VoiceBar.tsx';
import { CropCheckView } from './components/CropCheckView.tsx';
import { CropAdviceView } from './components/CropAdviceView.tsx';
import { WeatherView } from './components/WeatherView.tsx';
import { DiaryView } from './components/DiaryView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { NotificationPopup } from './components/NotificationPopup.tsx';
import { LossReportModal } from './components/LossReportModal.tsx';
import { SettingsDrawer } from './components/SettingsDrawer.tsx';
import { LocalGovtPage } from './components/LocalGovtPage.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { DailySnapModal } from './components/DailySnapModal.tsx';
import { AskOfficerModal } from './components/AskOfficerModal.tsx';
import { SpraySafetyCard } from './components/SpraySafetyCard.tsx';
import { DemoOverviewVideo } from './components/DemoOverviewVideo.tsx';
import { createDemoBundle } from './shared/demoData.ts';
import { textMentionsSprayAdvice } from './shared/spraySafety.ts';
import {
  checkStreakReminder,
  getEarnedStars,
  normalizeStreakInterval,
  type StreakIntervalDays,
} from './shared/snapAndStreak.ts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface UndoEntry {
  label: string;
  undo: () => void;
}

const LANG_STORAGE_KEY = 'kisan_mitra_lang_v1';
const LANG_CHOSEN_KEY = 'kisan_mitra_lang_chosen_v1';

function isDemoPathname(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  return p === '/demo' || p.startsWith('/demo/');
}

function FarmerApp() {
  const {
    theme,
    toggleTheme,
    enhancedUnlocked,
    enhancedEnabled,
    markEnhancedUnlocked,
    setEnhancedEnabled,
  } = useTheme();
  const [language, setLanguage] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return isSupportedLanguage(saved) ? saved : 'hi';
  });
  const [lastReplyLanguage, setLastReplyLanguage] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return isSupportedLanguage(saved) ? saved : 'hi';
  });
  const [isAvatarBubble, setIsAvatarBubble] = useState(false);
  const [languageChosen, setLanguageChosen] = useState<boolean>(
    () => localStorage.getItem(LANG_CHOSEN_KEY) === 'true'
  );
  const [langModalOpen, setLangModalOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<FarmerProfile | null>(null);
  const demoActiveRef = useRef(false);
  useEffect(() => {
    demoActiveRef.current = Boolean(profile?.isDemo);
  }, [profile?.isDemo]);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [tabHistory, setTabHistory] = useState<AppTab[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lossOpen, setLossOpen] = useState(false);
  const [dailySnapOpen, setDailySnapOpen] = useState(false);
  const [serverTimeOffsetMs, setServerTimeOffsetMs] = useState(0);

  // Responsive viewport check
  const [isNarrowScreen, setIsNarrowScreen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  // Online & offline queue sync state
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  // Avatar & voice state
  const [avatarState, setAvatarState] = useState<AvatarState>('greet');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speechSpeed, setSpeechSpeedState] = useState<SpeechSpeed>(() => getSpeechSpeed());
  const [lastReplyText, setLastReplyText] = useState('');
  const [speechNotice, setSpeechNotice] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [safetyBanner, setSafetyBanner] = useState<SafetyEvaluation | null>(null);

  // Voice-driven UI action state, undo stack, and confirmation modal
  const [lastActionNote, setLastActionNote] = useState('');
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<ClientAppAction | null>(null);
  const [cropCheckHighlight, setCropCheckHighlight] = useState<'camera' | 'upload' | null>(null);
  const [guidedFillState, setGuidedFillState] = useState<{
    nonce: number;
    form: string;
    field: string;
    value: string;
  } | null>(null);
  const [guidedDiarySearch, setGuidedDiarySearch] = useState<{
    nonce: number;
    query?: string;
    crop?: string;
    season?: string;
    type?: string;
  } | null>(null);
  const [guidedSubmitState, setGuidedSubmitState] = useState<{ form: string; nonce: number }>({
    form: '',
    nonce: 0,
  });
  const nonceRef = useRef(1);
  const nextNonce = () => {
    nonceRef.current += 1;
    return nonceRef.current;
  };

  // Data collections
  const [diary, setDiary] = useState<DiaryEntry[]>([]);
  const [cropChecks, setCropChecks] = useState<CropCheckRecord[]>([]);
  const [dailySnaps, setDailySnaps] = useState<DailySnapRecord[]>([]);
  const [lossReports, setLossReports] = useState<LossReport[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [officerRequests, setOfficerRequests] = useState<OfficerRequest[]>([]);
  const [weatherSnapshot, setWeatherSnapshot] = useState<WeatherSnapshot | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [sprayCheckVisible, setSprayCheckVisible] = useState(false);
  const [popupNotif, setPopupNotif] = useState<AppNotification | null>(null);
  const [askOfficerOpen, setAskOfficerOpen] = useState(false);
  const [askOfficerContext, setAskOfficerContext] = useState<{
    crop: string;
    fieldName: string;
    photoDataUrl?: string;
  }>({ crop: 'tomato', fieldName: 'Main field' });

  // PWA install prompt
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  // Track notification IDs already seen/pushed to Avni Device so initial load doesn't spam the ESP32
  const pushedNotifIdsRef = useRef<Set<string>>(new Set());
  const notifSnapshotReadyForUidRef = useRef<string | null>(null);

  // Connection test & viewport listeners
  useEffect(() => {
    testConnection();
    const onResize = () => setIsNarrowScreen(window.innerWidth < 640);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  const navigateTab = useCallback(
    (next: AppTab, recordHistory = true) => {
      setActiveTab((prev) => {
        if (prev !== next && recordHistory) {
          setTabHistory((h) => [...h.slice(-9), prev]);
        }
        return next;
      });
    },
    []
  );

  // Sync document dir/lang for Urdu RTL and accessibility
  useEffect(() => {
    document.documentElement.dir = getLanguageDir(language);
    document.documentElement.lang = language;
  }, [language]);

  // Helper to speak text with young cheerful female voice + optional single-turn reply language override
  const handleSpeak = useCallback(
    async (text: string, overrideLang?: LanguageCode) => {
      if (!text.trim()) return;
      const speakLang = overrideLang ?? language;
      setLastReplyText(text);
      setLastReplyLanguage(speakLang);
      setSpeechNotice('');
      if (muted) return;
      const res = await speakText({
        text,
        language: speakLang,
        muted,
        speed: speechSpeed,
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          setAvatarState((prev) => (prev === 'talk_1' || prev === 'talk_2' ? 'idle' : prev));
        },
      });
      if (res.notice) setSpeechNotice(res.notice);
    },
    [language, muted, speechSpeed]
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        if (!demoActiveRef.current) {
          setProfile(null);
          setDiary([]);
          setCropChecks([]);
          setDailySnaps([]);
          setLossReports([]);
          setNotifications([]);
          setOfficerRequests([]);
          setWeatherSnapshot(null);
          setSprayCheckVisible(false);
          setUndoStack([]);
          setLastActionNote('');
          setPendingConfirmAction(null);
        }
        setAuthReady(true);
        return;
      }
      if (demoActiveRef.current || isDemoPathname()) {
        setAuthReady(true);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'farmers', user.uid));
        if (snap.exists()) {
          const data = snap.data() as FarmerProfile;
          const profileLang = data.language || language;
          setProfile(data);
          setLanguage(profileLang);
          if (data.enhancedThemeUnlocked || (data.streakCount ?? 0) >= 15 || (data.longestStreak ?? 0) >= 15) {
            markEnhancedUnlocked(data.enhancedThemeEnabled !== false);
          }
          const welcome = t(profileLang, 'homeWelcome');
          setLastReplyText(welcome);
          setLastReplyLanguage(profileLang);
        }
      } catch (err) {
        console.error('Failed to load farmer profile on auth state change:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load farmer data & live notifications listener once authenticated (skipped in Demo Mode)
  useEffect(() => {
    if (!authReady || !profile || profile.isDemo) return;
    const uid = profile.uid;

    // Load cached diary and weather immediately for offline-first readability
    readCachedDiaryEntries(uid).then((cached) => {
      if (cached.length > 0) setDiary(cached);
    });
    readCachedWeatherSnapshot().then((cachedWx) => {
      if (cachedWx) setWeatherSnapshot(cachedWx);
    });

    if (isOnline) {
      getDocs(query(collection(db, 'farmers', uid, 'diary'), orderBy('createdAt', 'desc'), limit(80)))
        .then((snap) => {
          const items = snap.docs.map((d) => d.data() as DiaryEntry);
          setDiary(items);
          cacheDiaryEntries(items);
        })
        .catch(() => {});

      getDocs(query(collection(db, 'farmers', uid, 'cropChecks'), orderBy('createdAt', 'desc'), limit(40)))
        .then((snap) => setCropChecks(snap.docs.map((d) => d.data() as CropCheckRecord)))
        .catch(() => {});

      getDocs(query(collection(db, 'farmers', uid, 'dailySnaps'), orderBy('createdAt', 'desc'), limit(60)))
        .then((snap) => setDailySnaps(snap.docs.map((d) => d.data() as DailySnapRecord)))
        .catch(() => {});

      getDocs(query(collection(db, 'farmers', uid, 'lossReports'), orderBy('createdAt', 'desc'), limit(40)))
        .then((snap) => setLossReports(snap.docs.map((d) => d.data() as LossReport)))
        .catch(() => {});

      getDocs(
        query(
          collection(db, 'officerRequests'),
          where('farmerUid', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(30)
        )
      )
        .then((snap) => setOfficerRequests(snap.docs.map((d) => d.data() as OfficerRequest)))
        .catch(() => {});
    }

    // Live listener for in-app notifications
    const notifQuery = query(
      collection(db, 'farmers', uid, 'notifications'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsub = onSnapshot(
      notifQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as AppNotification);
        const isInitialBatch = notifSnapshotReadyForUidRef.current !== uid;
        if (isInitialBatch) {
          notifSnapshotReadyForUidRef.current = uid;
          for (const item of list) {
            pushedNotifIdsRef.current.add(item.id);
          }
        } else if (isOnline) {
          for (const item of list) {
            if (pushedNotifIdsRef.current.has(item.id)) continue;
            pushedNotifIdsRef.current.add(item.id);
            const isOfficer = item.source === 'officer_message' || item.source === 'officer_reply';
            if (item.read || (item.type !== 'urgent' && !isOfficer && item.source !== 'weather')) continue;
            const pushSource = item.source === 'weather' ? 'weather' : isOfficer ? 'officer' : 'alert';
            void aiFetch('/api/device/push', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: `${item.title}. ${item.spokenText || item.body}`.slice(0, 1400),
                source: pushSource,
                urgent: item.type === 'urgent' || item.source === 'weather',
              }),
            }).catch(() => {});
          }
        }
        setNotifications((prev) => {
          const newest = list.find((n) => !n.read && !prev.some((p) => p.id === n.id));
          if (newest && prev.length > 0) {
            setPopupNotif(newest);
            if (newest.type === 'urgent' && !muted) {
              handleSpeak(newest.spokenText || newest.body);
            }
          }
          return list;
        });
      },
      (error) => {
        console.warn('Notification listener error:', error.message);
      }
    );

    return unsub;
  }, [authReady, profile?.uid, profile?.isDemo, isOnline, muted, handleSpeak]);

  // Isolated Demo Mode helpers (NEVER touch Firestore or real farm records)
  const applyDemoBundle = useCallback(
    (targetLang: LanguageCode, speakMessage?: string) => {
      const bundle = createDemoBundle(targetLang);
      setProfile(bundle.profile);
      setCropChecks(bundle.cropChecks);
      setDailySnaps(bundle.dailySnaps);
      setDiary(bundle.diary);
      setLossReports(bundle.lossReports);
      setNotifications(bundle.notifications);
      setOfficerRequests(bundle.officerRequests);
      setWeatherSnapshot(bundle.weatherSnapshot);
      setSprayCheckVisible(false);
      setPopupNotif(null);
      setUndoStack([]);
      setPendingConfirmAction(null);
      setAvatarState('greet');
      if (speakMessage) {
        setLastActionNote(speakMessage);
        setLastReplyText(speakMessage);
        setLastReplyLanguage(targetLang);
      }
    },
    []
  );

  const handleEnterDemo = useCallback(() => {
    demoActiveRef.current = true;
    if (typeof window !== 'undefined' && !isDemoPathname()) {
      window.history.pushState({}, '', '/demo');
    }
    applyDemoBundle(language, t(language, 'demoWelcome'));
    navigateTab('home', false);
  }, [applyDemoBundle, language, navigateTab]);

  // Auto-open isolated Demo Mode when visiting /demo directly, and handle Back/Forward
  useEffect(() => {
    if (isDemoPathname() && !demoActiveRef.current) {
      demoActiveRef.current = true;
      applyDemoBundle(language, t(language, 'demoWelcome'));
    }
    const onPopState = () => {
      if (isDemoPathname() && !demoActiveRef.current) {
        demoActiveRef.current = true;
        applyDemoBundle(language, t(language, 'demoWelcome'));
      } else if (!isDemoPathname() && demoActiveRef.current) {
        demoActiveRef.current = false;
        stopSpeaking();
        setProfile(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleResetDemo = useCallback(() => {
    if (!profile?.isDemo) return;
    demoActiveRef.current = true;
    applyDemoBundle(language, t(language, 'demoResetMsg'));
  }, [profile?.isDemo, applyDemoBundle, language]);

  const handleExitDemo = useCallback(() => {
    if (!profile?.isDemo) return;
    demoActiveRef.current = false;
    stopSpeaking();
    if (typeof window !== 'undefined' && isDemoPathname()) {
      window.history.pushState({}, '', '/');
    }
    setProfile(null);
    setDiary([]);
    setCropChecks([]);
    setDailySnaps([]);
    setLossReports([]);
    setNotifications([]);
    setOfficerRequests([]);
    setWeatherSnapshot(null);
    setSprayCheckVisible(false);
    setPopupNotif(null);
    setLastActionNote('');
    setAvatarState('greet');
    // If a real farmer session exists, reload `/` so their real profile & records reappear cleanly
    if (auth.currentUser && typeof window !== 'undefined') {
      window.location.assign('/');
    }
  }, [profile?.isDemo]);

  const refreshWeatherSnapshot = useCallback(async () => {
    if (!profile || profile.isDemo) return;
    const loc = profile.location;
    if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) {
      navigateTab('weather');
      setLastActionNote('Please confirm your village or GPS location first to check rain and wind.');
      return;
    }
    if (!isOnline) return;
    setWeatherLoading(true);
    try {
      const resp = await fetch(
        `/api/weather?lat=${encodeURIComponent(String(loc.lat))}&lng=${encodeURIComponent(String(loc.lng))}&lang=${language}`
      );
      const data = (await resp.json()) as {
        current?: WeatherSnapshot['current'];
        daily?: WeatherSnapshot['daily'];
        advice?: string[];
        attribution?: string;
        fetchedAt?: string;
      };
      if (resp.ok && data.current && data.daily) {
        const snap: WeatherSnapshot = {
          location: loc,
          current: data.current,
          daily: data.daily,
          advice: data.advice || [],
          attribution: data.attribution || t(language, 'osmAttribution'),
          fetchedAt: data.fetchedAt || new Date().toISOString(),
        };
        setWeatherSnapshot(snap);
        await cacheWeatherSnapshot(snap);
      }
    } catch {
      // keep existing cached snapshot if offline
    } finally {
      setWeatherLoading(false);
    }
  }, [profile, isOnline, language, navigateTab]);

  // Sync authoritative server time offset for streak pre-break reminders
  useEffect(() => {
    if (!isOnline) return;
    fetch('/api/server-time')
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { serverNowMs?: number } | null) => {
        if (j && typeof j.serverNowMs === 'number') {
          setServerTimeOffsetMs(j.serverNowMs - Date.now());
        }
      })
      .catch(() => {});
  }, [isOnline, profile?.uid]);

  // Gentle reminder before a streak breaks (NEVER affects urgent alerts, officer support, or helplines)
  useEffect(() => {
    if (!authReady || !profile) return;
    const reminder = checkStreakReminder({
      streakCount: profile.streakCount ?? 0,
      intervalDays: normalizeStreakInterval(profile.streakIntervalDays ?? 1),
      lastSnapBucket: typeof profile.lastSnapBucket === 'number' ? profile.lastSnapBucket : null,
      lastRemindedBucketKey: profile.streakReminderLastBucket ?? null,
      serverNowMs: Date.now() + serverTimeOffsetMs,
      language,
    });
    if (!reminder.shouldRemind) return;
    const nid = `notif_streak_${Date.now()}`;
    const n: AppNotification = {
      id: nid,
      ownerId: profile.uid,
      type: 'action',
      title: 'Daily Snap streak reminder',
      body: reminder.message,
      spokenText: reminder.message,
      read: false,
      source: 'streak_reminder',
      createdAt: new Date(Date.now() + serverTimeOffsetMs).toISOString(),
    };
    setNotifications((prev) => [n, ...prev]);
    setProfile((prev) => (prev ? { ...prev, streakReminderLastBucket: reminder.bucketKey } : prev));
    if (isOnline && !profile.isDemo) {
      setDoc(doc(db, 'farmers', profile.uid, 'notifications', nid), n).catch(() => {});
      updateDoc(doc(db, 'farmers', profile.uid), {
        streakReminderLastBucket: reminder.bucketKey,
        updatedAt: n.createdAt,
      }).catch(() => {});
    }
  }, [authReady, profile, serverTimeOffsetMs, language, isOnline]);

  // Offline queue sync runner
  const syncOfflineQueue = useCallback(async () => {
    if (!profile || profile.isDemo || !navigator.onLine) return;
    const queue = await listOfflineQueue();
    setPendingSyncCount(queue.length);
    if (queue.length === 0) return;

    for (const item of queue) {
      try {
        if (item.kind === 'loss_report') {
          const r = item.payload as unknown as LossReport;
          await setDoc(doc(db, 'farmers', profile.uid, 'lossReports', r.id), r);
        } else if (item.kind === 'diary_entry') {
          const d = item.payload as unknown as DiaryEntry;
          await setDoc(doc(db, 'farmers', profile.uid, 'diary', d.id), d);
        }
        await removeOfflineQueueItem(item.id);
      } catch {
        // Keep in queue for next retry
      }
    }
    const remaining = await listOfflineQueue();
    setPendingSyncCount(remaining.length);
  }, [profile]);

  useEffect(() => {
    listOfflineQueue().then((q) => setPendingSyncCount(q.length));
    if (isOnline && profile) {
      syncOfflineQueue();
    }
  }, [isOnline, profile, syncOfflineQueue]);

  // Save diary helper
  const addDiaryEntry = useCallback(
    async (entry: Omit<DiaryEntry, 'id' | 'ownerId' | 'createdAt' | 'dateISO' | 'season'> & { season?: string }) => {
      if (!profile) return;
      const now = new Date().toISOString();
      const full: DiaryEntry = {
        id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: profile.uid,
        type: entry.type,
        crop: entry.crop || 'general',
        season: entry.season || getCurrentIndianSeason(),
        title: entry.title,
        summary: entry.summary,
        spokenText: entry.spokenText,
        ...(entry.photoDataUrl ? { photoDataUrl: entry.photoDataUrl } : {}),
        ...(entry.previousPhotoDataUrl ? { previousPhotoDataUrl: entry.previousPhotoDataUrl } : {}),
        ...(entry.details ? { details: entry.details } : {}),
        dateISO: now,
        createdAt: now,
      };
      setDiary((prev) => {
        const next = [full, ...prev];
        if (!profile.isDemo) cacheDiaryEntries(next);
        return next;
      });
      if (isOnline && !profile.isDemo) {
        try {
          await setDoc(doc(db, 'farmers', profile.uid, 'diary', full.id), full);
        } catch (err) {
          console.warn('Diary write fallback to offline cache:', err);
        }
      }
    },
    [profile, isOnline]
  );

  // Increment replyCount cleanly so addressTerm kicks in naturally after 2–3 replies
  const bumpReplyCount = useCallback(async () => {
    if (!profile) return;
    const nextCount = (profile.replyCount || 0) + 1;
    setProfile({ ...profile, replyCount: nextCount });
    if (isOnline && !profile.isDemo) {
      try {
        await updateDoc(doc(db, 'farmers', profile.uid), {
          replyCount: nextCount,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // non-fatal
      }
    }
  }, [profile, isOnline]);

  // Update language preference, stop any old-language audio, and immediately refresh/speak in the new language
  const handleSelectLanguage = useCallback(
    async (lang: LanguageCode, opts?: { announce?: boolean }) => {
      stopSpeaking();
      setLanguage(lang);
      setLastReplyLanguage(lang);
      setSpeechNotice('');
      setLastActionNote('');
      localStorage.setItem(LANG_STORAGE_KEY, lang);

      if (profile?.isDemo) {
        const welcome = t(lang, 'demoWelcome');
        applyDemoBundle(lang, welcome);
        if (opts?.announce) {
          handleSpeak(welcome, lang);
        }
        return;
      }

      if (profile && isOnline) {
        setProfile((prev) => (prev ? { ...prev, language: lang } : prev));
        updateDoc(doc(db, 'farmers', profile.uid), {
          language: lang,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }

      const prevReply = lastReplyText.trim();
      const isBuiltInGreeting =
        !prevReply ||
        ALL_LANGUAGE_CODES.some(
          (code) => t(code, 'homeWelcome').trim() === prevReply || t(code, 'demoWelcome').trim() === prevReply
        );
      if (isBuiltInGreeting || !isOnline || !auth.currentUser) {
        const welcome = t(lang, 'homeWelcome');
        setLastReplyText(welcome);
        setLastReplyLanguage(lang);
        if (opts?.announce) {
          handleSpeak(welcome, lang);
        }
        return;
      }
      try {
        const resp = await aiFetch('/api/ai/translate', {
          method: 'POST',
          body: JSON.stringify({ text: prevReply, targetLanguage: lang }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { translatedText?: string };
          if (data.translatedText) {
            setLastReplyText(data.translatedText);
            setLastReplyLanguage(lang);
            if (opts?.announce) {
              handleSpeak(data.translatedText, lang);
            }
            return;
          }
        }
      } catch {
        // fall through to localized greeting
      }
      const welcome = t(lang, 'homeWelcome');
      setLastReplyText(welcome);
      setLastReplyLanguage(lang);
      if (opts?.announce) {
        handleSpeak(welcome, lang);
      }
    },
    [profile, isOnline, applyDemoBundle, lastReplyText, handleSpeak]
  );

  const handleChangeSpeechSpeed = useCallback((nextSpeed: SpeechSpeed) => {
    saveSpeechSpeed(nextSpeed);
    setSpeechSpeedState(nextSpeed);
  }, []);

  const handleAcknowledgeNotif = useCallback(
    async (notif: AppNotification) => {
      if (!profile) return;
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read: true, acknowledgedAt: now } : n))
      );
      if (popupNotif?.id === notif.id) setPopupNotif(null);
      if (isOnline && !profile.isDemo) {
        try {
          await updateDoc(doc(db, 'farmers', profile.uid, 'notifications', notif.id), {
            read: true,
            acknowledgedAt: now,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `farmers/${profile.uid}/notifications/${notif.id}`);
        }
      }
    },
    [profile, popupNotif, isOnline]
  );

  const handleChangeAddressTerm = useCallback(
    async (term: AddressTerm) => {
      if (!profile) return;
      setProfile((prev) => (prev ? { ...prev, addressTerm: term } : prev));
      if (isOnline && !profile.isDemo) {
        await updateDoc(doc(db, 'farmers', profile.uid), {
          addressTerm: term,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
    },
    [profile, isOnline]
  );

  const handleChangeConsent = async (consent: boolean) => {
    if (!profile) return;
    const now = new Date().toISOString();
    setProfile({ ...profile, officerConsent: consent, officerConsentAt: consent ? now : '' });
    if (isOnline && !profile.isDemo) {
      await updateDoc(doc(db, 'farmers', profile.uid), {
        officerConsent: consent,
        officerConsentAt: consent ? now : '',
        updatedAt: now,
      }).catch(() => {});
    }
  };

  // Push reversible change onto Undo stack
  const pushUndo = useCallback((entry: UndoEntry) => {
    setUndoStack((prev) => [...prev.slice(-14), entry]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) {
        const msg = ts(language, 'undoEmpty');
        setLastActionNote(msg);
        handleSpeak(msg, language);
        return prev;
      }
      const last = prev[prev.length - 1];
      last.undo();
      const msg = ts(language, 'undid', { label: last.label });
      setLastActionNote(msg);
      handleSpeak(msg, language);
      return prev.slice(0, -1);
    });
  }, [handleSpeak, language]);

  // Execute one strictly validated app action
  const executeValidatedAction = useCallback(
    (action: ValidatedAppAction, fromConfirmation = false): string => {
      const tabLabel = (tab: AppTab) => {
        switch (tab) {
          case 'home': return t(language, 'tabHome');
          case 'crop_check': return t(language, 'tabCropCheck');
          case 'crop_advice': return t(language, 'tabCropAdvice');
          case 'weather': return t(language, 'tabWeather');
          case 'diary': return t(language, 'tabDiary');
          case 'notifications': return t(language, 'tabNotifications');
        }
      };
      switch (action.name) {
        case 'open_tab': {
          const prevTab = activeTab;
          const prevSettings = settingsOpen;
          const prevLoss = lossOpen;
          if (action.args.tab === 'settings') {
            setSettingsOpen(true);
            pushUndo({ label: t(language, 'settings'), undo: () => setSettingsOpen(prevSettings) });
            return ts(language, 'openedSettings');
          }
          if (action.args.tab === 'loss_report') {
            setLossOpen(true);
            pushUndo({ label: t(language, 'reportLoss'), undo: () => setLossOpen(prevLoss) });
            return ts(language, 'openedLossReport');
          }
          setSettingsOpen(false);
          setLossOpen(false);
          navigateTab(action.args.tab);
          const lbl = tabLabel(action.args.tab);
          pushUndo({ label: lbl, undo: () => navigateTab(prevTab, false) });
          return ts(language, 'openedTab', { tab: lbl });
        }
        case 'go_back': {
          if (lossOpen) {
            setLossOpen(false);
            return ts(language, 'closedLossReport');
          }
          if (settingsOpen) {
            setSettingsOpen(false);
            return ts(language, 'closedSettings');
          }
          if (tabHistory.length > 0) {
            const prev = tabHistory[tabHistory.length - 1];
            setTabHistory((h) => h.slice(0, -1));
            setActiveTab(prev);
            return ts(language, 'wentBack', { tab: tabLabel(prev) });
          }
          setActiveTab('home');
          return ts(language, 'returnedHome');
        }
        case 'scroll': {
          const prevY = window.scrollY;
          const dir = action.args.direction;
          if (dir === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
          else if (dir === 'bottom') window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
          else if (dir === 'down') window.scrollBy({ top: 420, behavior: 'smooth' });
          else window.scrollBy({ top: -420, behavior: 'smooth' });
          const dirWord =
            dir === 'top'
              ? ts(language, 'dirTop')
              : dir === 'bottom'
                ? ts(language, 'dirBottom')
                : dir === 'down'
                  ? ts(language, 'dirDown')
                  : ts(language, 'dirUp');
          pushUndo({ label: dirWord, undo: () => window.scrollTo({ top: prevY, behavior: 'smooth' }) });
          return ts(language, 'scrolled', { dir: dirWord });
        }
        case 'change_language': {
          const prevLang = language;
          const nextLang = action.args.language;
          const nextMeta = getLanguageMeta(nextLang);
          handleSelectLanguage(nextLang);
          pushUndo({ label: nextMeta.nativeName, undo: () => handleSelectLanguage(prevLang) });
          return ts(nextLang, 'changedLanguage', { lang: nextMeta.nativeName });
        }
        case 'change_theme': {
          const wantsDark = action.args.theme === 'dark' ? true : action.args.theme === 'light' ? false : theme !== 'dark';
          if ((wantsDark && theme !== 'dark') || (!wantsDark && theme === 'dark')) {
            toggleTheme();
            pushUndo({
              label: wantsDark ? ts(language, 'switchedThemeDark') : ts(language, 'switchedThemeLight'),
              undo: () => toggleTheme(),
            });
          }
          return wantsDark ? ts(language, 'switchedThemeDark') : ts(language, 'switchedThemeLight');
        }
        case 'set_mute': {
          const prevMuted = muted;
          if (action.args.muted) stopSpeaking();
          setMuted(action.args.muted);
          pushUndo({
            label: action.args.muted ? t(language, 'mute') : t(language, 'unmute'),
            undo: () => setMuted(prevMuted),
          });
          return action.args.muted ? ts(language, 'voiceMuted') : ts(language, 'voiceUnmuted');
        }
        case 'set_speech_speed': {
          const prevSpeed = speechSpeed;
          handleChangeSpeechSpeed(action.args.speed);
          const speedWord =
            action.args.speed === 'slow'
              ? ts(language, 'speedSlowWord')
              : action.args.speed === 'fast'
                ? ts(language, 'speedFastWord')
                : ts(language, 'speedNormalWord');
          pushUndo({ label: speedWord, undo: () => handleChangeSpeechSpeed(prevSpeed) });
          return ts(language, 'setSpeechSpeed', { speed: speedWord });
        }
        case 'set_address_term': {
          const prevTerm = profile?.addressTerm ?? 'kisan_ji';
          handleChangeAddressTerm(action.args.addressTerm);
          const label =
            action.args.addressTerm === 'bhai'
              ? t(language, 'addressBhai')
              : action.args.addressTerm === 'behen'
                ? t(language, 'addressBehen')
                : t(language, 'addressKisanJi');
          pushUndo({ label, undo: () => handleChangeAddressTerm(prevTerm) });
          return ts(language, 'addressUpdated', { label });
        }
        case 'fill_field': {
          const n = nextNonce();
          if (action.args.form === 'crop_check') navigateTab('crop_check');
          else if (action.args.form === 'crop_advice') navigateTab('crop_advice');
          else if (action.args.form === 'weather') navigateTab('weather');
          else if (action.args.form === 'diary_search') navigateTab('diary');
          else if (action.args.form === 'loss_report') setLossOpen(true);
          setGuidedFillState({ nonce: n, form: action.args.form, field: action.args.field, value: action.args.value });
          return ts(language, 'filledField', { field: action.args.field, value: action.args.value });
        }
        case 'open_camera_or_upload': {
          navigateTab('crop_check');
          setCropCheckHighlight(action.args.mode);
          return action.args.mode === 'camera'
            ? ts(language, 'openedCropCheckCamera')
            : ts(language, 'openedCropCheckUpload');
        }
        case 'replay_answer': {
          if (lastReplyText) {
            handleSpeak(lastReplyText, lastReplyLanguage);
            return ts(language, 'replayingAnswer');
          }
          return ts(language, 'noPreviousAnswer');
        }
        case 'read_notifications': {
          navigateTab('notifications');
          const list = action.args.filter === 'all' ? notifications : notifications.filter((n) => !n.read);
          if (list.length === 0) return ts(language, 'noUnreadNotifications');
          return list
            .slice(0, 3)
            .map((n) => `${n.title}: ${n.body}`)
            .join(' ');
        }
        case 'dismiss_notification': {
          if (action.args.target === 'popup' && popupNotif) {
            handleAcknowledgeNotif(popupNotif);
            return ts(language, 'dismissedPopup');
          }
          if (action.args.target === 'all') {
            notifications.filter((n) => !n.read).forEach((n) => handleAcknowledgeNotif(n));
            return ts(language, 'markedAllRead');
          }
          const latest = notifications.find((n) => !n.read);
          if (latest) {
            handleAcknowledgeNotif(latest);
            return ts(language, 'dismissedNotification', { title: latest.title });
          }
          return ts(language, 'noUnreadToDismiss');
        }
        case 'search_diary': {
          navigateTab('diary');
          setGuidedDiarySearch({
            nonce: nextNonce(),
            query: action.args.query,
            crop: action.args.crop,
            season: action.args.season,
            type: action.args.type,
          });
          return action.args.query
            ? ts(language, 'openedDiaryQuery', { query: action.args.query })
            : ts(language, 'openedDiary');
        }
        case 'submit_form': {
          const n = nextNonce();
          if (action.args.form === 'loss_report') {
            setLossOpen(true);
            setGuidedSubmitState({ form: 'loss_report', nonce: n });
            return fromConfirmation
              ? ts(language, 'openedLossConfirm')
              : ts(language, 'reviewLossFirst');
          }
          if (action.args.form === 'crop_check') {
            navigateTab('crop_check');
            setGuidedSubmitState({ form: 'crop_check', nonce: n });
            return ts(language, 'startedLeafAnalysis');
          }
          if (action.args.form === 'crop_advice') {
            navigateTab('crop_advice');
            setGuidedSubmitState({ form: 'crop_advice', nonce: n });
            return ts(language, 'requestingCropAdvice');
          }
          if (action.args.form === 'weather_search') {
            navigateTab('weather');
            setGuidedSubmitState({ form: 'weather_search', nonce: n });
            return ts(language, 'searchingWeather');
          }
          navigateTab('diary');
          setGuidedSubmitState({ form: 'diary_question', nonce: n });
          return ts(language, 'checkingDiary');
        }
        case 'logout': {
          if (!fromConfirmation) return ts(language, 'confirmBeforeSignOut');
          stopSpeaking();
          setSettingsOpen(false);
          signOut(auth);
          return ts(language, 'signedOut');
        }
        case 'undo_last_action': {
          handleUndo();
          return '';
        }
        default:
          return '';
      }
    },
    [
      activeTab,
      settingsOpen,
      lossOpen,
      tabHistory,
      language,
      theme,
      muted,
      speechSpeed,
      profile,
      lastReplyText,
      lastReplyLanguage,
      notifications,
      popupNotif,
      navigateTab,
      pushUndo,
      handleSelectLanguage,
      toggleTheme,
      handleChangeSpeechSpeed,
      handleChangeAddressTerm,
      handleSpeak,
      handleAcknowledgeNotif,
      handleUndo,
    ]
  );

  // General hybrid voice/text chat + allow-listed function calling handler
  const handleHomeChat = async (text: string) => {
    if (!profile) return;
    setChatDraft('');
    setSafetyBanner(null);

    // Instant client-side undo shortcut
    if (isUndoCommand(text)) {
      handleUndo();
      return;
    }

    // Trigger weather & protective-gear check whenever farmer asks about spraying
    if (textMentionsSprayAdvice(text)) {
      setSprayCheckVisible(true);
      if (!profile.isDemo && !weatherSnapshot) refreshWeatherSnapshot();
    }

    // Demo Mode: respond locally with clearly labelled fictional guidance in selected language
    if (profile.isDemo) {
      const mentionsSpray = textMentionsSprayAdvice(text);
      const demoMsg = mentionsSpray ? t(language, 'demoReplySpray') : t(language, 'demoReplyGeneral');
      setLastReplyText(demoMsg);
      setLastReplyLanguage(language);
      setAvatarState(mentionsSpray ? 'concerned' : 'happy');
      handleSpeak(demoMsg, language);
      return;
    }

    setChatBusy(true);
    setAvatarState('think');
    try {
      const resp = await aiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          language,
          addressTerm: profile.addressTerm,
          replyCount: profile.replyCount,
          context: `Village: ${profile.village}, ${profile.district}, ${profile.state}. Crops: ${profile.mainCrops.join(', ')}. Active tab: ${activeTab}.`,
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        intent?: ReplyIntent;
        avatarMood?: AvatarState;
        replyLanguage?: LanguageCode;
        temporaryLanguageSwitch?: boolean;
        persistDetectedLanguage?: boolean;
        safety?: SafetyEvaluation;
        actions?: ClientAppAction[];
        error?: string;
      };

      const replyLang = isSupportedLanguage(data.replyLanguage) ? data.replyLanguage : language;

      if (data.safety && !data.safety.allowed) {
        setSafetyBanner(data.safety);
        setAvatarState(data.safety.category === 'self_harm' ? 'concerned' : 'ask');
        if (data.safety.replyMessage) handleSpeak(data.safety.replyMessage, replyLang);
        return;
      }

      if (!resp.ok) {
        setLastReplyText(data.error || t(language, 'couldNotAnswer'));
        setLastReplyLanguage(language);
        setAvatarState('concerned');
        return;
      }

      if (data.persistDetectedLanguage && replyLang !== language) {
        handleSelectLanguage(replyLang);
      }

      const performedMessages: string[] = [];
      for (const rawAct of data.actions ?? []) {
        // Defense-in-depth client-side re-validation
        const check = validateModelFunctionCall(rawAct.action.name, rawAct.action.args);
        if (!check.ok) continue;
        if (check.value.requiresConfirmation) {
          setPendingConfirmAction(check.value);
          performedMessages.push(check.value.confirmationPrompt || 'Please confirm this action.');
        } else {
          const msg = executeValidatedAction(check.value.action);
          if (msg) performedMessages.push(msg);
        }
      }

      const spokenText = performedMessages.length > 0
        ? data.reply || performedMessages.join(' ')
        : data.reply || t(replyLang, 'doneText');

      if (performedMessages.length > 0) {
        setLastActionNote(performedMessages.join(' '));
      } else if (data.temporaryLanguageSwitch && replyLang !== language) {
        const tempMeta = getLanguageMeta(replyLang);
        const savedMeta = getLanguageMeta(language);
        setLastActionNote(
          t(language, 'tempReplyNotice')
            .replace('{lang}', tempMeta.nativeName)
            .replace('{saved}', savedMeta.nativeName)
        );
      }

      if (textMentionsSprayAdvice(spokenText)) {
        setSprayCheckVisible(true);
        if (!weatherSnapshot) refreshWeatherSnapshot();
      }

      // Deterministic mapping from reply intent to avatar clip (never random!)
      setAvatarState(data.intent ? intentToAvatarClip(data.intent) : data.avatarMood || 'idle');
      handleSpeak(spokenText, replyLang);
      bumpReplyCount();

      // Save safe farming conversations (not simple undo/scroll commands) to My Diary
      if ((data.actions?.length ?? 0) === 0 && data.reply) {
        addDiaryEntry({
          type: 'conversation',
          crop: profile.mainCrops?.[0] || 'general',
          title: `Asked: ${text.slice(0, 60)}`,
          summary: `Q: ${text}\nA: ${data.reply}`,
          spokenText: data.reply,
        });
      }
    } catch {
      setLastReplyText(t(language, 'offlineReply'));
      setLastReplyLanguage(language);
      setAvatarState('concerned');
    } finally {
      setChatBusy(false);
    }
  };

  const handleWeatherWarning = async (title: string, body: string) => {
    if (!profile) return;
    const existsToday = notifications.some(
      (n) => n.source === 'weather' && n.createdAt.slice(0, 10) === new Date().toISOString().slice(0, 10)
    );
    if (existsToday) return;
    const nid = `notif_wx_${Date.now()}`;
    const n: AppNotification = {
      id: nid,
      ownerId: profile.uid,
      type: 'urgent',
      title,
      body,
      spokenText: body,
      read: false,
      source: 'weather',
      createdAt: new Date().toISOString(),
    };
    setNotifications((prev) => [n, ...prev]);
    setPopupNotif(n);
    addDiaryEntry({
      type: 'weather_warning',
      crop: profile.mainCrops?.[0] || 'general',
      title,
      summary: body,
      spokenText: body,
    });
    if (isOnline && !profile.isDemo) {
      pushedNotifIdsRef.current.add(nid);
      await setDoc(doc(db, 'farmers', profile.uid, 'notifications', nid), n).catch(() => {});
      void aiFetch('/api/device/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `${title}. ${body}`.slice(0, 1400),
          source: 'weather',
          urgent: true,
        }),
      }).catch(() => {});
    }
  };

  const handleConfirmLocation = async (loc: ConfirmedLocation) => {
    if (!profile) return;
    const nextProfile = { ...profile, location: loc, updatedAt: new Date().toISOString() };
    setProfile(nextProfile);
    if (isOnline && !profile.isDemo) {
      await updateDoc(doc(db, 'farmers', profile.uid), {
        location: loc,
        updatedAt: nextProfile.updatedAt,
      }).catch(() => {});
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  // 1. First-screen language selector
  if (!languageChosen) {
    return (
      <LanguageSelector
        selected={language}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSelect={(l) => {
          stopSpeaking();
          setLanguage(l);
          setLastReplyLanguage(l);
          setLastReplyText(t(l, 'homeWelcome'));
          localStorage.setItem(LANG_STORAGE_KEY, l);
        }}
        onContinue={() => {
          localStorage.setItem(LANG_CHOSEN_KEY, 'true');
          setLanguageChosen(true);
          handleSpeak(t(language, 'homeWelcome'), language);
        }}
      />
    );
  }

  // 2. Auth loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--kb-bg)] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-4 border-[var(--kb-primary)] border-t-transparent animate-spin mx-auto" />
          <p className="text-base font-semibold text-[var(--kb-text)]">Loading Avni…</p>
        </div>
      </div>
    );
  }

  // 3. Shared Avatar + Content Layout (used for BOTH login and signed-in app!)
  const navItems: Array<{ id: AppTab; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'home', label: t(language, 'tabHome'), icon: Home },
    { id: 'crop_check', label: t(language, 'tabCropCheck'), icon: Leaf },
    { id: 'crop_advice', label: t(language, 'tabCropAdvice'), icon: Sprout },
    { id: 'weather', label: t(language, 'tabWeather'), icon: CloudSun },
    { id: 'diary', label: t(language, 'tabDiary'), icon: BookOpen },
    { id: 'notifications', label: t(language, 'tabNotifications'), icon: Bell, badge: unreadCount },
  ];

  return (
    <div className="min-h-screen bg-[var(--kb-bg)] text-[var(--kb-text)] flex flex-col">
      {/* Notification slide-in popup */}
      <NotificationPopup
        notification={popupNotif}
        language={language}
        onAcknowledge={handleAcknowledgeNotif}
        onSpeak={handleSpeak}
        onDismissNonUrgent={() => setPopupNotif(null)}
      />

      {/* Flat Khet Bahi Top Bar (NO glassmorphism, NO link to /localGovt anywhere!) */}
      <header className="sticky top-0 z-30 h-16 bg-[var(--kb-surface)] border-b border-[var(--kb-border)] px-4">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateTab('home')}
            className="text-2xl text-[var(--kb-primary)] whitespace-nowrap shrink-0 min-h-[48px] inline-flex items-center"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            Avni
          </button>

          {/* Desktop 6-tab navigation */}
          {profile && (
            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTab(item.id)}
                    className={`relative min-h-[48px] px-3 rounded-[6px] text-sm font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition-colors ${
                      active
                        ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                        : 'bg-transparent text-[var(--kb-text)] border-transparent hover:bg-[var(--kb-surface-alt)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                    {item.badge && item.badge > 0 ? (
                      <span className="ml-0.5 px-1.5 py-0.5 rounded-[4px] bg-[var(--kb-alert)] text-[var(--kb-alert-ink)] text-xs font-bold leading-none tabular-nums">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Primary right zone */}
          <div className="flex items-center gap-2 shrink-0">
            {profile && (
              <button
                type="button"
                onClick={() => setDailySnapOpen(true)}
                aria-label="Open Daily Snap and Streak"
                className="min-h-[48px] px-2.5 sm:px-3 rounded-[6px] border border-[var(--kb-accent)] bg-[var(--kb-warn-bg)] text-[var(--kb-text)] inline-flex items-center gap-1.5 text-sm font-bold whitespace-nowrap shrink-0 tabular-nums"
              >
                <Star className="w-4 h-4 text-[var(--kb-accent)] shrink-0" />
                <span>{profile.streakCount ?? 0}</span>
                {getEarnedStars(Math.max(profile.streakCount ?? 0, profile.longestStreak ?? 0)).length > 0 && (
                  <span className="hidden sm:inline text-xs text-[var(--kb-text-muted)]">
                    ({getEarnedStars(Math.max(profile.streakCount ?? 0, profile.longestStreak ?? 0)).length}★)
                  </span>
                )}
              </button>
            )}
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--kb-accent)] whitespace-nowrap">
                <WifiOff className="w-4 h-4" />
                <span>{t(language, 'offline')}</span>
              </span>
            )}
            {pendingSyncCount > 0 && isOnline && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                className="min-h-[48px] px-2.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] inline-flex items-center gap-1 text-sm font-bold text-[var(--kb-primary)] whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="tabular-nums">{pendingSyncCount}</span>
              </button>
            )}
            <ThemeToggle language={language} theme={theme} onToggle={toggleTheme} />
            {profile && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] inline-flex items-center gap-1.5 text-[var(--kb-text)] hover:border-[var(--kb-primary)] text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <Settings className="w-4 h-4 text-[var(--kb-primary)]" />
                <span className="hidden sm:inline">{t(language, 'settings')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Clearly labelled persistent DEMO MODE banner with one-tap reset */}
      {profile?.isDemo && (
        <div className="bg-[var(--kb-warn-bg)] border-b-2 border-[var(--kb-accent)] px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-start">
            <p className="text-sm font-bold text-[var(--kb-text)]">
              {t(language, 'demoBanner')}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDemo}
                className="min-h-[40px] px-3 rounded-[6px] border border-[var(--kb-accent)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-xs font-bold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(language, 'resetDemo')}</span>
              </button>
              <button
                type="button"
                onClick={handleExitDemo}
                className="min-h-[40px] px-3 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-xs font-bold"
              >
                {t(language, 'exitDemo')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Split */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 pt-4 pb-24 lg:pb-10">
        <div className="flex flex-col sm:flex-row items-start gap-5 lg:gap-8">
          <aside className="w-full sm:w-[220px] lg:w-[320px] xl:w-[350px] shrink-0 sm:sticky sm:top-20">
            <AvatarStage
              state={avatarState}
              isSpeaking={isSpeaking}
              muted={muted}
              onToggleMute={() => {
                if (!muted) stopSpeaking();
                setMuted(!muted);
              }}
              lastReplyText={lastReplyText}
              lastReplyLanguage={lastReplyLanguage}
              onReplayLast={lastReplyText ? () => handleSpeak(lastReplyText, lastReplyLanguage) : undefined}
              speechNotice={speechNotice}
              language={language}
              isNarrowScreen={isNarrowScreen}
              forceCompactForForm={lossOpen || activeTab === 'crop_advice' || activeTab === 'weather'}
              onBubbleModeChange={setIsAvatarBubble}
              pointingDirection={
                isAvatarBubble
                  ? null
                  : avatarState === 'point_left'
                    ? 'left'
                    : avatarState === 'point_right'
                      ? 'right'
                      : avatarState === 'point_down'
                        ? 'down'
                        : null
              }
            />
          </aside>

          <section className="flex-1 min-w-0 w-full">
            {!profile ? (
              <AuthScreen
                language={language}
                onOpenLanguage={() => setLangModalOpen(true)}
                onSignedIn={(p) => {
                  setProfile(p);
                  setLanguage(p.language);
                  setAvatarState('greet');
                  handleSpeak(t(p.language, 'homeWelcome'), p.language);
                }}
                onAvatarState={setAvatarState}
                onSpeak={handleSpeak}
                isNarrowScreen={isNarrowScreen}
                isBubbleMode={isAvatarBubble}
                onEnterDemo={handleEnterDemo}
              />
            ) : (
              <div className="space-y-4">
                {/* Action feedback stamped slip with Undo */}
                {lastActionNote && (
                  <div className="kb-slip-info px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-left">
                    <p className="text-base font-medium text-[var(--kb-text)] flex-1 min-w-[180px]">
                      {lastActionNote}
                    </p>
                    <div className="flex items-center gap-2">
                      {undoStack.length > 0 && (
                        <button
                          type="button"
                          onClick={handleUndo}
                          className="min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center gap-1.5"
                        >
                          <Undo2 className="w-4 h-4" />
                          <span>Undo</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLastActionNote('')}
                        className="min-h-[48px] px-2.5 text-sm font-semibold text-[var(--kb-text-muted)] underline"
                      >
                        {t(language, 'close')}
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === 'home' && (
                  <div className="space-y-5 text-left">
                    {/* Compact ledger header — left aligned, no marketing slogans */}
                    <div className="border-b border-[var(--kb-border)] pb-3">
                      <p className="text-sm font-semibold text-[var(--kb-text-muted)] tabular-nums">
                        {profile.village}, {profile.district} · {profile.landArea} {profile.landUnit}
                      </p>
                      <h1 className="text-3xl text-[var(--kb-primary)] leading-tight mt-0.5">
                        {t(language, 'homeWelcome')}
                      </h1>
                    </div>

                    {/* Overview video card on /demo alongside all existing Demo Mode features */}
                    {profile.isDemo && <DemoOverviewVideo language={language} />}

                    {/* MOST PROMINENT ACTION 1: Voice / Mic command & farming question bar */}
                    <VoiceBar
                      language={language}
                      addressTerm={profile.addressTerm}
                      value={chatDraft}
                      onChange={setChatDraft}
                      onSubmitText={handleHomeChat}
                      onFieldsExtracted={(_fields, clarification, intent) => {
                        if (['self_harm', 'blocked_sexual', 'blocked_flirt', 'blocked_abuse', 'blocked_violence', 'cooldown'].includes(intent)) {
                          setSafetyBanner({
                            allowed: false,
                            category: intent as SafetyEvaluation['category'],
                            replyMessage: clarification,
                          });
                          setAvatarState(intent === 'self_harm' ? 'concerned' : 'ask');
                          if (clarification) handleSpeak(clarification);
                        }
                      }}
                      onListeningChange={(listening) => setAvatarState(listening ? 'listen' : 'idle')}
                      onThinkingChange={(thinking) => setAvatarState(thinking ? 'think' : 'idle')}
                      disabled={chatBusy}
                      safetyBanner={safetyBanner}
                      onClearSafetyBanner={() => setSafetyBanner(null)}
                    />

                    {/* Automatic rain/wind forecast & PPE card whenever spray advice comes up */}
                    {sprayCheckVisible && (
                      <div className="space-y-1.5">
                        <SpraySafetyCard
                          language={language}
                          weatherSnapshot={weatherSnapshot}
                          loading={weatherLoading}
                          onRefreshWeather={profile.isDemo ? undefined : refreshWeatherSnapshot}
                          title={t(language, 'sprayCheckTitle')}
                        />
                        <button
                          type="button"
                          onClick={() => setSprayCheckVisible(false)}
                          className="text-xs font-semibold text-[var(--kb-text-muted)] underline"
                        >
                          {t(language, 'hideSprayCheck')}
                        </button>
                      </div>
                    )}

                    {/* MOST PROMINENT ACTION 2: Primary Crop Check button */}
                    <button
                      type="button"
                      onClick={() => navigateTab('crop_check')}
                      className="w-full min-h-[84px] p-5 rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] border border-[var(--kb-primary)] text-left flex items-center justify-between gap-4 transition-colors"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-12 h-12 rounded-[6px] bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] flex items-center justify-center shrink-0">
                          <Leaf className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xl font-bold leading-snug">{t(language, 'homeQuickCheck')}</div>
                          <div className="text-base opacity-90">{t(language, 'homeQuickCheckDesc')}</div>
                        </div>
                      </div>
                      <ChevronRight className="w-6 h-6 shrink-0" />
                    </button>

                    {/* Live Daily Snap action row */}
                    <button
                      type="button"
                      onClick={() => setDailySnapOpen(true)}
                      className="w-full min-h-[68px] p-4 rounded-[6px] bg-[var(--kb-warn-bg)] hover:bg-[var(--kb-surface-alt)] border border-[var(--kb-accent)] text-left flex items-center justify-between gap-4 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-[6px] bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] flex items-center justify-center shrink-0">
                          <Video className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-lg font-bold text-[var(--kb-text)]">{t(language, 'liveDailySnap')}</div>
                          <div className="text-sm text-[var(--kb-text-muted)] tabular-nums">
                            {t(language, 'liveDailySnapSub')
                              .replace('{count}', String(profile.streakCount ?? 0))
                              .replace('{days}', String(normalizeStreakInterval(profile.streakIntervalDays ?? 1)))}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-[var(--kb-text)] shrink-0" />
                    </button>

                    {/* Secondary farm actions as clean ledger rows (varied layout, no card grid) */}
                    <div className="kb-card divide-y divide-[var(--kb-border)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => navigateTab('crop_advice')}
                        className="w-full min-h-[68px] px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[var(--kb-surface-alt)] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Sprout className="w-6 h-6 text-[var(--kb-ok)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-lg font-bold text-[var(--kb-text)]">{t(language, 'homeQuickAdvice')}</div>
                            <div className="text-sm text-[var(--kb-text-muted)]">{t(language, 'homeQuickAdviceDesc')}</div>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--kb-text-muted)] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => navigateTab('weather')}
                        className="w-full min-h-[68px] px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[var(--kb-surface-alt)] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CloudSun className="w-6 h-6 text-[var(--kb-primary)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-lg font-bold text-[var(--kb-text)]">{t(language, 'homeQuickWeather')}</div>
                            <div className="text-sm text-[var(--kb-text-muted)]">{t(language, 'homeQuickWeatherDesc')}</div>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--kb-text-muted)] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAskOfficerContext({
                            crop: profile.mainCrops?.[0] || 'tomato',
                            fieldName: 'Main field',
                          });
                          setAskOfficerOpen(true);
                        }}
                        className="w-full min-h-[68px] px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[var(--kb-surface-alt)] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Send className="w-6 h-6 text-[var(--kb-primary)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-lg font-bold text-[var(--kb-text)]">{t(language, 'askOfficerBtn')}</div>
                            <div className="text-sm text-[var(--kb-text-muted)]">
                              {t(language, 'askOfficerDesc')}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--kb-text-muted)] shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setLossOpen(true)}
                        className="w-full min-h-[68px] px-5 py-4 text-left flex items-center justify-between gap-4 border-l-4 border-l-[var(--kb-alert)] hover:bg-[var(--kb-surface-alt)] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <AlertTriangle className="w-6 h-6 text-[var(--kb-alert)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-lg font-bold text-[var(--kb-text)]">{t(language, 'homeQuickLoss')}</div>
                            <div className="text-sm text-[var(--kb-text-muted)]">{t(language, 'homeQuickLossDesc')}</div>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--kb-text-muted)] shrink-0" />
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === 'crop_check' && (
                  <CropCheckView
                    profile={profile}
                    language={language}
                    previousChecks={cropChecks}
                    dailySnaps={dailySnaps}
                    weatherSnapshot={weatherSnapshot}
                    onRefreshWeather={profile.isDemo ? undefined : refreshWeatherSnapshot}
                    onAskOfficer={(opts) => {
                      setAskOfficerContext(opts);
                      setAskOfficerOpen(true);
                    }}
                    guidedHighlightMode={cropCheckHighlight}
                    onClearHighlight={() => setCropCheckHighlight(null)}
                    guidedFill={
                      guidedFillState?.form === 'crop_check' ? guidedFillState : null
                    }
                    guidedSubmitNonce={
                      guidedSubmitState.form === 'crop_check' ? guidedSubmitState.nonce : 0
                    }
                    onOpenDailySnap={() => setDailySnapOpen(true)}
                    onSaved={(rec) => {
                      setCropChecks((prev) => [rec, ...prev]);
                      addDiaryEntry({
                        type: 'crop_check',
                        crop: rec.crop,
                        season: rec.season,
                        title: rec.analysis.healthy
                          ? `Healthy ${rec.crop} leaf (${rec.fieldName || 'Main field'})`
                          : `${rec.crop}: ${rec.analysis.likelyDisease || 'Check needed'} (${rec.fieldName || 'Main field'})`,
                        summary: rec.analysis.spokenSummary,
                        spokenText: rec.analysis.spokenSummary,
                        details: {
                          fieldName: rec.fieldName || 'Main field',
                          identifiedCrop: rec.identifiedCrop || rec.crop,
                          confidence: rec.analysis.confidence,
                          severity: rec.analysis.severity,
                          remedySource: rec.remedy ? 'checked_remedy_table' : 'none',
                        },
                        photoDataUrl: rec.photoDataUrl,
                        previousPhotoDataUrl: rec.previousPhotoDataUrl,
                      });
                    }}
                    onAvatarState={setAvatarState}
                    onSpeak={handleSpeak}
                    onSafetyEvent={(s) => {
                      setSafetyBanner(s);
                      navigateTab('home');
                    }}
                    onReplyCountBump={bumpReplyCount}
                    isOnline={isOnline}
                  />
                )}

                {activeTab === 'crop_advice' && (
                  <CropAdviceView
                    profile={profile}
                    language={language}
                    guidedFill={
                      guidedFillState?.form === 'crop_advice' ? guidedFillState : null
                    }
                    guidedSubmitNonce={
                      guidedSubmitState.form === 'crop_advice' ? guidedSubmitState.nonce : 0
                    }
                    onSaveToDiary={(title, summary, spoken, crop, details) => {
                      addDiaryEntry({
                        type: 'crop_advice',
                        crop,
                        title,
                        summary,
                        spokenText: spoken,
                        details,
                      });
                    }}
                    onAvatarState={setAvatarState}
                    onSpeak={handleSpeak}
                    onSafetyEvent={(s) => {
                      setSafetyBanner(s);
                      navigateTab('home');
                    }}
                    onReplyCountBump={bumpReplyCount}
                    isOnline={isOnline}
                  />
                )}

                {activeTab === 'weather' && (
                  <WeatherView
                    profile={profile}
                    language={language}
                    guidedFill={
                      guidedFillState?.form === 'weather' ? guidedFillState : null
                    }
                    guidedSubmitNonce={
                      guidedSubmitState.form === 'weather_search' ? guidedSubmitState.nonce : 0
                    }
                    onConfirmLocation={handleConfirmLocation}
                    onWeatherWarning={handleWeatherWarning}
                    onAvatarState={setAvatarState}
                    onSpeak={handleSpeak}
                    isOnline={isOnline}
                    initialSnapshot={weatherSnapshot}
                    onSnapshotLoaded={(snap) => setWeatherSnapshot(snap)}
                  />
                )}

                {activeTab === 'diary' && (
                  <DiaryView
                    profile={profile}
                    language={language}
                    entries={diary}
                    isOnline={isOnline}
                    guidedSearch={guidedDiarySearch}
                    guidedFill={
                      guidedFillState?.form === 'diary_search' ? guidedFillState : null
                    }
                    guidedSubmitNonce={
                      guidedSubmitState.form === 'diary_question' ? guidedSubmitState.nonce : 0
                    }
                    onAvatarState={setAvatarState}
                    onSpeak={handleSpeak}
                    onSafetyEvent={(s) => {
                      setSafetyBanner(s);
                      navigateTab('home');
                    }}
                  />
                )}

                {activeTab === 'notifications' && (
                  <NotificationsView
                    language={language}
                    notifications={notifications}
                    officerRequests={officerRequests}
                    onOpenAskOfficer={() => {
                      setAskOfficerContext({
                        crop: profile.mainCrops?.[0] || 'tomato',
                        fieldName: 'Main field',
                      });
                      setAskOfficerOpen(true);
                    }}
                    onAcknowledge={handleAcknowledgeNotif}
                    onSpeak={handleSpeak}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Flat Khet Bahi Mobile bottom tab bar */}
      {profile && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--kb-surface)] border-t border-[var(--kb-border)] pb-safe">
          <div className="grid grid-cols-6 min-h-[60px] items-stretch">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTab(item.id)}
                  className={`relative min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors border-t-2 ${
                    active
                      ? 'text-[var(--kb-primary)] border-t-[var(--kb-primary)] bg-[var(--kb-surface-alt)]/50'
                      : 'text-[var(--kb-text-muted)] border-t-transparent'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-bold leading-tight truncate max-w-full">
                    {item.label}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-[4px] bg-[var(--kb-alert)] text-[var(--kb-alert-ink)] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Voice Action Confirmation Modal (logout, loss report submit, sending data) */}
      {pendingConfirmAction && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="kb-card max-w-md w-full p-6 space-y-4 text-left">
            <h2 className="text-2xl text-[var(--kb-primary)] leading-tight">{ts(language, 'pleaseConfirm')}</h2>
            <p className="text-base text-[var(--kb-text)] leading-relaxed">
              {pendingConfirmAction.confirmationPrompt || ts(language, 'confirmActionPrompt')}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingConfirmAction(null);
                  setLastActionNote(ts(language, 'actionCancelled'));
                  handleSpeak(ts(language, 'cancelled'), language);
                }}
                className="min-h-[48px] rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-base font-bold inline-flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>{t(language, 'cancel')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = pendingConfirmAction.action;
                  const speakTargetLang = act.name === 'change_language' ? act.args.language : language;
                  setPendingConfirmAction(null);
                  const msg = executeValidatedAction(act, true);
                  if (msg) {
                    setLastActionNote(msg);
                    handleSpeak(msg, speakTargetLang);
                  }
                }}
                className="min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{ts(language, 'confirmBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loss Report Modal */}
      {profile && (
        <LossReportModal
          open={lossOpen}
          onClose={() => setLossOpen(false)}
          profile={profile}
          language={language}
          existingReports={lossReports}
          guidedFill={guidedFillState?.form === 'loss_report' ? guidedFillState : null}
          guidedReviewNonce={guidedSubmitState.form === 'loss_report' ? guidedSubmitState.nonce : 0}
          onSaved={(report, queued) => {
            setLossReports((prev) => [report, ...prev]);
            if (queued) setPendingSyncCount((c) => c + 1);
            addDiaryEntry({
              type: 'loss_report',
              crop: report.crop,
              season: report.season,
              title: `Loss report: ${report.crop} (Score ${report.breakdown.score})`,
              summary: `${report.areaLost}/${report.sownArea} ${report.unit} lost due to ${report.cause}. ${
                report.alertSentToOfficer
                  ? 'Officer alert sent.'
                  : report.alertBlockedReason || 'Saved privately.'
              }${queued ? ' (Queued offline)' : ''}`,
              spokenText: report.alertSentToOfficer
                ? t(language, 'alertSentHonest')
                : report.alertBlockedReason || `Loss report saved with distress score ${report.breakdown.score}.`,
              photoDataUrl: report.photoDataUrl,
            });
          }}
          onAvatarState={setAvatarState}
          onSpeak={handleSpeak}
          isOnline={isOnline}
        />
      )}

      {/* Settings Drawer */}
      {profile && (
        <SettingsDrawer
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          profile={profile}
          language={language}
          muted={muted}
          speechSpeed={speechSpeed}
          isOnline={isOnline}
          pendingSyncCount={pendingSyncCount}
          enhancedThemeUnlocked={enhancedUnlocked || Boolean(profile.enhancedThemeUnlocked)}
          enhancedThemeEnabled={enhancedEnabled}
          onToggleEnhancedTheme={(enabled) => {
            setEnhancedEnabled(enabled);
            if (isOnline && !profile.isDemo) {
              updateDoc(doc(db, 'farmers', profile.uid), {
                enhancedThemeEnabled: enabled,
                updatedAt: new Date().toISOString(),
              }).catch(() => {});
            }
          }}
          onChangeStreakInterval={(days: StreakIntervalDays) => {
            setProfile((prev) => (prev ? { ...prev, streakIntervalDays: days } : prev));
            if (isOnline && !profile.isDemo) {
              updateDoc(doc(db, 'farmers', profile.uid), {
                streakIntervalDays: days,
                updatedAt: new Date().toISOString(),
              }).catch(() => {});
            }
          }}
          onSyncNow={syncOfflineQueue}
          onChangeLanguage={(lang) => handleSelectLanguage(lang, { announce: true })}
          onChangeAddressTerm={handleChangeAddressTerm}
          onChangeConsent={handleChangeConsent}
          onChangeSpeechSpeed={handleChangeSpeechSpeed}
          onToggleMute={() => {
            if (!muted) stopSpeaking();
            setMuted(!muted);
          }}
          onSignOut={() => {
            stopSpeaking();
            setSettingsOpen(false);
            if (profile.isDemo) {
              handleExitDemo();
              return;
            }
            signOut(auth);
          }}
          canInstallPwa={Boolean(installEvent)}
          onInstallPwa={async () => {
            if (!installEvent) return;
            await installEvent.prompt();
            setInstallEvent(null);
          }}
        />
      )}

      {/* Live-camera-only Daily Snap Modal */}
      {profile && (
        <DailySnapModal
          open={dailySnapOpen}
          onClose={() => setDailySnapOpen(false)}
          profile={profile}
          language={language}
          isOnline={isOnline}
          weatherSnapshot={weatherSnapshot}
          onRefreshWeather={profile.isDemo ? undefined : refreshWeatherSnapshot}
          onAvatarState={setAvatarState}
          onSpeak={handleSpeak}
          onSafetyEvent={(s) => {
            setSafetyBanner(s);
            setDailySnapOpen(false);
            navigateTab('home');
          }}
          onReplyCountBump={bumpReplyCount}
          onCompleted={({ record, streakUpdate, serverTimeISO }) => {
            setDailySnaps((prev) => [record, ...prev]);
            setProfile((prev) =>
              prev
                ? {
                    ...prev,
                    streakCount: streakUpdate.nextStreak,
                    longestStreak: streakUpdate.nextLongestStreak,
                    lastSnapServerAt: serverTimeISO,
                    lastSnapBucket: streakUpdate.currentBucket,
                    streakStars: streakUpdate.starsEarned,
                    enhancedThemeUnlocked: streakUpdate.enhancedThemeUnlocked,
                    ...(streakUpdate.newlyUnlockedTheme ? { enhancedThemeEnabled: true } : {}),
                  }
                : prev
            );
            if (streakUpdate.enhancedThemeUnlocked) {
              markEnhancedUnlocked(streakUpdate.newlyUnlockedTheme);
            }
            addDiaryEntry({
              type: 'crop_check',
              crop: record.crop,
              title: `Daily Snap: ${record.crop} (${record.fieldName})`,
              summary: `${record.analysis.spokenSummary}\nAction: ${record.actionPromptLabel}. Confidence: ${record.analysis.confidence}, Severity: ${record.analysis.severity}.`,
              spokenText: record.analysis.spokenSummary,
              details: {
                sourceType: 'daily_snap',
                fieldName: record.fieldName,
                actionPrompt: record.actionPromptLabel,
                serverTimeISO,
                streakCredited: record.streakCredited,
                streakCountAfter: record.streakCountAfter,
                ...(record.gps ? { gps: record.gps } : {}),
              },
              photoDataUrl: record.thumbnailDataUrl,
            });
          }}
        />
      )}

      {/* Ask an Officer Modal (explicit consent required before sharing photo/history) */}
      {profile && (
        <AskOfficerModal
          language={language}
          open={askOfficerOpen}
          onClose={() => setAskOfficerOpen(false)}
          profile={profile}
          isOnline={isOnline}
          initialCrop={askOfficerContext.crop}
          initialFieldName={askOfficerContext.fieldName}
          initialPhotoDataUrl={askOfficerContext.photoDataUrl}
          cropChecks={cropChecks}
          dailySnaps={dailySnaps}
          onSpeak={handleSpeak}
          onSubmitted={(req) => {
            setOfficerRequests((prev) => [req, ...prev]);
            if (profile.isDemo) {
              const demoReplyNotif: AppNotification = {
                id: `demo_notif_q_${Date.now()}`,
                ownerId: profile.uid,
                type: 'info',
                title: `[DEMO] Question saved: ${req.crop} (${req.fieldName})`,
                body: `Fictional demo mode recorded your question (${req.sharePhoto ? 'photo included' : 'no photo'}, ${req.shareHistory ? 'history included' : 'no history'}). Real officers were not notified.`,
                spokenText: 'Demo question saved locally.',
                read: false,
                source: 'demo_officer_request',
                createdAt: new Date().toISOString(),
              };
              setNotifications((prev) => [demoReplyNotif, ...prev]);
            }
          }}
        />
      )}

      {/* Language switcher modal (from login screen) */}
      {langModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <LanguageSelector
            selected={language}
            isModal
            theme={theme}
            onToggleTheme={toggleTheme}
            onSelect={(l) => {
              stopSpeaking();
              setLanguage(l);
              setLastReplyLanguage(l);
              setLastReplyText(t(l, 'homeWelcome'));
              localStorage.setItem(LANG_STORAGE_KEY, l);
            }}
            onContinue={() => {
              setLangModalOpen(false);
              handleSpeak(t(language, 'homeWelcome'), language);
            }}
          />
        </div>
      )}
    </div>
  );
}

export default function App() {
  const isOfficerRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.toLowerCase().startsWith('/localgovt');

  return (
    <ErrorBoundary>
      {isOfficerRoute ? <LocalGovtPage /> : <FarmerApp />}
    </ErrorBoundary>
  );
}
