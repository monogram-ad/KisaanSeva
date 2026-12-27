import { useEffect, useState } from 'react';
import { Sprout, Droplets, AlertTriangle, Volume2, Loader2 } from 'lucide-react';
import { getCurrentIndianSeason } from '../shared/distressConfig.ts';
import { aiFetch } from '../lib/authFetch.ts';
import { intentToAvatarClip, normalizeCropValue, standardizeFormField } from '../shared/canonicalValues.ts';
import type {
  AvatarState,
  CropAdviceResult,
  FarmerProfile,
  LanguageCode,
  ReplyIntent,
  SafetyEvaluation,
} from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface CropAdviceViewProps {
  profile: FarmerProfile;
  language: LanguageCode;
  onSaveToDiary: (title: string, summary: string, spoken: string, crop: string, details: Record<string, unknown>) => void;
  onAvatarState: (state: AvatarState) => void;
  onSpeak: (text: string) => void;
  onSafetyEvent: (safety: SafetyEvaluation) => void;
  onReplyCountBump: () => void;
  isOnline: boolean;
  guidedFill?: { nonce: number; field: string; value: string } | null;
  guidedSubmitNonce?: number;
}

export function CropAdviceView({
  profile,
  language,
  onSaveToDiary,
  onAvatarState,
  onSpeak,
  onSafetyEvent,
  onReplyCountBump,
  isOnline,
  guidedFill = null,
  guidedSubmitNonce = 0,
}: CropAdviceViewProps) {
  const [locationText, setLocationText] = useState(
    profile.location?.label || `${profile.village}, ${profile.district}, ${profile.state}`
  );
  const [season, setSeason] = useState(getCurrentIndianSeason());
  const [soilType, setSoilType] = useState('Alluvial / Loamy');
  const [waterSource, setWaterSource] = useState('Tube well / Borewell');
  const [landArea, setLandArea] = useState(`${profile.landArea} ${profile.landUnit}`);
  const [previousCrop, setPreviousCrop] = useState(profile.mainCrops?.[0] || 'Wheat');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<CropAdviceResult | null>(null);

  useEffect(() => {
    if (!guidedFill) return;
    const { field, value } = guidedFill;
    const std = standardizeFormField('crop_advice', field, value);
    if (field === 'location') setLocationText(std);
    else if (field === 'season') setSeason(std);
    else if (field === 'soilType') setSoilType(std);
    else if (field === 'waterSource') setWaterSource(std);
    else if (field === 'landArea') setLandArea(std);
    else if (field === 'previousCrop') setPreviousCrop(normalizeCropValue(value));
  }, [guidedFill]);

  useEffect(() => {
    if (guidedSubmitNonce > 0 && !loading) {
      handleSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedSubmitNonce]);

  const handleSubmit = async () => {
    setErrorMsg('');
    if (profile.isDemo) {
      setErrorMsg('DEMO MODE: Crop advice AI calls require a real signed-in farmer account. Exit Demo Mode to run live advice.');
      return;
    }
    if (!isOnline) {
      setErrorMsg('You are offline. Crop advice needs internet to run; please retry when connected.');
      return;
    }

    setLoading(true);
    onAvatarState('think');
    try {
      const resp = await aiFetch('/api/ai/crop-advice', {
        method: 'POST',
        body: JSON.stringify({
          location: locationText,
          season,
          soilType,
          waterSource,
          landArea,
          previousCrop,
          language,
          addressTerm: profile.addressTerm,
          replyCount: profile.replyCount,
        }),
      });
      const data = (await resp.json()) as {
        safety?: SafetyEvaluation;
        intent?: ReplyIntent;
        advice?: CropAdviceResult;
        error?: string;
      };
      if (data.safety && !data.safety.allowed) {
        onSafetyEvent(data.safety);
        onAvatarState(data.safety.category === 'self_harm' ? 'concerned' : 'ask');
        if (data.safety.replyMessage) onSpeak(data.safety.replyMessage);
        return;
      }
      if (!resp.ok || !data.advice) {
        setErrorMsg(data.error || 'Could not generate crop advice. Please retry.');
        onAvatarState('concerned');
        return;
      }

      setResult(data.advice);
      onReplyCountBump();
      onAvatarState(intentToAvatarClip(data.intent || 'explain'));
      onSpeak(data.advice.spokenSummary);

      const summary = data.advice.options
        .map((o) => `${o.cropName} (water: ${o.waterNeed}): ${o.reason}`)
        .join(' | ');
      onSaveToDiary(
        `Crop advice for ${season}`,
        summary,
        data.advice.spokenSummary,
        data.advice.options[0]?.cropName || 'mixed',
        { advice: data.advice }
      );
    } catch {
      setErrorMsg('Network error. Please retry.');
      onAvatarState('concerned');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-left">
      <div className="border-b border-[var(--kb-border)] pb-3">
        <h2 className="text-2xl sm:text-3xl text-[var(--kb-primary)] leading-tight">
          {t(language, 'cropAdviceTitle')}
        </h2>
      </div>

      <div className="kb-card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-base font-bold text-[var(--kb-text)] mb-1">Location</label>
            <input
              type="text"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
            />
          </div>
          <div>
            <label className="block text-base font-bold text-[var(--kb-text)] mb-1">{t(language, 'seasonLabel')}</label>
            <select
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
            >
              <option value="Rabi">Rabi (Winter)</option>
              <option value="Kharif">Kharif (Monsoon)</option>
              <option value="Zaid">Zaid (Summer)</option>
            </select>
          </div>
          <div>
            <label className="block text-base font-bold text-[var(--kb-text)] mb-1">{t(language, 'soilTypeLabel')}</label>
            <select
              value={soilType}
              onChange={(e) => setSoilType(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
            >
              <option value="Alluvial / Loamy">Alluvial / Loamy</option>
              <option value="Clay / Heavy">Clay / Heavy</option>
              <option value="Sandy / Light">Sandy / Light</option>
              <option value="Black cotton soil">Black cotton soil</option>
              <option value="Red soil">Red soil</option>
            </select>
          </div>
          <div>
            <label className="block text-base font-bold text-[var(--kb-text)] mb-1">{t(language, 'waterSourceLabel')}</label>
            <select
              value={waterSource}
              onChange={(e) => setWaterSource(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
            >
              <option value="Tube well / Borewell">Tube well / Borewell</option>
              <option value="Canal irrigation">Canal irrigation</option>
              <option value="Rainfed only">Rainfed only</option>
              <option value="Drip / Sprinkler">Drip / Sprinkler</option>
            </select>
          </div>
          <div>
            <label className="block text-base font-bold text-[var(--kb-text)] mb-1">{t(language, 'landAreaLabel')}</label>
            <input
              type="text"
              value={landArea}
              onChange={(e) => setLandArea(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
            />
          </div>
          <div>
            <label className="block text-base font-bold text-[var(--kb-text)] mb-1">{t(language, 'previousCropLabel')}</label>
            <input
              type="text"
              value={previousCrop}
              onChange={(e) => setPreviousCrop(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleSubmit}
          className="w-full min-h-[52px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
        >
          {loading && <Loader2 className="w-5 h-5 animate-spin" />}
          <span>{t(language, 'getAdviceBtn')}</span>
        </button>

        {errorMsg && (
          <p className="kb-slip-alert p-3.5 text-base font-medium text-[var(--kb-alert)]">
            {errorMsg}
          </p>
        )}
      </div>

      {result && (
        <div className="space-y-4">
          <div className="kb-slip-action p-4 text-base font-semibold text-[var(--kb-text)] flex flex-wrap items-center justify-between gap-3">
            <span>{t(language, 'estimatesNote')}</span>
            <button
              type="button"
              onClick={() => onSpeak(result.spokenSummary)}
              className="shrink-0 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-bg)] border border-[var(--kb-accent)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Volume2 className="w-4 h-4 text-[var(--kb-accent)]" />
              <span>{t(language, 'sunao')}</span>
            </button>
          </div>

          <div className="kb-card divide-y divide-[var(--kb-border)] overflow-hidden">
            {result.options.map((opt, idx) => (
              <div key={idx} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-[var(--kb-primary)] flex items-center gap-2">
                    <Sprout className="w-5 h-5 text-[var(--kb-ok)] shrink-0" />
                    <span className="tabular-nums">{idx + 1}.</span>
                    <span>{opt.cropName}</span>
                  </h3>
                  <span className="text-sm font-semibold text-[var(--kb-text-muted)] inline-flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-[var(--kb-primary)]" />
                    <span>Water need: {opt.waterNeed} · {opt.durationNote}</span>
                  </span>
                </div>
                <p className="text-base text-[var(--kb-text)] leading-relaxed">{opt.reason}</p>
                {opt.mainRisks.length > 0 && (
                  <div className="pt-1">
                    <p className="text-sm font-bold text-[var(--kb-alert)] flex items-center gap-1.5 mb-1">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Main risks to watch</span>
                    </p>
                    <ul className="list-disc pl-5 text-base text-[var(--kb-text-muted)] space-y-0.5">
                      {opt.mainRisks.map((r, ri) => (
                        <li key={ri}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
          {result.disclaimer && (
            <p className="text-sm text-[var(--kb-text-muted)] px-1">{result.disclaimer}</p>
          )}
        </div>
      )}
    </div>
  );
}
