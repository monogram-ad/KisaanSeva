import { useEffect, useState } from 'react';
import { X, Send, ShieldCheck, CheckCircle2, Loader2 } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import {
  compressImageDataUrl,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import type {
  CropCheckRecord,
  DailySnapRecord,
  FarmerProfile,
  LanguageCode,
  OfficerRequest,
  OfficerRequestHistoryItem,
} from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface AskOfficerModalProps {
  language?: LanguageCode;
  open: boolean;
  onClose: () => void;
  profile: FarmerProfile;
  isOnline: boolean;
  initialCrop?: string;
  initialFieldName?: string;
  initialPhotoDataUrl?: string;
  cropChecks: CropCheckRecord[];
  dailySnaps: DailySnapRecord[];
  onSubmitted: (req: OfficerRequest) => void;
  onSpeak?: (text: string) => void;
}

const CROP_CHOICES = ['tomato', 'potato', 'wheat', 'rice', 'cotton', 'other'];

export function AskOfficerModal({
  language = 'en',
  open,
  onClose,
  profile,
  isOnline,
  initialCrop = 'tomato',
  initialFieldName = 'Main field',
  initialPhotoDataUrl = '',
  cropChecks,
  dailySnaps,
  onSubmitted,
  onSpeak,
}: AskOfficerModalProps) {
  const [crop, setCrop] = useState(initialCrop);
  const [fieldName, setFieldName] = useState(initialFieldName);
  const [question, setQuestion] = useState('');
  // Explicit unchecked-by-default consent gates!
  const [consentGiven, setConsentGiven] = useState(false);
  const [sharePhoto, setSharePhoto] = useState(false);
  const [shareHistory, setShareHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sentDone, setSentDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCrop(initialCrop || profile.mainCrops?.[0] || 'tomato');
    setFieldName(initialFieldName || 'Main field');
    setQuestion('');
    setConsentGiven(false);
    setSharePhoto(false);
    setShareHistory(false);
    setErrorMsg('');
    setSentDone(false);
  }, [open, initialCrop, initialFieldName, profile.mainCrops]);

  if (!open) return null;

  const hasPhoto = Boolean(initialPhotoDataUrl);

  const matchingHistory: OfficerRequestHistoryItem[] = [
    ...dailySnaps
      .filter((s) => (s.fieldName || '').toLowerCase() === fieldName.trim().toLowerCase() || s.crop === crop)
      .map((s) => ({
        dateISO: (s.serverTimeISO || s.createdAt).slice(0, 10),
        crop: s.crop,
        fieldName: s.fieldName || 'Main field',
        status: (!s.analysis.isClearLeaf || s.analysis.confidence === 'low'
          ? 'unsure'
          : s.analysis.healthy
            ? 'healthy'
            : 'issue') as OfficerRequestHistoryItem['status'],
        disease: s.analysis.likelyDisease || '',
        severity: s.analysis.severity || 'unknown',
      })),
    ...cropChecks
      .filter((c) => (c.fieldName || '').toLowerCase() === fieldName.trim().toLowerCase() || c.crop === crop)
      .map((c) => ({
        dateISO: c.createdAt.slice(0, 10),
        crop: c.crop,
        fieldName: c.fieldName || 'Main field',
        status: (!c.analysis.isClearLeaf || c.analysis.confidence === 'low'
          ? 'unsure'
          : c.analysis.healthy
            ? 'healthy'
            : 'issue') as OfficerRequestHistoryItem['status'],
        disease: c.analysis.likelyDisease || '',
        severity: c.analysis.severity || 'unknown',
      })),
  ]
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
    .slice(0, 5);

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!consentGiven) {
      setErrorMsg('Please tick the consent box before sharing anything with an officer.');
      return;
    }
    const cleanQ = question.trim();
    if (cleanQ.length < 5) {
      setErrorMsg('Please write a short question for the agriculture officer.');
      return;
    }
    if (!profile.isDemo && !isOnline) {
      setErrorMsg('You are offline. Asking an officer needs an internet connection.');
      return;
    }

    setBusy(true);
    try {
      let safePhoto = '';
      if (sharePhoto && initialPhotoDataUrl) {
        if (profile.isDemo || !initialPhotoDataUrl.startsWith('data:image/')) {
          safePhoto = initialPhotoDataUrl;
        } else {
          safePhoto = await compressImageDataUrl(initialPhotoDataUrl, 720, 0.65);
          if (safePhoto.length > 340000) {
            safePhoto = await compressImageDataUrl(initialPhotoDataUrl, 480, 0.55);
          }
        }
      }

      const now = new Date().toISOString();
      const reqId = `${profile.isDemo ? 'demo_req' : 'req'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const payload: OfficerRequest = {
        id: reqId,
        farmerUid: profile.uid,
        farmerName: profile.name,
        farmerPhone: profile.phone,
        village: profile.village,
        district: profile.district,
        state: profile.state,
        pincode: profile.pincode,
        crop,
        fieldName: fieldName.trim() || 'Main field',
        question: cleanQ,
        sharePhoto: Boolean(sharePhoto && safePhoto),
        ...(sharePhoto && safePhoto ? { photoDataUrl: safePhoto } : {}),
        shareHistory: Boolean(shareHistory && matchingHistory.length > 0),
        historySummary: shareHistory ? matchingHistory : [],
        consentGiven: true,
        consentAt: now,
        status: 'open',
        officerReply: '',
        repliedAt: '',
        repliedByEmail: '',
        ...(profile.isDemo ? { isDemo: true } : {}),
        createdAt: now,
        updatedAt: now,
      };

      // Strictly skip Firestore when in Demo Mode
      if (!profile.isDemo) {
        try {
          await setDoc(doc(db, 'officerRequests', reqId), payload);
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, `officerRequests/${reqId}`);
        }
      }

      setSentDone(true);
      onSubmitted(payload);
      onSpeak?.(
        profile.isDemo
          ? t(language, 'officerDemoSaved')
          : t(language, 'doneText')
      );
    } catch {
      setErrorMsg(t(language, 'couldNotAnswer'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="kb-card w-full sm:max-w-lg rounded-b-none sm:rounded-[6px] p-5 space-y-4 max-h-[92vh] overflow-y-auto text-start">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--kb-border)] pb-3">
          <div>
            <h2 className="text-2xl text-[var(--kb-primary)] leading-tight flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 shrink-0" />
              <span>{t(language, 'askOfficerTitle')}</span>
            </h2>
            <p className="text-sm text-[var(--kb-text-muted)] mt-0.5">
              {t(language, 'askOfficerDescShort')}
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

        {profile.isDemo && (
          <div className="kb-slip-action p-3 text-sm font-semibold text-[var(--kb-text)]">
            {t(language, 'demoBanner')}
          </div>
        )}

        {sentDone ? (
          <div className="kb-slip-info bg-[var(--kb-ok-bg)] p-5 space-y-3">
            <p className="text-lg font-bold text-[var(--kb-ok)] flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{profile.isDemo ? t(language, 'officerDemoSaved') : t(language, 'doneText')}</span>
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-base font-bold"
            >
              {t(language, 'close')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-[var(--kb-text)] mb-1">{t(language, 'officerCropLabel')}</label>
                <select
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
                >
                  {CROP_CHOICES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-[var(--kb-text)] mb-1">{t(language, 'officerFieldLabel')}</label>
                <input
                  type="text"
                  value={fieldName}
                  maxLength={80}
                  onChange={(e) => setFieldName(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-[var(--kb-text)] mb-1">
                {t(language, 'officerQuestionLabel')}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t(language, 'officerQuestionPlaceholder')}
                className="w-full p-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
              />
            </div>

            {/* Optional photo sharing (explicitly unchecked by default) */}
            {hasPhoto && (
              <label className="flex items-start gap-3 p-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sharePhoto}
                  onChange={(e) => setSharePhoto(e.target.checked)}
                  className="w-5 h-5 mt-0.5 accent-[var(--kb-primary)] shrink-0"
                />
                <div className="space-y-2 flex-1 min-w-0">
                  <span className="block text-sm font-bold text-[var(--kb-text)]">
                    {t(language, 'officerSharePhoto')}
                  </span>
                  {sharePhoto && (
                    <img
                      src={initialPhotoDataUrl}
                      alt={t(language, 'officerSharePhoto')}
                      className="w-28 h-20 object-cover rounded-[6px] border border-[var(--kb-primary)]"
                    />
                  )}
                </div>
              </label>
            )}

            {/* Optional history sharing (explicitly unchecked by default) */}
            <label className="flex items-start gap-3 p-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] cursor-pointer">
              <input
                type="checkbox"
                checked={shareHistory}
                onChange={(e) => setShareHistory(e.target.checked)}
                className="w-5 h-5 mt-0.5 accent-[var(--kb-primary)] shrink-0"
              />
              <div className="text-sm">
                <span className="block font-bold text-[var(--kb-text)]">
                  {t(language, 'officerShareHistory')} ({matchingHistory.length})
                </span>
              </div>
            </label>

            {/* Mandatory primary consent tap */}
            <label className="kb-slip-action flex items-start gap-3 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                className="w-6 h-6 mt-0.5 accent-[var(--kb-primary)] shrink-0"
              />
              <span className="text-sm font-bold text-[var(--kb-text)] leading-snug">
                {t(language, 'officerConsentLabel')}
              </span>
            </label>

            {errorMsg && (
              <p className="kb-slip-alert p-3 text-sm font-semibold text-[var(--kb-alert)]">
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              disabled={busy || !consentGiven}
              onClick={handleSubmit}
              className="w-full min-h-[52px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              <span>{t(language, 'officerSubmitBtn')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
