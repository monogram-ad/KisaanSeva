import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Phone,
  Volume2,
  Clock,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import {
  anonymiseFarmerId,
  compressImageDataUrl,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import { coarsenCoordinate, getCurrentIndianSeason } from '../shared/distressConfig.ts';
import { KISAN_CALL_CENTRE, UNVERIFIED_NOTICE } from '../shared/remedies.ts';
import { aiFetch } from '../lib/authFetch.ts';
import { intentToAvatarClip, normalizeCropValue } from '../shared/canonicalValues.ts';
import type {
  AvatarState,
  CropCheckAnalysis,
  CropCheckRecord,
  FarmerProfile,
  LanguageCode,
  RemedyEntry,
  ReplyIntent,
  SafetyEvaluation,
} from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface CropCheckViewProps {
  profile: FarmerProfile;
  language: LanguageCode;
  previousChecks: CropCheckRecord[];
  onSaved: (record: CropCheckRecord, followUpDue?: boolean) => void;
  onAvatarState: (state: AvatarState) => void;
  onSpeak: (text: string) => void;
  onSafetyEvent: (safety: SafetyEvaluation) => void;
  onReplyCountBump: () => void;
  isOnline: boolean;
  guidedHighlightMode?: 'camera' | 'upload' | null;
  onClearHighlight?: () => void;
  guidedFill?: { nonce: number; field: string; value: string } | null;
  guidedSubmitNonce?: number;
}

const CROP_OPTIONS = [
  { id: 'tomato', label: 'Tomato' },
  { id: 'potato', label: 'Potato' },
  { id: 'wheat', label: 'Wheat' },
  { id: 'rice', label: 'Rice' },
  { id: 'cotton', label: 'Cotton' },
  { id: 'other', label: 'Other crop' },
];

export function CropCheckView({
  profile,
  language,
  previousChecks,
  onSaved,
  onAvatarState,
  onSpeak,
  onSafetyEvent,
  onReplyCountBump,
  isOnline,
  guidedHighlightMode = null,
  onClearHighlight,
  guidedFill = null,
  guidedSubmitNonce = 0,
}: CropCheckViewProps) {
  const [crop, setCrop] = useState(profile.mainCrops?.[0] || 'tomato');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [analysis, setAnalysis] = useState<CropCheckAnalysis | null>(null);
  const [remedy, setRemedy] = useState<RemedyEntry | null>(null);
  const [expertOnly, setExpertOnly] = useState(false);
  const [followUpSaved, setFollowUpSaved] = useState(false);
  const [lastRecordId, setLastRecordId] = useState('');

  const cameraRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraBtnRef = useRef<HTMLButtonElement | null>(null);
  const uploadBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (guidedHighlightMode === 'camera') {
      cameraBtnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (guidedHighlightMode === 'upload') {
      uploadBtnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [guidedHighlightMode]);

  useEffect(() => {
    if (!guidedFill) return;
    if (guidedFill.field === 'crop') setCrop(normalizeCropValue(guidedFill.value));
    if (guidedFill.field === 'notes') setNotes(guidedFill.value);
  }, [guidedFill]);

  useEffect(() => {
    if (guidedSubmitNonce > 0 && photoDataUrl && !loading) {
      handleAnalyze();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedSubmitNonce]);

  const previousSameCrop = previousChecks.find(
    (c) => c.crop.toLowerCase() === crop.toLowerCase()
  );

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setAnalysis(null);
    setRemedy(null);
    setExpertOnly(false);
    setFollowUpSaved(false);
    try {
      const reader = new FileReader();
      const rawUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });
      const compressed = await compressImageDataUrl(rawUrl, 900, 0.7);
      setPhotoDataUrl(compressed);
    } catch {
      setErrorMsg('Could not open that photo. Please try a JPG or PNG image.');
    }
  };

  const handleAnalyze = async () => {
    if (!photoDataUrl) {
      setErrorMsg('Please take or upload a clear leaf photo first.');
      return;
    }
    if (!isOnline) {
      setErrorMsg('You are offline. Photo analysis needs internet; please retry once connected.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setAnalysis(null);
    setRemedy(null);
    setExpertOnly(false);
    onAvatarState('look_photo');

    try {
      const resp = await aiFetch('/api/ai/crop-check', {
        method: 'POST',
        body: JSON.stringify({
          imageDataUrl: photoDataUrl,
          crop,
          language,
          addressTerm: profile.addressTerm,
          replyCount: profile.replyCount,
          notes,
        }),
      });
      const data = (await resp.json()) as {
        safety?: SafetyEvaluation;
        intent?: ReplyIntent;
        analysis?: CropCheckAnalysis;
        remedy?: RemedyEntry | null;
        expertReferralOnly?: boolean;
        error?: string;
      };

      // Blocked image: DO NOT display or save it!
      if (data.safety && !data.safety.allowed) {
        setPhotoDataUrl('');
        setAnalysis(null);
        setRemedy(null);
        onSafetyEvent(data.safety);
        onAvatarState(data.safety.category === 'self_harm' ? 'concerned' : 'ask');
        if (data.safety.replyMessage) onSpeak(data.safety.replyMessage);
        return;
      }

      if (!resp.ok || !data.analysis) {
        setErrorMsg(data.error || 'Analysis failed. Please retry.');
        onAvatarState('concerned');
        return;
      }

      const resAnalysis = data.analysis;
      setAnalysis(resAnalysis);
      setRemedy(data.remedy ?? null);
      setExpertOnly(Boolean(data.expertReferralOnly));
      onReplyCountBump();

      if (!resAnalysis.isClearLeaf) {
        onAvatarState(intentToAvatarClip(data.intent || 'ask'));
        onSpeak(resAnalysis.notLeafReason || t(language, 'notLeafTitle'));
        return;
      }

      if (resAnalysis.confidence === 'low') {
        onAvatarState(intentToAvatarClip(data.intent || 'ask'));
        onSpeak(t(language, 'lowConfidenceBody'));
      } else if (resAnalysis.healthy) {
        onAvatarState(intentToAvatarClip(data.intent || 'happy'));
        onSpeak(resAnalysis.spokenSummary);
      } else {
        onAvatarState(intentToAvatarClip(data.intent || (resAnalysis.severity === 'severe' ? 'alert' : 'concerned')));
        onSpeak(resAnalysis.spokenSummary);
      }

      // Save safe check record to Firestore
      const recId = `chk_${Date.now()}`;
      setLastRecordId(recId);
      const record: CropCheckRecord = {
        id: recId,
        ownerId: profile.uid,
        crop,
        photoDataUrl,
        previousPhotoId: previousSameCrop?.id,
        previousPhotoDataUrl: previousSameCrop?.photoDataUrl,
        analysis: resAnalysis,
        remedy: data.remedy ?? null,
        season: getCurrentIndianSeason(),
        createdAt: new Date().toISOString(),
      };

      try {
        await setDoc(doc(db, 'farmers', profile.uid, 'cropChecks', recId), record);
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, `farmers/${profile.uid}/cropChecks/${recId}`);
      }

      // Record anonymised signal (zero PII) if confirmed location exists & not healthy & confidence != low
      if (
        !resAnalysis.healthy &&
        resAnalysis.confidence !== 'low' &&
        profile.location?.confirmed
      ) {
        const sigId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const anonHash = await anonymiseFarmerId(profile.uid);
        try {
          await setDoc(doc(db, 'neighbourhoodSignals', sigId), {
            id: sigId,
            crop: crop.toLowerCase(),
            problemKey: (resAnalysis.diseaseKey || 'unknown').toLowerCase(),
            coarseLat: coarsenCoordinate(profile.location.lat),
            coarseLng: coarsenCoordinate(profile.location.lng),
            season: getCurrentIndianSeason(),
            farmerAnonHash: anonHash,
            reportedAt: new Date().toISOString(),
          });
        } catch {
          // Non-fatal; keep crop check saved
        }
      }

      onSaved(record, false);
    } catch {
      setErrorMsg('Could not reach the server. Please retry.');
      onAvatarState('concerned');
    } finally {
      setLoading(false);
    }
  };

  const handleSetFollowUp = async () => {
    if (!lastRecordId) return;
    const due = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const notifId = `notif_fu_${Date.now()}`;
    const body = `Time to take a fresh leaf photo of your ${crop} crop to compare progress with ${new Date().toLocaleDateString('en-IN')}.`;
    try {
      await setDoc(doc(db, 'farmers', profile.uid, 'notifications', notifId), {
        id: notifId,
        ownerId: profile.uid,
        type: 'action',
        title: `3-day follow-up: ${crop}`,
        body,
        spokenText: body,
        read: false,
        source: 'followup',
        createdAt: new Date().toISOString(),
      });
      setFollowUpSaved(true);
      onSpeak(t(language, 'followUpSet'));
      onSaved(
        {
          id: lastRecordId,
          ownerId: profile.uid,
          crop,
          photoDataUrl,
          analysis: analysis!,
          remedy,
          followUpDueAt: due,
          season: getCurrentIndianSeason(),
          createdAt: new Date().toISOString(),
        },
        true
      );
    } catch {
      setErrorMsg('Could not save reminder. Please retry.');
    }
  };

  return (
    <div className="space-y-4 text-left">
      <div className="border-b border-[var(--kb-border)] pb-3">
        <h2 className="text-2xl sm:text-3xl text-[var(--kb-primary)] leading-tight">
          {t(language, 'cropCheckTitle')}
        </h2>
      </div>

      {/* Crop selector */}
      <div className="kb-card p-5 space-y-4">
        <div>
          <label className="block text-base font-bold text-[var(--kb-text)] mb-2">
            {t(language, 'pickCrop')}
          </label>
          <div className="flex flex-wrap gap-2">
            {CROP_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCrop(opt.id)}
                className={`min-h-[48px] px-4 rounded-[6px] text-base font-bold border transition-colors ${
                  crop === opt.id
                    ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                    : 'bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Camera / upload triggers */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        {guidedHighlightMode && (
          <div className="kb-slip-action p-3.5 text-base font-bold text-[var(--kb-text)]">
            Tap here to open the {guidedHighlightMode === 'camera' ? 'camera' : 'photo upload'}.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            ref={cameraBtnRef}
            type="button"
            onClick={() => {
              onClearHighlight?.();
              cameraRef.current?.click();
            }}
            className={`min-h-[56px] px-4 rounded-[6px] text-base font-bold flex items-center justify-center gap-2 transition-colors ${
              guidedHighlightMode === 'camera'
                ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] ring-4 ring-[var(--kb-accent)]/50'
                : 'bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)]'
            }`}
          >
            <Camera className="w-5 h-5" />
            <span>{guidedHighlightMode === 'camera' ? `Tap here — ${t(language, 'takePhoto')}` : t(language, 'takePhoto')}</span>
          </button>
          <button
            ref={uploadBtnRef}
            type="button"
            onClick={() => {
              onClearHighlight?.();
              fileRef.current?.click();
            }}
            className={`min-h-[56px] px-4 rounded-[6px] text-base font-bold flex items-center justify-center gap-2 transition-colors border ${
              guidedHighlightMode === 'upload'
                ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] border-[var(--kb-accent)] ring-4 ring-[var(--kb-accent)]/50'
                : 'bg-[var(--kb-surface-alt)] hover:bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)]'
            }`}
          >
            <Upload className={`w-5 h-5 ${guidedHighlightMode === 'upload' ? '' : 'text-[var(--kb-primary)]'}`} />
            <span>{guidedHighlightMode === 'upload' ? `Tap here — ${t(language, 'uploadPhoto')}` : t(language, 'uploadPhoto')}</span>
          </button>
        </div>

        {photoDataUrl && (
          <div className="space-y-3 pt-2 border-t border-[var(--kb-border)]">
            <img
              src={photoDataUrl}
              alt="Selected leaf preview"
              className="w-full max-h-72 object-contain rounded-[6px] bg-[var(--kb-bg)] border border-[var(--kb-border)]"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note (e.g., yellow spots since 2 days)"
              className="w-full min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
            />
            <button
              type="button"
              disabled={loading}
              onClick={handleAnalyze}
              className="w-full min-h-[52px] rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
            >
              {loading && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>{t(language, 'analyzeLeaf')}</span>
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="kb-slip-alert p-4 text-base font-medium text-[var(--kb-alert)] flex flex-wrap items-center justify-between gap-3">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={handleAnalyze}
              className="shrink-0 min-h-[48px] inline-flex items-center gap-1.5 px-4 rounded-[6px] bg-[var(--kb-surface)] border border-[var(--kb-alert)] text-[var(--kb-alert)] font-bold text-sm"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{t(language, 'retry')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Results */}
      {analysis && !analysis.isClearLeaf && (
        <div className="kb-slip-action p-5 space-y-2">
          <h3 className="text-lg font-bold text-[var(--kb-text)] flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[var(--kb-accent)]" />
            <span>{t(language, 'notLeafTitle')}</span>
          </h3>
          <p className="text-base text-[var(--kb-text-muted)] leading-relaxed">
            {analysis.notLeafReason || 'Please take a close, bright daylight photo of one plant leaf.'}
          </p>
        </div>
      )}

      {analysis && analysis.isClearLeaf && analysis.confidence === 'low' && (
        <div className="kb-slip-action p-5 space-y-3">
          <h3 className="text-lg font-bold text-[var(--kb-text)]">{t(language, 'lowConfidenceTitle')}</h3>
          <p className="text-base text-[var(--kb-text-muted)] leading-relaxed">{t(language, 'lowConfidenceBody')}</p>
          <a
            href={`tel:${KISAN_CALL_CENTRE.replace(/-/g, '')}`}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] font-bold text-base"
          >
            <Phone className="w-5 h-5" />
            <span>Kisan Call Centre {KISAN_CALL_CENTRE}</span>
          </a>
        </div>
      )}

      {analysis && analysis.isClearLeaf && analysis.confidence !== 'low' && (
        <div className="kb-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--kb-border)] pb-3">
            <div>
              <p className="text-sm font-semibold text-[var(--kb-text-muted)] tabular-nums">
                {crop.toUpperCase()} · Confidence: {analysis.confidence} · Severity: {analysis.severity}
              </p>
              <h3 className="text-xl font-bold text-[var(--kb-text)] mt-1 flex items-center gap-2">
                {analysis.healthy ? (
                  <CheckCircle2 className="w-5 h-5 text-[var(--kb-ok)] shrink-0" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-[var(--kb-alert)] shrink-0" />
                )}
                <span>{analysis.healthy ? 'Leaf looks healthy' : analysis.likelyDisease}</span>
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onSpeak(analysis.spokenSummary)}
              className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-info-bg)] border border-[var(--kb-primary)] text-[var(--kb-primary)] text-sm font-bold inline-flex items-center gap-2"
            >
              <Volume2 className="w-4 h-4" />
              <span>{t(language, 'sunao')}</span>
            </button>
          </div>

          <p className="text-base leading-relaxed text-[var(--kb-text)]">{analysis.spokenSummary}</p>

          {analysis.visibleSigns.length > 0 && (
            <div>
              <h4 className="text-base font-bold text-[var(--kb-text)] mb-1">Visible signs</h4>
              <ul className="list-disc pl-5 text-base text-[var(--kb-text-muted)] space-y-1">
                {analysis.visibleSigns.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}

          {analysis.possibleCauses.length > 0 && (
            <div>
              <h4 className="text-base font-bold text-[var(--kb-text)] mb-1">Possible causes</h4>
              <ul className="list-disc pl-5 text-base text-[var(--kb-text-muted)] space-y-1">
                {analysis.possibleCauses.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Seeded Remedy Table (non-chemical first, marked NOT YET VERIFIED) */}
          {remedy && (
            <div className="kb-slip-info p-4 space-y-3 bg-[var(--kb-ok-bg)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-bold text-[var(--kb-ok)]">{t(language, 'nonChemicalFirst')}</h4>
                <span className="text-sm font-bold text-[var(--kb-alert)]">
                  {t(language, 'unverifiedLabel')}
                </span>
              </div>
              <ol className="list-decimal pl-5 text-base text-[var(--kb-text)] space-y-1.5">
                {remedy.nonChemicalSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              <div className="pt-2 border-t border-[var(--kb-border)]">
                <h5 className="text-base font-bold text-[var(--kb-ok)] mb-1">{t(language, 'preventionSteps')}</h5>
                <ul className="list-disc pl-5 text-base text-[var(--kb-text)] space-y-1">
                  {remedy.culturalPrevention.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <p className="text-sm text-[var(--kb-text-muted)] font-medium pt-1">
                {UNVERIFIED_NOTICE} {remedy.whenToEscalate}
              </p>
            </div>
          )}

          {!remedy && !analysis.healthy && expertOnly && (
            <div className="kb-slip-action p-4 space-y-3">
              <h4 className="text-base font-bold text-[var(--kb-text)]">{t(language, 'expertEscalation')}</h4>
              <p className="text-base text-[var(--kb-text-muted)]">
                No seeded remedy entry exists for this crop issue yet. We do not guess chemical doses. Please contact your nearest Krishi Vigyan Kendra (KVK) or call Kisan Call Centre {KISAN_CALL_CENTRE}.
              </p>
              <a
                href={`tel:${KISAN_CALL_CENTRE.replace(/-/g, '')}`}
                className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-base font-bold"
              >
                <Phone className="w-5 h-5" />
                <span>Call {KISAN_CALL_CENTRE}</span>
              </a>
            </div>
          )}

          {/* Side-by-side comparison with previous photo for this crop */}
          {previousSameCrop && (
            <div className="pt-2 border-t border-[var(--kb-border)] space-y-2">
              <h4 className="text-base font-bold text-[var(--kb-primary)]">{t(language, 'oldVsNew')}</h4>
              <div className="grid grid-cols-2 gap-3">
                <figure className="space-y-1">
                  <img
                    src={previousSameCrop.photoDataUrl}
                    alt="Previous leaf photo"
                    className="w-full h-36 object-cover rounded-[6px] border border-[var(--kb-border)]"
                  />
                  <figcaption className="text-sm text-[var(--kb-text-muted)] tabular-nums">
                    Before · {previousSameCrop.createdAt.slice(0, 10)}
                  </figcaption>
                </figure>
                <figure className="space-y-1">
                  <img
                    src={photoDataUrl}
                    alt="Latest leaf photo"
                    className="w-full h-36 object-cover rounded-[6px] border-2 border-[var(--kb-primary)]"
                  />
                  <figcaption className="text-sm font-bold text-[var(--kb-primary)]">Today</figcaption>
                </figure>
              </div>
            </div>
          )}

          {/* 3-day follow-up reminder */}
          <div className="pt-1">
            {followUpSaved ? (
              <p className="text-base font-bold text-[var(--kb-ok)]">{t(language, 'followUpSet')}</p>
            ) : (
              <button
                type="button"
                onClick={handleSetFollowUp}
                className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-surface-alt)] border border-[var(--kb-border)] hover:border-[var(--kb-primary)] text-[var(--kb-text)] text-base font-bold inline-flex items-center gap-2 transition-colors"
              >
                <Clock className="w-5 h-5 text-[var(--kb-primary)]" />
                <span>{t(language, 'followUpBtn')}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
