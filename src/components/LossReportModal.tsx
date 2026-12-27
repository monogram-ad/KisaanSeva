import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Upload,
  X,
  ShieldCheck,
} from 'lucide-react';
import { collection, doc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import {
  anonymiseFarmerId,
  compressImageDataUrl,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import {
  BIGHA_TO_ACRE,
  calculateLossDistress,
  coarsenCoordinate,
  DISTRESS_CONFIG,
  getCurrentIndianSeason,
} from '../shared/distressConfig.ts';
import {
  getDisplayCropLabel,
  normalizeCropValue,
  normalizeLandUnit,
  normalizeLossCause,
  normalizeSeverity,
} from '../shared/canonicalValues.ts';
import type {
  AvatarState,
  BighaType,
  DistressBreakdown,
  FarmerProfile,
  LandUnit,
  LanguageCode,
  LossReport,
  NeighbourhoodSignal,
  OfficerAlert,
  SeverityLevel,
} from '../shared/types.ts';
import { enqueueOfflineAction } from '../lib/offlineStore.ts';
import { aiFetch } from '../lib/authFetch.ts';
import { t } from '../i18n/translations.ts';
import { ts } from '../i18n/spokenStrings.ts';

interface LossReportModalProps {
  open: boolean;
  onClose: () => void;
  profile: FarmerProfile;
  language: LanguageCode;
  existingReports: LossReport[];
  onSaved: (report: LossReport, queuedOffline?: boolean) => void;
  onAvatarState: (state: AvatarState) => void;
  onSpeak: (text: string) => void;
  isOnline: boolean;
  guidedFill?: { nonce: number; field: string; value: string } | null;
  guidedReviewNonce?: number;
}

export function LossReportModal({
  open,
  onClose,
  profile,
  language,
  existingReports,
  onSaved,
  onAvatarState,
  onSpeak,
  isOnline,
  guidedFill = null,
  guidedReviewNonce = 0,
}: LossReportModalProps) {
  const [crop, setCrop] = useState(profile.mainCrops?.[0] || 'wheat');
  const [sownArea, setSownArea] = useState(String(profile.landArea || '2'));
  const [areaLost, setAreaLost] = useState('');
  const [unit, setUnit] = useState<LandUnit>(profile.landUnit || 'acre');
  const [bighaType, setBighaType] = useState<BighaType | ''>(profile.bighaType || '');
  const [cause, setCause] = useState('Yellow rust / disease');
  const [severity, setSeverity] = useState<SeverityLevel>('moderate');
  const [dateOfLoss, setDateOfLoss] = useState(new Date().toISOString().slice(0, 10));
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [signals, setSignals] = useState<NeighbourhoodSignal[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeField, setActiveField] = useState<string | null>(null);

  const season = getCurrentIndianSeason();
  const problemKey = cause.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'crop_loss';

  useEffect(() => {
    if (!open || !isOnline) return;
    getDocs(query(collection(db, 'neighbourhoodSignals'), limit(120)))
      .then((snap) => {
        setSignals(snap.docs.map((d) => d.data() as NeighbourhoodSignal));
      })
      .catch(() => {});
  }, [open, isOnline]);

  useEffect(() => {
    if (!guidedFill) return;
    const { field, value, nonce } = guidedFill;
    if (field === 'crop') setCrop(normalizeCropValue(value));
    else if (field === 'sownArea') setSownArea(value.replace(/[^\d.]/g, ''));
    else if (field === 'areaLost') setAreaLost(value.replace(/[^\d.]/g, ''));
    else if (field === 'unit') setUnit(normalizeLandUnit(value));
    else if (field === 'cause') setCause(normalizeLossCause(value));
    else if (field === 'severity') setSeverity(normalizeSeverity(value));
    else if (field === 'dateOfLoss') setDateOfLoss(value);
    setActiveField(field);
    window.dispatchEvent(
      new CustomEvent('avni:field-focus', {
        detail: { field, source: 'voice', nonce },
      })
    );
  }, [guidedFill]);

  useEffect(() => {
    if (guidedReviewNonce > 0 && open) {
      setConfirmOpen(true);
    }
  }, [guidedReviewNonce, open]);

  if (!open) return null;

  const sownNum = Number(sownArea) || 0;
  const lostNum = Number(areaLost) || 0;
  const seasonTimestamps = [
    ...existingReports.filter((r) => r.season === season).map((r) => r.createdAt),
    new Date().toISOString(),
  ];

  const breakdown: DistressBreakdown = calculateLossDistress({
    sownArea: sownNum,
    areaLost: lostNum,
    severity,
    reportTimestampsInSeason: seasonTimestamps,
    lat: profile.location?.lat,
    lng: profile.location?.lng,
    crop,
    problemKey,
    signals,
  });

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const reader = new FileReader();
      const raw = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('read error'));
        reader.readAsDataURL(file);
      });
      const compressed = await compressImageDataUrl(raw, 800, 0.7);
      setPhotoDataUrl(compressed);
    } catch {
      setErrorMsg('Could not read photo.');
    }
  };

  const handleReviewBeforeSave = async () => {
    setErrorMsg('');
    if (sownNum <= 0 || lostNum < 0 || lostNum > sownNum * 1.5) {
      setErrorMsg(ts(language, 'lossInvalidAreaError'));
      return;
    }
    if (unit === 'bigha' && !bighaType) {
      setErrorMsg(ts(language, 'lossBighaError'));
      return;
    }
    setConfirmOpen(true);
    onAvatarState('ask');
    const displayCrop = getDisplayCropLabel(crop, language);
    const localizedReadback = ts(language, 'lossReadback', {
      crop: displayCrop,
      sown: sownNum,
      lost: lostNum,
      unit,
      cause: cause.replace(/_/g, ' '),
      score: breakdown.score,
    });
    onSpeak(localizedReadback);
  };

  const handleSaveReport = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setErrorMsg('');
    onAvatarState('think');

    const reportId = `loss_${Date.now()}`;
    const now = new Date().toISOString();
    const canSendOfficerAlert =
      breakdown.tier === 'alert' &&
      profile.officerConsent &&
      Boolean(profile.location?.confirmed);

    let alertBlockedReason = '';
    if (breakdown.tier === 'alert') {
      if (!profile.officerConsent) {
        alertBlockedReason = t(language, 'alertNotSentNoConsent');
      } else if (!profile.location?.confirmed) {
        alertBlockedReason = t(language, 'alertNotSentNoLocation');
      }
    }

    const canonicalCrop = normalizeCropValue(crop);
    const canonicalCause = normalizeLossCause(cause);
    const report: LossReport = {
      id: reportId,
      ownerId: profile.uid,
      crop: canonicalCrop,
      cause: canonicalCause,
      problemKey: canonicalCause,
      sownArea: sownNum,
      areaLost: lostNum,
      unit,
      bighaType: unit === 'bigha' ? bighaType : '',
      severity,
      dateOfLoss,
      season,
      ...(photoDataUrl ? { photoDataUrl } : {}),
      breakdown,
      alertSentToOfficer: canSendOfficerAlert,
      ...(alertBlockedReason ? { alertBlockedReason } : {}),
      ...(profile.location ? { confirmedLocation: profile.location } : {}),
      ...(profile.isDemo ? { isDemo: true } : {}),
      createdAt: now,
    };

    if (profile.isDemo) {
      setBusy(false);
      onSaved({ ...report, alertSentToOfficer: false, alertBlockedReason: 'DEMO MODE: Saved locally only; real officers were not alerted.' }, false);
      onAvatarState('happy');
      onClose();
      return;
    }

    if (!isOnline) {
      await enqueueOfflineAction('loss_report', report as unknown as Record<string, unknown>);
      setBusy(false);
      onSaved(report, true);
      onAvatarState('happy');
      onClose();
      return;
    }

    try {
      await setDoc(doc(db, 'farmers', profile.uid, 'lossReports', reportId), report);
    } catch (fsErr) {
      handleFirestoreError(fsErr, OperationType.CREATE, `farmers/${profile.uid}/lossReports/${reportId}`);
    }

    if (profile.location?.confirmed) {
      try {
        const anonHash = await anonymiseFarmerId(profile.uid);
        const sigId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'neighbourhoodSignals', sigId), {
          id: sigId,
          crop: crop.toLowerCase(),
          problemKey,
          coarseLat: coarsenCoordinate(profile.location.lat),
          coarseLng: coarsenCoordinate(profile.location.lng),
          season,
          farmerAnonHash: anonHash,
          reportedAt: now,
        });

        if (breakdown.nearbyMatchingCount + 1 >= DISTRESS_CONFIG.thresholds.nearbyDiseaseAlertCount) {
          const nid = `notif_near_${Date.now()}`;
          const msg = `${breakdown.nearbyMatchingCount + 1} farmers in your area recently reported ${cause} in ${crop}. Check your fields early.`;
          await setDoc(doc(db, 'farmers', profile.uid, 'notifications', nid), {
            id: nid,
            ownerId: profile.uid,
            type: 'urgent',
            title: `Nearby alert: ${crop}`,
            body: msg,
            spokenText: msg,
            read: false,
            source: 'cluster',
            createdAt: now,
          });
        }
      } catch {
        // Non-fatal
      }
    }

    if (canSendOfficerAlert && profile.location) {
      const alertId = `alert_${Date.now()}`;
      const alertDoc: OfficerAlert = {
        id: alertId,
        farmerUid: profile.uid,
        farmerName: profile.name,
        farmerPhone: profile.phone,
        village: profile.location.village || profile.village,
        district: profile.location.district || profile.district,
        state: profile.location.state || profile.state,
        pincode: profile.location.pincode || profile.pincode,
        lat: profile.location.lat,
        lng: profile.location.lng,
        crop: crop.toLowerCase(),
        cause,
        problemKey,
        sownArea: sownNum,
        areaLost: lostNum,
        unit,
        score: breakdown.score,
        tier: breakdown.tier,
        breakdown,
        triggerReason: breakdown.overrideReason || `Distress score ${breakdown.score}`,
        status: 'new',
        officerNote: '',
        lastOfficerMessage: '',
        acknowledgedByOfficer: false,
        createdAt: now,
        updatedAt: now,
      };
      try {
        await setDoc(doc(db, 'officerAlerts', alertId), alertDoc);
        const nid = `notif_alert_${Date.now()}`;
        const alertMsg = t(language, 'alertSentHonest');
        await setDoc(doc(db, 'farmers', profile.uid, 'notifications', nid), {
          id: nid,
          ownerId: profile.uid,
          type: 'info',
          title: `Officer alert sent (${crop})`,
          body: `${alertMsg} Score: ${breakdown.score}/100.`,
          spokenText: alertMsg,
          read: false,
          source: 'officer_alert',
          createdAt: now,
        });
      } catch (err) {
        setErrorMsg(ts(language, 'lossAlertPartialError'));
        console.error(err);
      }
    }

    setBusy(false);
    onAvatarState(breakdown.tier === 'alert' ? 'alert' : breakdown.tier === 'watchlist' ? 'concerned' : 'happy');
    onSpeak(
      canSendOfficerAlert
        ? t(language, 'alertSentHonest')
        : alertBlockedReason || ts(language, 'lossSaved', { score: breakdown.score })
    );
    onSaved(report, false);
    onClose();
  };

  const slipClass =
    breakdown.tier === 'alert'
      ? 'kb-slip-alert'
      : breakdown.tier === 'watchlist'
        ? 'kb-slip-action'
        : 'kb-slip-info';

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
      <div
        data-modal-boundary="true"
        data-form-boundary="true"
        role="dialog"
        aria-modal="true"
        className="kb-card max-w-xl w-full p-5 sm:p-6 space-y-4 my-auto max-h-[92vh] overflow-y-auto text-left"
      >
        <div className="flex items-center justify-between border-b border-[var(--kb-border)] pb-3 gap-2">
          <h2 className="text-2xl text-[var(--kb-text)]">{t(language, 'lossTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            <span>{t(language, 'close')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'crop' ? 'true' : undefined}>
            <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">Crop</label>
            <input
              type="text"
              value={crop}
              onFocus={() => setActiveField('crop')}
              onChange={(e) => setCrop(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
            />
          </div>
          <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'dateOfLoss' ? 'true' : undefined}>
            <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">{t(language, 'dateLabel')}</label>
            <input
              type="date"
              value={dateOfLoss}
              onFocus={() => setActiveField('dateOfLoss')}
              onChange={(e) => setDateOfLoss(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
            />
          </div>
          <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'sownArea' ? 'true' : undefined}>
            <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">{t(language, 'sownAreaLabel')}</label>
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={sownArea}
              onFocus={() => setActiveField('sownArea')}
              onChange={(e) => setSownArea(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base tabular-nums"
            />
          </div>
          <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'areaLost' ? 'true' : undefined}>
            <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">{t(language, 'areaLostLabel')}</label>
            <input
              type="number"
              min="0"
              step="0.1"
              value={areaLost}
              onFocus={() => setActiveField('areaLost')}
              onChange={(e) => setAreaLost(e.target.value)}
              placeholder="1.5"
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base tabular-nums"
            />
          </div>
          <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'unit' ? 'true' : undefined}>
            <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">{t(language, 'landUnitLabel')}</label>
            <select
              value={unit}
              onFocus={() => setActiveField('unit')}
              onChange={(e) => setUnit(e.target.value as LandUnit)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
            >
              <option value="acre">Acre</option>
              <option value="hectare">Hectare</option>
              <option value="bigha">Bigha</option>
            </select>
          </div>
          <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'severity' ? 'true' : undefined}>
            <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">{t(language, 'severityLabel')}</label>
            <select
              value={severity}
              onFocus={() => setActiveField('severity')}
              onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
            >
              <option value="mild">Mild (0.3)</option>
              <option value="moderate">Moderate (0.6)</option>
              <option value="severe">Severe (0.9)</option>
              <option value="unknown">Unknown (0)</option>
            </select>
          </div>
        </div>

        {unit === 'bigha' && (
          <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'bighaType' ? 'true' : undefined}>
            <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">{t(language, 'bighaTypeLabel')}</label>
            <select
              value={bighaType}
              onFocus={() => setActiveField('bighaType')}
              onChange={(e) => setBighaType(e.target.value as BighaType)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-accent)] bg-[var(--kb-warn-bg)] text-base"
            >
              <option value="">Select local bigha…</option>
              {(Object.keys(BIGHA_TO_ACRE) as BighaType[]).map((bt) => (
                <option key={bt} value={bt}>{BIGHA_TO_ACRE[bt].label}</option>
              ))}
            </select>
          </div>
        )}

        <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'cause' ? 'true' : undefined}>
          <label className="block text-base font-bold mb-1 text-[var(--kb-text)]">{t(language, 'causeLabel')}</label>
          <input
            type="text"
            value={cause}
            onFocus={() => setActiveField('cause')}
            onChange={(e) => setCause(e.target.value)}
            placeholder="e.g., Flood, yellow rust, hailstorm, pest attack"
            className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
          />
        </div>

        <div data-field-row="true" data-active-field={!confirmOpen && activeField === 'photo' ? 'true' : undefined}>
          <label className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-base font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Optional photo</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onFocus={() => setActiveField('photo')}
              onChange={(e) => handlePhoto(e.target.files?.[0])}
            />
          </label>
          {photoDataUrl && (
            <img src={photoDataUrl} alt="Loss preview" className="mt-2 h-24 rounded-[6px] object-cover border border-[var(--kb-border)]" />
          )}
        </div>

        {/* Live Distress Score stamped slip */}
        <div className={`${slipClass} p-4 space-y-2.5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--kb-text-muted)]">{t(language, 'scoreLabel')}</p>
              <p className="text-3xl font-bold tabular-nums text-[var(--kb-text)]">{breakdown.score} / 100</p>
            </div>
            <span className="text-base font-bold text-[var(--kb-text)] flex items-center gap-1.5">
              {breakdown.tier === 'alert' && <AlertTriangle className="w-5 h-5 text-[var(--kb-alert)]" />}
              <span>
                {breakdown.tier === 'alert'
                  ? t(language, 'tierAlert')
                  : breakdown.tier === 'watchlist'
                    ? t(language, 'tierWatchlist')
                    : t(language, 'tierAdvice')}
              </span>
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm tabular-nums border-t border-[var(--kb-border)] pt-2.5">
            <div><span className="text-[var(--kb-text-muted)]">L (30%):</span> <b>{breakdown.L}</b></div>
            <div><span className="text-[var(--kb-text-muted)]">R (25%):</span> <b>{breakdown.R}</b></div>
            <div><span className="text-[var(--kb-text-muted)]">C (25%):</span> <b>{breakdown.C}</b></div>
            <div><span className="text-[var(--kb-text-muted)]">S (20%):</span> <b>{breakdown.S}</b></div>
          </div>
          {breakdown.overrideReason && (
            <p className="text-sm font-bold text-[var(--kb-alert)]">{breakdown.overrideReason}</p>
          )}
          <p className="text-sm text-[var(--kb-text-muted)] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {profile.officerConsent
                ? profile.location?.confirmed
                  ? 'Sharing consent active · confirmed location saved.'
                  : 'Consent active, but confirm location in Weather tab before officer alert can be sent.'
                : 'No officer sharing consent — report stays strictly private.'}
            </span>
          </p>
        </div>

        {errorMsg && (
          <p className="kb-slip-alert p-3 text-base font-medium text-[var(--kb-text)]">
            {errorMsg}
          </p>
        )}

        {confirmOpen ? (
          <div data-active-field="true" className="kb-slip-info p-4 space-y-3">
            <p className="text-base font-bold text-[var(--kb-text)]">{t(language, 'confirmReadbackTitle')}</p>
            <p className="text-base text-[var(--kb-text-muted)]">
              {crop}: {areaLost} / {sownArea} {unit} lost due to {cause}. Score {breakdown.score}/100.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[48px] rounded-[6px] bg-[var(--kb-surface-alt)] border border-[var(--kb-border)] text-[var(--kb-text)] font-bold text-base"
              >
                {t(language, 'confirmEdit')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveReport}
                className="min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] font-bold text-base flex items-center justify-center gap-1.5"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{t(language, 'confirmYes')}</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleReviewBeforeSave}
            className="w-full min-h-[52px] rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] font-bold text-base"
          >
            Review & confirm report
          </button>
        )}
      </div>
    </div>
  );
}
