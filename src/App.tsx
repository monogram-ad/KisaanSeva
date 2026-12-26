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
  listOfflineQueue,
  readCachedDiaryEntries,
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
  DiaryEntry,
  FarmerProfile,
  LanguageCode,
  LossReport,
  SafetyEvaluation,
} from './shared/types.ts';
import { t } from './i18n/translations.ts';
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

function FarmerApp() {
  const { theme, toggleTheme } = useTheme();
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
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [tabHistory, setTabHistory] = useState<AppTab[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lossOpen, setLossOpen] = useState(false);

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
  const [lossReports, setLossReports] = useState<LossReport[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [popupNotif, setPopupNotif] = useState<AppNotification | null>(null);

  // PWA install prompt
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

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
        setProfile(null);
        setDiary([]);
        setCropChecks([]);
        setLossReports([]);
        setNotifications([]);
        setUndoStack([]);
        setLastActionNote('');
        setPendingConfirmAction(null);
        setAuthReady(true);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'farmers', user.uid));
        if (snap.exists()) {
          const data = snap.data() as FarmerProfile;
          setProfile(data);
          setLanguage(data.language || language);
          const welcome = t(data.language || language, 'homeWelcome');
          setLastReplyText(welcome);
        }
      } catch {
        // Ignore transient profile load errors; keep auth ready
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load farmer data & live notifications listener once authenticated
  useEffect(() => {
    if (!authReady || !profile) return;
    const uid = profile.uid;

    // Load cached diary immediately for offline-first readability
    readCachedDiaryEntries(uid).then((cached) => {
      if (cached.length > 0) setDiary(cached);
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

      getDocs(query(collection(db, 'farmers', uid, 'lossReports'), orderBy('createdAt', 'desc'), limit(40)))
        .then((snap) => setLossReports(snap.docs.map((d) => d.data() as LossReport)))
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
  }, [authReady, profile?.uid, isOnline, muted, handleSpeak]);

  // Offline queue sync runner
  const syncOfflineQueue = useCallback(async () => {
    if (!profile || !navigator.onLine) return;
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
        cacheDiaryEntries(next);
        return next;
      });
      if (isOnline) {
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
    if (isOnline) {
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

  // Update language preference
  const handleSelectLanguage = useCallback(
    async (lang: LanguageCode) => {
      setLanguage(lang);
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      if (profile && isOnline) {
        setProfile((prev) => (prev ? { ...prev, language: lang } : prev));
        try {
          await updateDoc(doc(db, 'farmers', profile.uid), {
            language: lang,
            updatedAt: new Date().toISOString(),
          });
        } catch {
          // non-fatal
        }
      }
    },
    [profile, isOnline]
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
      if (isOnline) {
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
      if (isOnline) {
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
    if (isOnline) {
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
        const msg = 'Nothing to undo right now.';
        setLastActionNote(msg);
        handleSpeak(msg);
        return prev;
      }
      const last = prev[prev.length - 1];
      last.undo();
      const msg = `Undid: ${last.label}`;
      setLastActionNote(msg);
      handleSpeak(msg);
      return prev.slice(0, -1);
    });
  }, [handleSpeak]);

  // Execute one strictly validated app action
  const executeValidatedAction = useCallback(
    (action: ValidatedAppAction, fromConfirmation = false): string => {
      switch (action.name) {
        case 'open_tab': {
          const prevTab = activeTab;
          const prevSettings = settingsOpen;
          const prevLoss = lossOpen;
          if (action.args.tab === 'settings') {
            setSettingsOpen(true);
            pushUndo({ label: 'Opened Settings', undo: () => setSettingsOpen(prevSettings) });
            return 'Opened settings.';
          }
          if (action.args.tab === 'loss_report') {
            setLossOpen(true);
            pushUndo({ label: 'Opened Loss Report', undo: () => setLossOpen(prevLoss) });
            return 'Opened the crop loss report form.';
          }
          setSettingsOpen(false);
          setLossOpen(false);
          navigateTab(action.args.tab);
          pushUndo({ label: `Opened ${action.args.tab}`, undo: () => navigateTab(prevTab, false) });
          return `Opened ${action.args.tab.replace('_', ' ')}.`;
        }
        case 'go_back': {
          if (lossOpen) {
            setLossOpen(false);
            return 'Closed the loss report form.';
          }
          if (settingsOpen) {
            setSettingsOpen(false);
            return 'Closed settings.';
          }
          if (tabHistory.length > 0) {
            const prev = tabHistory[tabHistory.length - 1];
            setTabHistory((h) => h.slice(0, -1));
            setActiveTab(prev);
            return `Went back to ${prev.replace('_', ' ')}.`;
          }
          setActiveTab('home');
          return 'Returned to home.';
        }
        case 'scroll': {
          const prevY = window.scrollY;
          const dir = action.args.direction;
          if (dir === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
          else if (dir === 'bottom') window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
          else if (dir === 'down') window.scrollBy({ top: 420, behavior: 'smooth' });
          else window.scrollBy({ top: -420, behavior: 'smooth' });
          pushUndo({ label: `Scrolled ${dir}`, undo: () => window.scrollTo({ top: prevY, behavior: 'smooth' }) });
          return `Scrolled ${dir}.`;
        }
        case 'change_language': {
          const prevLang = language;
          handleSelectLanguage(action.args.language);
          pushUndo({ label: `Changed language to ${action.args.language}`, undo: () => handleSelectLanguage(prevLang) });
          return `Changed language to ${action.args.language}.`;
        }
        case 'change_theme': {
          const wantsDark = action.args.theme === 'dark' ? true : action.args.theme === 'light' ? false : theme !== 'dark';
          if ((wantsDark && theme !== 'dark') || (!wantsDark && theme === 'dark')) {
            toggleTheme();
            pushUndo({ label: `Switched to ${wantsDark ? 'dark' : 'light'} theme`, undo: () => toggleTheme() });
          }
          return `Switched to ${wantsDark ? 'dark' : 'light'} theme.`;
        }
        case 'set_mute': {
          const prevMuted = muted;
          if (action.args.muted) stopSpeaking();
          setMuted(action.args.muted);
          pushUndo({ label: action.args.muted ? 'Muted voice' : 'Unmuted voice', undo: () => setMuted(prevMuted) });
          return action.args.muted ? 'Voice muted.' : 'Voice turned back on.';
        }
        case 'set_speech_speed': {
          const prevSpeed = speechSpeed;
          handleChangeSpeechSpeed(action.args.speed);
          pushUndo({ label: `Speech speed ${action.args.speed}`, undo: () => handleChangeSpeechSpeed(prevSpeed) });
          return `Set speech speed to ${action.args.speed}.`;
        }
        case 'set_address_term': {
          const prevTerm = profile?.addressTerm ?? 'kisan_ji';
          handleChangeAddressTerm(action.args.addressTerm);
          pushUndo({ label: `Address term updated`, undo: () => handleChangeAddressTerm(prevTerm) });
          const label = action.args.addressTerm === 'bhai' ? 'Bhai' : action.args.addressTerm === 'behen' ? 'Behen' : 'Kisan ji';
          return `I will call you ${label}.`;
        }
        case 'fill_field': {
          const n = nextNonce();
          if (action.args.form === 'crop_check') navigateTab('crop_check');
          else if (action.args.form === 'crop_advice') navigateTab('crop_advice');
          else if (action.args.form === 'weather') navigateTab('weather');
          else if (action.args.form === 'diary_search') navigateTab('diary');
          else if (action.args.form === 'loss_report') setLossOpen(true);
          setGuidedFillState({ nonce: n, form: action.args.form, field: action.args.field, value: action.args.value });
          return `Filled ${action.args.field} with "${action.args.value}".`;
        }
        case 'open_camera_or_upload': {
          navigateTab('crop_check');
          setCropCheckHighlight(action.args.mode);
          return action.args.mode === 'camera'
            ? 'Opened Crop Check. Tap here on the camera button to take a leaf photo.'
            : 'Opened Crop Check. Tap here on the upload button to choose a leaf photo.';
        }
        case 'replay_answer': {
          if (lastReplyText) {
            handleSpeak(lastReplyText);
            return 'Replaying last answer.';
          }
          return 'There is no previous answer to replay yet.';
        }
        case 'read_notifications': {
          navigateTab('notifications');
          const list = action.args.filter === 'all' ? notifications : notifications.filter((n) => !n.read);
          if (list.length === 0) return 'You have no unread notifications.';
          return list
            .slice(0, 3)
            .map((n) => `${n.title}: ${n.body}`)
            .join(' ');
        }
        case 'dismiss_notification': {
          if (action.args.target === 'popup' && popupNotif) {
            handleAcknowledgeNotif(popupNotif);
            return 'Dismissed the popup notification.';
          }
          if (action.args.target === 'all') {
            notifications.filter((n) => !n.read).forEach((n) => handleAcknowledgeNotif(n));
            return 'Marked all notifications as read.';
          }
          const latest = notifications.find((n) => !n.read);
          if (latest) {
            handleAcknowledgeNotif(latest);
            return `Dismissed notification: ${latest.title}.`;
          }
          return 'No unread notifications to dismiss.';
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
          return `Opened your diary${action.args.query ? ` and searched for "${action.args.query}"` : ''}.`;
        }
        case 'submit_form': {
          const n = nextNonce();
          if (action.args.form === 'loss_report') {
            setLossOpen(true);
            setGuidedSubmitState({ form: 'loss_report', nonce: n });
            return fromConfirmation
              ? 'Opened the final loss report confirmation screen.'
              : 'Please review and confirm your loss report first.';
          }
          if (action.args.form === 'crop_check') {
            navigateTab('crop_check');
            setGuidedSubmitState({ form: 'crop_check', nonce: n });
            return 'Started analyzing your selected leaf photo.';
          }
          if (action.args.form === 'crop_advice') {
            navigateTab('crop_advice');
            setGuidedSubmitState({ form: 'crop_advice', nonce: n });
            return 'Requesting crop advice.';
          }
          if (action.args.form === 'weather_search') {
            navigateTab('weather');
            setGuidedSubmitState({ form: 'weather_search', nonce: n });
            return 'Searching weather for that place.';
          }
          navigateTab('diary');
          setGuidedSubmitState({ form: 'diary_question', nonce: n });
          return 'Checking your diary records.';
        }
        case 'logout': {
          if (!fromConfirmation) return 'Please confirm before signing out.';
          stopSpeaking();
          setSettingsOpen(false);
          signOut(auth);
          return 'Signed out of Kisan Mitra.';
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
        setLastReplyText(data.error || 'I could not answer right now. Please retry.');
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
        : data.reply || 'Done.';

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
      setLastReplyText('You appear offline. Your diary stays readable offline; please retry when connected.');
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
    if (isOnline) {
      await setDoc(doc(db, 'farmers', profile.uid, 'notifications', nid), n).catch(() => {});
    }
  };

  const handleConfirmLocation = async (loc: ConfirmedLocation) => {
    if (!profile) return;
    const nextProfile = { ...profile, location: loc, updatedAt: new Date().toISOString() };
    setProfile(nextProfile);
    if (isOnline) {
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
          setLanguage(l);
          localStorage.setItem(LANG_STORAGE_KEY, l);
        }}
        onContinue={() => {
          localStorage.setItem(LANG_CHOSEN_KEY, 'true');
          setLanguageChosen(true);
          handleSpeak(t(language, 'homeWelcome'));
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
          <p className="text-base font-semibold text-[var(--kb-text)]">Loading Kisan Mitra…</p>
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
            Kisan Mitra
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
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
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
                  setAvatarState('greet');
                  handleSpeak(t(p.language, 'homeWelcome'));
                }}
                onAvatarState={setAvatarState}
                onSpeak={handleSpeak}
                isNarrowScreen={isNarrowScreen}
                isBubbleMode={isAvatarBubble}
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
                    guidedHighlightMode={cropCheckHighlight}
                    onClearHighlight={() => setCropCheckHighlight(null)}
                    guidedFill={
                      guidedFillState?.form === 'crop_check' ? guidedFillState : null
                    }
                    guidedSubmitNonce={
                      guidedSubmitState.form === 'crop_check' ? guidedSubmitState.nonce : 0
                    }
                    onSaved={(rec) => {
                      setCropChecks((prev) => [rec, ...prev]);
                      addDiaryEntry({
                        type: 'crop_check',
                        crop: rec.crop,
                        season: rec.season,
                        title: rec.analysis.healthy
                          ? `Healthy ${rec.crop} leaf`
                          : `${rec.crop}: ${rec.analysis.likelyDisease || 'Check needed'}`,
                        summary: rec.analysis.spokenSummary,
                        spokenText: rec.analysis.spokenSummary,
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
            <h2 className="text-2xl text-[var(--kb-primary)] leading-tight">Please confirm</h2>
            <p className="text-base text-[var(--kb-text)] leading-relaxed">
              {pendingConfirmAction.confirmationPrompt || 'Do you want to proceed with this action?'}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingConfirmAction(null);
                  setLastActionNote('Action cancelled.');
                  handleSpeak('Cancelled.');
                }}
                className="min-h-[48px] rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-base font-bold inline-flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = pendingConfirmAction.action;
                  setPendingConfirmAction(null);
                  const msg = executeValidatedAction(act, true);
                  if (msg) {
                    setLastActionNote(msg);
                    handleSpeak(msg);
                  }
                }}
                className="min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Confirm</span>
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
          onSyncNow={syncOfflineQueue}
          onChangeLanguage={handleSelectLanguage}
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

      {/* Language switcher modal (from login screen) */}
      {langModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <LanguageSelector
            selected={language}
            isModal
            theme={theme}
            onToggleTheme={toggleTheme}
            onSelect={(l) => {
              setLanguage(l);
              localStorage.setItem(LANG_STORAGE_KEY, l);
            }}
            onContinue={() => setLangModalOpen(false)}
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
