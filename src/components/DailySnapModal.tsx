import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Video,
  X,
  RotateCcw,
  MapPin,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Star,
  RefreshCw,
  WifiOff,
  Phone,
  Volume2,
} from 'lucide-react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { aiFetch } from '../lib/authFetch.ts';
import { getCurrentIndianSeason } from '../shared/distressConfig.ts';
import { KISAN_CALL_CENTRE, UNVERIFIED_NOTICE } from '../shared/remedies.ts';
import { intentToAvatarClip, normalizeCropValue } from '../shared/canonicalValues.ts';
import {
  arePerceptualHashesTooSimilar,
  DAILY_SNAP_MAX_SECONDS,
  DAILY_SNAP_MIN_SECONDS,
  ENHANCED_THEME_UNLOCK_STREAK,
  getEarnedStars,
  normalizeStreakInterval,
  pickRandomSnapPrompt,
  STREAK_STAR_MILESTONES,
  type SnapActionPrompt,
  type StreakIntervalDays,
  type StreakUpdateResult,
} from '../shared/snapAndStreak.ts';
import type {
  AvatarState,
  CropCheckAnalysis,
  DailySnapRecord,
  FarmerProfile,
  LanguageCode,
  RemedyEntry,
  ReplyIntent,
  SafetyEvaluation,
  WeatherSnapshot,
} from '../shared/types.ts';
import { t } from '../i18n/translations.ts';
import { SpraySafetyCard } from './SpraySafetyCard.tsx';

interface DailySnapModalProps {
  open: boolean;
  onClose: () => void;
  profile: FarmerProfile;
  language: LanguageCode;
  isOnline: boolean;
  weatherSnapshot?: WeatherSnapshot | null;
  onRefreshWeather?: () => void;
  onCompleted: (params: {
    record: DailySnapRecord;
    streakUpdate: StreakUpdateResult;
    serverTimeISO: string;
  }) => void;
  onAvatarState: (state: AvatarState) => void;
  onSpeak: (text: string) => void;
  onSafetyEvent: (safety: SafetyEvaluation) => void;
  onReplyCountBump: () => void;
}

const CROP_OPTIONS = [
  { id: 'tomato', label: 'Tomato' },
  { id: 'potato', label: 'Potato' },
  { id: 'wheat', label: 'Wheat' },
  { id: 'rice', label: 'Rice' },
  { id: 'cotton', label: 'Cotton' },
  { id: 'other', label: 'Other crop' },
];

type Phase = 'ready' | 'recording' | 'processing' | 'error' | 'done';

/** Compute a simple 64-bit average perceptual hash (16 hex chars) on a canvas image */
function computeAHash(source: HTMLVideoElement | HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 8;
  const ctx = c.getContext('2d');
  if (!ctx) return '0000000000000000';
  ctx.drawImage(source, 0, 0, 8, 8);
  const data = ctx.getImageData(0, 0, 8, 8).data;
  const gray: number[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray.push(g);
    sum += g;
  }
  const avg = sum / gray.length;
  let bits = '';
  for (const g of gray) {
    bits += g >= avg ? '1' : '0';
  }
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

/** Extract evenly spaced JPEG frames + 1 tiny thumbnail from an in-memory video Blob, then discard video immediately */
async function extractFramesAndDiscardVideo(blob: Blob, targetCount = 4): Promise<{
  frames: string[];
  frameHashes: string[];
  thumbnailDataUrl: string;
  durationSec: number;
}> {
  const videoUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = videoUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Video frame load timed out.')), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Could not decode recorded camera clip.'));
      };
    });

    const rawDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : DAILY_SNAP_MIN_SECONDS;
    const durationSec = Math.min(DAILY_SNAP_MAX_SECONDS + 1, Math.max(0.5, rawDur));
    const width = Math.min(512, video.videoWidth || 480);
    const height = Math.max(240, Math.round(((video.videoHeight || 360) * width) / (video.videoWidth || 480)));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not prepare frame canvas.');

    const frames: string[] = [];
    const frameHashes: string[] = [];
    let thumbnailDataUrl = '';

    for (let i = 0; i < targetCount; i++) {
      const fraction = targetCount === 1 ? 0.5 : (i + 0.5) / targetCount;
      const seekTime = Math.min(Math.max(0.05, durationSec * fraction), Math.max(0.1, durationSec - 0.05));

      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => resolve(), 1500);
        const onSeeked = () => {
          window.clearTimeout(timeout);
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
        try {
          video.currentTime = seekTime;
        } catch {
          window.clearTimeout(timeout);
          resolve();
        }
      });

      ctx.drawImage(video, 0, 0, width, height);
      frames.push(canvas.toDataURL('image/jpeg', 0.65));
      frameHashes.push(computeAHash(canvas));

      if (i === Math.floor(targetCount / 2)) {
        const tw = Math.min(280, width);
        const th = Math.round((height * tw) / width);
        const tCanvas = document.createElement('canvas');
        tCanvas.width = tw;
        tCanvas.height = th;
        const tCtx = tCanvas.getContext('2d');
        if (tCtx) {
          tCtx.drawImage(canvas, 0, 0, tw, th);
          thumbnailDataUrl = tCanvas.toDataURL('image/jpeg', 0.55);
        }
      }
    }

    if (!thumbnailDataUrl && frames[0]) thumbnailDataUrl = frames[0];
    return { frames, frameHashes, thumbnailDataUrl, durationSec };
  } finally {
    // Immediately release video memory & blob URL — video is NEVER saved or uploaded!
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(videoUrl);
  }
}

export function DailySnapModal({
  open,
  onClose,
  profile,
  language,
  isOnline,
  onCompleted,
  weatherSnapshot = null,
  onRefreshWeather,
  onAvatarState,
  onSpeak,
  onSafetyEvent,
  onReplyCountBump,
}: DailySnapModalProps) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [crop, setCrop] = useState(profile.mainCrops?.[0] || 'tomato');
  const [fieldName, setFieldName] = useState('Main field');
  const [prompt, setPrompt] = useState<SnapActionPrompt>(() => pickRandomSnapPrompt());
  const [cameraError, setCameraError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [canRetryAnalyze, setCanRetryAnalyze] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracyM?: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'fetching' | 'ok' | 'denied'>('idle');
  const [resultAnalysis, setResultAnalysis] = useState<CropCheckAnalysis | null>(null);
  const [resultRemedy, setResultRemedy] = useState<RemedyEntry | null>(null);
  const [resultThumb, setResultThumb] = useState('');
  const [resultServerTime, setResultServerTime] = useState('');
  const [resultStreak, setResultStreak] = useState<StreakUpdateResult | null>(null);
  const [actionFollowed, setActionFollowed] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const capturedPayloadRef = useRef<{
    frames: string[];
    frameHashes: string[];
    thumbnailDataUrl: string;
    durationSec: number;
  } | null>(null);

  const stopCameraTracks = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const requestCamera = useCallback(async () => {
    setCameraError('');
    setErrorMsg('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setCameraError('Live camera recording is not supported on this browser. Daily Snap requires a live camera (no gallery uploads).');
      return;
    }
    try {
      stopCameraTracks();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch {
      setCameraError('Camera permission denied or unavailable. Please allow live camera access — Daily Snap does not allow file or gallery uploads.');
    }
  }, [stopCameraTracks]);

  const handleRequestGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('denied');
      return;
    }
    setGpsStatus('fetching');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          accuracyM: Math.round(pos.coords.accuracy),
        });
        setGpsStatus('ok');
      },
      () => {
        setGpsStatus('denied');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    if (open) {
      setPhase('ready');
      setErrorMsg('');
      setCameraError('');
      setCanRetryAnalyze(false);
      setResultAnalysis(null);
      setResultRemedy(null);
      setResultStreak(null);
      setElapsedSec(0);
      setPrompt(pickRandomSnapPrompt());
      capturedPayloadRef.current = null;
      requestCamera();
    } else {
      stopCameraTracks();
      chunksRef.current = [];
      capturedPayloadRef.current = null;
    }
    return () => {
      stopCameraTracks();
    };
  }, [open, requestCamera, stopCameraTracks]);

  const submitCapturedFrames = useCallback(
    async (payload: {
      frames: string[];
      frameHashes: string[];
      thumbnailDataUrl: string;
      durationSec: number;
    }) => {
      if (!isOnline) {
        setPhase('error');
        setErrorMsg('You are offline. Live Daily Snap analysis needs internet. Keep this screen open and tap Retry once connected.');
        setCanRetryAnalyze(true);
        return;
      }

      setPhase('processing');
      setErrorMsg('');
      setCanRetryAnalyze(false);
      onAvatarState('look_photo');

      const intervalDays: StreakIntervalDays = normalizeStreakInterval(profile.streakIntervalDays ?? 1);
      try {
        const resp = await aiFetch('/api/ai/daily-snap', {
          method: 'POST',
          body: JSON.stringify({
            frames: payload.frames,
            frameHashes: payload.frameHashes,
            actionPromptId: prompt.id,
            durationSec: payload.durationSec,
            crop,
            fieldName: fieldName.trim() || 'Main field',
            language,
            addressTerm: profile.addressTerm,
            replyCount: profile.replyCount,
            ...(gps ? { gps } : {}),
            streakState: {
              intervalDays,
              currentStreak: profile.streakCount ?? 0,
              longestStreak: profile.longestStreak ?? 0,
              lastSnapBucket: typeof profile.lastSnapBucket === 'number' ? profile.lastSnapBucket : null,
              lastSnapServerAt: profile.lastSnapServerAt ?? null,
              enhancedThemeUnlocked: Boolean(profile.enhancedThemeUnlocked),
            },
          }),
        });

        const data = (await resp.json()) as {
          safety?: SafetyEvaluation;
          intent?: ReplyIntent;
          serverTimeISO?: string;
          actionFollowed?: boolean;
          analysis?: CropCheckAnalysis;
          remedy?: RemedyEntry | null;
          streakUpdate?: StreakUpdateResult;
          error?: string;
          code?: string;
        };

        if (data.safety && !data.safety.allowed) {
          capturedPayloadRef.current = null;
          setResultThumb('');
          setPhase('error');
          setErrorMsg(data.safety.replyMessage || 'Blocked for safety.');
          setCanRetryAnalyze(false);
          onSafetyEvent(data.safety);
          onAvatarState(data.safety.category === 'self_harm' ? 'concerned' : 'ask');
          if (data.safety.replyMessage) onSpeak(data.safety.replyMessage);
          return;
        }

        if (!resp.ok || !data.analysis || !data.streakUpdate || !data.serverTimeISO) {
          setPhase('error');
          setErrorMsg(data.error || 'Daily Snap analysis failed. Please retry.');
          // If duplicate/static frames, require a fresh recording; otherwise allow direct retry
          setCanRetryAnalyze(data.code !== 'duplicate_frames');
          onAvatarState('concerned');
          return;
        }

        const analysis = data.analysis;
        const streakUpdate = data.streakUpdate;
        const serverTimeISO = data.serverTimeISO;

        setResultAnalysis(analysis);
        setResultRemedy(data.remedy ?? null);
        setResultThumb(payload.thumbnailDataUrl);
        setResultServerTime(serverTimeISO);
        setResultStreak(streakUpdate);
        setActionFollowed(data.actionFollowed !== false);
        setPhase('done');
        onReplyCountBump();

        onAvatarState(intentToAvatarClip(data.intent || (analysis.healthy ? 'happy' : 'concerned')));
        const spokenBase = analysis.spokenSummary;
        const streakNote = streakUpdate.newlyUnlockedTheme
          ? ' You reached 15 check-ins and unlocked the enhanced Khet Bahi theme!'
          : streakUpdate.credited
            ? ` Streak is now ${streakUpdate.nextStreak}.`
            : '';
        onSpeak(`${spokenBase}${streakNote}`);

        // Persist ONLY results + small thumbnail (NEVER the video!)
        const snapId = `snap_${Date.now()}`;
        const record: DailySnapRecord = {
          id: snapId,
          ownerId: profile.uid,
          crop,
          fieldName: fieldName.trim() || 'Main field',
          actionPromptId: prompt.id,
          actionPromptLabel: prompt.label,
          durationSec: Number(payload.durationSec.toFixed(1)),
          frameCount: payload.frames.length,
          thumbnailDataUrl: payload.thumbnailDataUrl,
          analysis,
          remedy: data.remedy ?? null,
          ...(gps ? { gps } : {}),
          serverTimeISO,
          streakCredited: streakUpdate.credited,
          streakCountAfter: streakUpdate.nextStreak,
          intervalDays,
          createdAt: serverTimeISO,
        };

        if (!profile.isDemo) {
          try {
            await setDoc(doc(db, 'farmers', profile.uid, 'dailySnaps', snapId), record);
          } catch (fsErr) {
            handleFirestoreError(fsErr, OperationType.CREATE, `farmers/${profile.uid}/dailySnaps/${snapId}`);
          }

          if (streakUpdate.credited || streakUpdate.enhancedThemeUnlocked !== Boolean(profile.enhancedThemeUnlocked)) {
            try {
              await updateDoc(doc(db, 'farmers', profile.uid), {
                streakCount: streakUpdate.nextStreak,
                longestStreak: streakUpdate.nextLongestStreak,
                lastSnapServerAt: serverTimeISO,
                lastSnapBucket: streakUpdate.currentBucket,
                streakStars: streakUpdate.starsEarned,
                enhancedThemeUnlocked: streakUpdate.enhancedThemeUnlocked,
                ...(streakUpdate.newlyUnlockedTheme ? { enhancedThemeEnabled: true } : {}),
                updatedAt: serverTimeISO,
              });
            } catch {
              // Non-fatal: keep UI state updated
            }
          }
        }

        // Also clear raw frames array once uploaded & saved, keeping only the small thumbnail
        capturedPayloadRef.current = null;
        onCompleted({ record, streakUpdate, serverTimeISO });
      } catch {
        setPhase('error');
        setErrorMsg('Could not reach Avni server. Your captured frames are ready — check connection and tap Retry.');
        setCanRetryAnalyze(true);
        onAvatarState('concerned');
      }
    },
    [crop, fieldName, gps, isOnline, language, onAvatarState, onCompleted, onReplyCountBump, onSafetyEvent, onSpeak, profile, prompt]
  );

  const finishRecording = useCallback(async () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    rec.stop();
  }, []);

  const handleStartRecording = () => {
    if (!streamRef.current) {
      requestCamera();
      return;
    }
    setErrorMsg('');
    setCanRetryAnalyze(false);
    setElapsedSec(0);
    chunksRef.current = [];
    capturedPayloadRef.current = null;

    const mimeCandidates = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const supportedMime = mimeCandidates.find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    });

    let recorder: MediaRecorder;
    try {
      recorder = supportedMime
        ? new MediaRecorder(streamRef.current, { mimeType: supportedMime })
        : new MediaRecorder(streamRef.current);
    } catch {
      setCameraError('Could not start live video recorder on this device.');
      return;
    }

    recorderRef.current = recorder;
    startedAtRef.current = Date.now();
    setPhase('recording');

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
    };

    recorder.onstop = async () => {
      const elapsed = Math.max(0.5, (Date.now() - startedAtRef.current) / 1000);
      const videoBlob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
      // Drop raw chunks immediately
      chunksRef.current = [];
      stopCameraTracks();

      if (elapsed < DAILY_SNAP_MIN_SECONDS - 0.5) {
        setPhase('error');
        setErrorMsg(`Please record at least ${DAILY_SNAP_MIN_SECONDS} seconds of live video.`);
        setCanRetryAnalyze(false);
        return;
      }

      setPhase('processing');
      try {
        const extracted = await extractFramesAndDiscardVideo(videoBlob, 4);
        // Check repeated or near-identical frames locally first
        if (arePerceptualHashesTooSimilar(extracted.frameHashes)) {
          setPhase('error');
          setErrorMsg('Frames looked repeated or too still. Please record again and gently follow the action prompt.');
          setCanRetryAnalyze(false);
          return;
        }
        capturedPayloadRef.current = extracted;
        await submitCapturedFrames(extracted);
      } catch {
        setPhase('error');
        setErrorMsg('Could not process live camera frames. Please try recording again.');
        setCanRetryAnalyze(false);
      }
    };

    recorder.start(250);
    timerRef.current = window.setInterval(() => {
      const sec = (Date.now() - startedAtRef.current) / 1000;
      setElapsedSec(sec);
      if (sec >= DAILY_SNAP_MAX_SECONDS) {
        finishRecording();
      }
    }, 150);
  };

  if (!open) return null;

  const currentStreak = profile.streakCount ?? 0;
  const intervalDays = normalizeStreakInterval(profile.streakIntervalDays ?? 1);
  const earnedStars = getEarnedStars(resultStreak?.nextStreak ?? currentStreak);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="kb-card w-full sm:max-w-xl rounded-b-none sm:rounded-[6px] p-5 space-y-4 max-h-[94vh] overflow-y-auto text-left">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--kb-border)] pb-3">
          <div>
            <h2 className="text-2xl text-[var(--kb-primary)] leading-tight">Live Daily Snap</h2>
            <p className="text-sm text-[var(--kb-text-muted)] mt-0.5">
              Live camera only ({DAILY_SNAP_MIN_SECONDS}–{DAILY_SNAP_MAX_SECONDS}s) · Video deleted right after check
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <X className="w-4 h-4" />
            <span>{t(language, 'close')}</span>
          </button>
        </div>

        {/* Streak mini progress strip */}
        <div className="bg-[var(--kb-surface-alt)] border border-[var(--kb-border)] rounded-[6px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-[var(--kb-text)] tabular-nums">
            Streak: {resultStreak?.nextStreak ?? currentStreak} (every {intervalDays}d)
          </span>
          <div className="flex items-center gap-2">
            {STREAK_STAR_MILESTONES.map((m) => {
              const unlocked = earnedStars.includes(m);
              return (
                <span
                  key={m}
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] border text-xs font-bold tabular-nums ${
                    unlocked
                      ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] border-[var(--kb-accent)]'
                      : 'bg-[var(--kb-surface)] text-[var(--kb-text-muted)] border-[var(--kb-border)]'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  {m}
                </span>
              );
            })}
          </div>
        </div>

        {!isOnline && (
          <div className="kb-slip-action p-3.5 flex items-center gap-2 text-sm font-bold text-[var(--kb-text)]">
            <WifiOff className="w-4 h-4 text-[var(--kb-accent)] shrink-0" />
            <span>Offline — Daily Snap analysis needs internet. You can still retry once connected.</span>
          </div>
        )}

        {/* Crop & Field selector before recording */}
        {phase !== 'done' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-[var(--kb-text)] mb-1">Crop</label>
              <select
                value={crop}
                disabled={phase === 'recording' || phase === 'processing'}
                onChange={(e) => setCrop(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] text-base"
              >
                {CROP_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-[var(--kb-text)] mb-1">Field / plot</label>
              <input
                type="text"
                value={fieldName}
                disabled={phase === 'recording' || phase === 'processing'}
                onChange={(e) => setFieldName(e.target.value)}
                maxLength={80}
                placeholder="e.g., North plot"
                className="w-full min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] text-base"
              />
            </div>
          </div>
        )}

        {/* Random live action prompt */}
        {phase !== 'done' && (
          <div className="kb-slip-info p-3.5 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--kb-primary)]">
                Action while recording
              </p>
              <p className="text-base font-bold text-[var(--kb-text)] mt-0.5">{prompt.label}</p>
              <p className="text-sm text-[var(--kb-text-muted)]">{prompt.hint}</p>
            </div>
            {phase === 'ready' && (
              <button
                type="button"
                onClick={() => setPrompt(pickRandomSnapPrompt(prompt.id))}
                className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-sm font-semibold text-[var(--kb-text)] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>New action</span>
              </button>
            )}
          </div>
        )}

        {/* Live camera viewport (STRICTLY no file/gallery upload!) */}
        {(phase === 'ready' || phase === 'recording') && (
          <div className="space-y-3">
            <div className="relative rounded-[6px] overflow-hidden border border-[var(--kb-border)] bg-black aspect-video">
              <video
                ref={liveVideoRef}
                muted
                playsInline
                autoPlay
                className="w-full h-full object-cover"
              />
              {phase === 'recording' && (
                <div className="absolute top-3 left-3 px-3 py-1 rounded-[6px] bg-[var(--kb-alert)] text-[var(--kb-alert-ink)] text-sm font-bold tabular-nums">
                  REC {elapsedSec.toFixed(1)}s / {DAILY_SNAP_MAX_SECONDS}s
                </div>
              )}
              {!cameraActive && !cameraError && (
                <div className="absolute inset-0 flex items-center justify-center text-white text-sm font-semibold">
                  Starting live camera…
                </div>
              )}
            </div>

            {cameraError && (
              <div className="kb-slip-alert p-3.5 space-y-2">
                <p className="text-sm font-semibold text-[var(--kb-alert)]">{cameraError}</p>
                <button
                  type="button"
                  onClick={requestCamera}
                  className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-alert)] text-[var(--kb-alert)] bg-[var(--kb-surface)] text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4" />
                  <span>Try camera again</span>
                </button>
              </div>
            )}

            {/* Optional GPS permission button */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRequestGps}
                disabled={gpsStatus === 'fetching'}
                className="min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-sm font-semibold text-[var(--kb-text)] inline-flex items-center gap-1.5"
              >
                <MapPin className="w-4 h-4 text-[var(--kb-primary)]" />
                <span>
                  {gpsStatus === 'ok' && gps
                    ? `GPS attached (${gps.lat}, ${gps.lng})`
                    : gpsStatus === 'fetching'
                      ? 'Getting GPS…'
                      : gpsStatus === 'denied'
                        ? 'GPS unavailable (optional)'
                        : 'Add GPS with permission (optional)'}
                </span>
              </button>
            </div>

            {phase === 'ready' ? (
              <button
                type="button"
                disabled={!cameraActive}
                onClick={handleStartRecording}
                className="w-full min-h-[54px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Video className="w-5 h-5" />
                <span>Start {DAILY_SNAP_MIN_SECONDS}–{DAILY_SNAP_MAX_SECONDS}s live snap</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={elapsedSec < DAILY_SNAP_MIN_SECONDS}
                onClick={finishRecording}
                className="w-full min-h-[54px] rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] text-base font-bold flex items-center justify-center gap-2 disabled:opacity-55"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  {elapsedSec < DAILY_SNAP_MIN_SECONDS
                    ? `Keep recording (${Math.ceil(DAILY_SNAP_MIN_SECONDS - elapsedSec)}s more)`
                    : `Stop & analyze (${elapsedSec.toFixed(1)}s)`}
                </span>
              </button>
            )}
          </div>
        )}

        {phase === 'processing' && (
          <div className="kb-card p-6 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--kb-primary)] mx-auto" />
            <p className="text-base font-bold text-[var(--kb-text)]">
              Checking live frames with Avni…
            </p>
            <p className="text-sm text-[var(--kb-text-muted)]">
              Your video clip is deleted immediately; only results and one small thumbnail are saved.
            </p>
          </div>
        )}

        {phase === 'error' && (
          <div className="kb-slip-alert p-4 space-y-3">
            <p className="text-base font-semibold text-[var(--kb-alert)]">{errorMsg}</p>
            <div className="flex flex-wrap gap-2">
              {canRetryAnalyze && capturedPayloadRef.current && (
                <button
                  type="button"
                  onClick={() => submitCapturedFrames(capturedPayloadRef.current!)}
                  className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry analysis</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPhase('ready');
                  setErrorMsg('');
                  setCanRetryAnalyze(false);
                  setPrompt(pickRandomSnapPrompt(prompt.id));
                  requestCamera();
                }}
                className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                <span>Record again</span>
              </button>
            </div>
          </div>
        )}

        {phase === 'done' && resultAnalysis && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              {resultThumb && (
                <img
                  src={resultThumb}
                  alt="Daily Snap thumbnail"
                  className="w-24 h-24 rounded-[6px] object-cover border border-[var(--kb-border)] shrink-0"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-bold text-[var(--kb-text-muted)] tabular-nums">
                  {resultServerTime ? new Date(resultServerTime).toLocaleString('en-IN') : ''} · {fieldName}
                </p>
                <h3 className="text-xl font-bold text-[var(--kb-text)] flex items-center gap-2">
                  {resultAnalysis.isClearLeaf && resultAnalysis.healthy ? (
                    <CheckCircle2 className="w-5 h-5 text-[var(--kb-ok)] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-[var(--kb-accent)] shrink-0" />
                  )}
                  <span>
                    {!resultAnalysis.isClearLeaf
                      ? 'Unclear leaf shot'
                      : resultAnalysis.confidence === 'low'
                        ? 'Unsure — take a closer shot'
                        : resultAnalysis.healthy
                          ? 'Leaf looks healthy'
                          : resultAnalysis.likelyDisease || 'Possible issue detected'}
                  </span>
                </h3>
                <p className="text-sm text-[var(--kb-text-muted)]">
                  Avni saw: {resultAnalysis.identifiedCrop || crop} · Confidence: {resultAnalysis.confidence} · Severity: {resultAnalysis.severity}
                </p>
                {!actionFollowed && (
                  <p className="text-xs font-semibold text-[var(--kb-accent)]">
                    Tip: Next time try to follow the movement prompt more clearly.
                  </p>
                )}
              </div>
            </div>

            {resultStreak && (
              <div className="kb-slip-info p-3.5 text-sm space-y-1">
                <p className="font-bold text-[var(--kb-text)]">
                  {resultStreak.credited
                    ? `Streak credited! Now at ${resultStreak.nextStreak} check-ins.`
                    : resultStreak.alreadyCreditedForInterval
                      ? `Already credited for this ${intervalDays}-day interval. Next credit opens ${new Date(resultStreak.nextCreditAtISO).toLocaleDateString('en-IN')}.`
                      : 'Check-in saved (clear leaf needed for streak credit).'}
                </p>
                {resultStreak.newlyUnlockedTheme && (
                  <p className="font-bold text-[var(--kb-primary)]">
                    Enhanced Khet Bahi theme unlocked permanently at {ENHANCED_THEME_UNLOCK_STREAK} check-ins! (Light & Dark versions in Settings.)
                  </p>
                )}
                <p className="text-xs text-[var(--kb-text-muted)]">
                  Streaks never affect urgent alerts, officer support, or helpline access.
                </p>
              </div>
            )}

            <p className="text-base text-[var(--kb-text)] leading-relaxed">{resultAnalysis.spokenSummary}</p>

            <button
              type="button"
              onClick={() => onSpeak(resultAnalysis.spokenSummary)}
              className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-primary)] bg-[var(--kb-info-bg)] text-[var(--kb-primary)] text-sm font-bold inline-flex items-center gap-2"
            >
              <Volume2 className="w-4 h-4" />
              <span>{t(language, 'sunao')}</span>
            </button>

            {!resultAnalysis.healthy && (
              <SpraySafetyCard
                weatherSnapshot={weatherSnapshot ?? null}
                onRefreshWeather={onRefreshWeather}
                title="Before any spray advice"
              />
            )}

            {resultRemedy && (
              <div className="kb-slip-info p-4 bg-[var(--kb-ok-bg)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[var(--kb-ok)]">{t(language, 'nonChemicalFirst')}</p>
                  <span className="text-xs font-bold text-[var(--kb-alert)]">{t(language, 'unverifiedLabel')}</span>
                </div>
                <ol className="list-decimal pl-5 text-sm text-[var(--kb-text)] space-y-1">
                  {resultRemedy.nonChemicalSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <p className="text-xs text-[var(--kb-text-muted)]">{UNVERIFIED_NOTICE}</p>
              </div>
            )}

            {!resultRemedy && !resultAnalysis.healthy && (
              <a
                href={`tel:${KISAN_CALL_CENTRE.replace(/-/g, '')}`}
                className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-sm font-bold"
              >
                <Phone className="w-4 h-4" />
                <span>Call Kisan Call Centre {KISAN_CALL_CENTRE}</span>
              </a>
            )}

            <p className="text-xs text-[var(--kb-text-muted)]">
              {t(language, 'generalVisionNote')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
