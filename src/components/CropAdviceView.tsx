import { useEffect, useRef, useState } from 'react';
import { Sprout, Droplets, AlertTriangle, Volume2, Loader2 } from 'lucide-react';
import { getCurrentIndianSeason } from '../shared/distressConfig.ts';
import { getDefaultCropAdvicePreset } from '../shared/defaultCropAdvice.ts';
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

interface StreamingOptionDraft {
  cropName: string;
  reason: string;
  waterNeed: 'low' | 'medium' | 'high' | null;
  durationNote: string;
  mainRisks: string[];
}

interface StreamingAdviceDraft {
  options: [StreamingOptionDraft, StreamingOptionDraft, StreamingOptionDraft];
  spokenSummary: string;
  disclaimer: string;
}

function createEmptyDraft(): StreamingAdviceDraft {
  const emptyOpt = (): StreamingOptionDraft => ({
    cropName: '',
    reason: '',
    waterNeed: null,
    durationNote: '',
    mainRisks: [],
  });
  return {
    options: [emptyOpt(), emptyOpt(), emptyOpt()],
    spokenSummary: '',
    disclaimer: '',
  };
}

function adviceToDraft(advice: CropAdviceResult): StreamingAdviceDraft {
  const emptyOpt = (): StreamingOptionDraft => ({
    cropName: '',
    reason: '',
    waterNeed: null,
    durationNote: '',
    mainRisks: [],
  });
  const opts: [StreamingOptionDraft, StreamingOptionDraft, StreamingOptionDraft] = [
    emptyOpt(),
    emptyOpt(),
    emptyOpt(),
  ];
  advice.options.slice(0, 3).forEach((o, i) => {
    opts[i] = {
      cropName: o.cropName,
      reason: o.reason,
      waterNeed: o.waterNeed,
      durationNote: o.durationNote,
      mainRisks: [...o.mainRisks],
    };
  });
  return {
    options: opts,
    spokenSummary: advice.spokenSummary,
    disclaimer: advice.disclaimer,
  };
}

type SseEvent =
  | { type: 'status'; stage: 'checking' | 'generating' }
  | { type: 'safety'; safety: SafetyEvaluation }
  | { type: 'error'; status?: number; scope?: string; error: string }
  | {
      type: 'field' | 'partial';
      optionIndex?: number;
      field: 'cropName' | 'waterNeed' | 'durationNote' | 'reason' | 'risk' | 'spokenSummary' | 'disclaimer';
      value: string;
    }
  | { type: 'done'; safety?: SafetyEvaluation; intent?: ReplyIntent; advice: CropAdviceResult };

function SkeletonLine({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block rounded-[4px] bg-[var(--kb-surface-alt)] animate-pulse ${className}`}
    />
  );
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
  const [draft, setDraft] = useState<StreamingAdviceDraft | null>(null);
  const [hasFinalResult, setHasFinalResult] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const presetTimersRef = useRef<number[]>([]);

  const initialDefaultsRef = useRef({
    locationText: (
      profile.location?.label || `${profile.village}, ${profile.district}, ${profile.state}`
    )
      .trim()
      .toLowerCase(),
    season: getCurrentIndianSeason(),
    soilType: 'Alluvial / Loamy',
    waterSource: 'Tube well / Borewell',
    landArea: `${profile.landArea} ${profile.landUnit}`.trim().toLowerCase(),
    previousCrop: (profile.mainCrops?.[0] || 'Wheat').trim().toLowerCase(),
  });

  const clearPresetTimers = () => {
    for (const id of presetTimersRef.current) {
      window.clearTimeout(id);
    }
    presetTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      clearPresetTimers();
    };
  }, []);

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

  const applyFinalAdvice = (advice: CropAdviceResult, intent: ReplyIntent = 'explain') => {
    setDraft(adviceToDraft(advice));
    setHasFinalResult(true);
    onReplyCountBump();
    onAvatarState(intentToAvatarClip(intent));
    onSpeak(advice.spokenSummary);

    const summary = advice.options
      .map((o) => `${o.cropName} (water: ${o.waterNeed}): ${o.reason}`)
      .join(' | ');
    onSaveToDiary(
      `Crop advice for ${season}`,
      summary,
      advice.spokenSummary,
      advice.options[0]?.cropName || 'mixed',
      { advice }
    );
  };

  const applyChunkEvent = (ev: Extract<SseEvent, { type: 'field' | 'partial' }>) => {
    setDraft((prev) => {
      const base = prev ?? createEmptyDraft();
      const nextOptions: [StreamingOptionDraft, StreamingOptionDraft, StreamingOptionDraft] = [
        { ...base.options[0], mainRisks: [...base.options[0].mainRisks] },
        { ...base.options[1], mainRisks: [...base.options[1].mainRisks] },
        { ...base.options[2], mainRisks: [...base.options[2].mainRisks] },
      ];
      let spokenSummary = base.spokenSummary;
      let disclaimer = base.disclaimer;

      if (ev.field === 'spokenSummary') {
        spokenSummary = ev.value;
      } else if (ev.field === 'disclaimer') {
        disclaimer = ev.value;
      } else if (typeof ev.optionIndex === 'number' && ev.optionIndex >= 0 && ev.optionIndex < 3) {
        const opt = nextOptions[ev.optionIndex];
        if (ev.field === 'cropName') opt.cropName = ev.value;
        else if (ev.field === 'waterNeed') {
          const w = ev.value.toLowerCase();
          opt.waterNeed = w === 'high' ? 'high' : w === 'low' ? 'low' : 'medium';
        } else if (ev.field === 'durationNote') opt.durationNote = ev.value;
        else if (ev.field === 'reason') opt.reason = ev.value;
        else if (ev.field === 'risk' && ev.type === 'field') {
          if (!opt.mainRisks.includes(ev.value) && opt.mainRisks.length < 5) {
            opt.mainRisks.push(ev.value);
          }
        }
      }

      return { options: nextOptions, spokenSummary, disclaimer };
    });
  };

  const isUsingDefaultValues = () => {
    const d = initialDefaultsRef.current;
    return (
      locationText.trim().toLowerCase() === d.locationText &&
      season === d.season &&
      soilType === d.soilType &&
      waterSource === d.waterSource &&
      landArea.trim().toLowerCase() === d.landArea &&
      previousCrop.trim().toLowerCase() === d.previousCrop
    );
  };

  const playPresetProgressively = (preset: CropAdviceResult) => {
    clearPresetTimers();
    abortRef.current?.abort();
    abortRef.current = null;

    setHasFinalResult(false);
    setDraft(createEmptyDraft());
    setLoading(true);
    onAvatarState('think');

    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(fn, delayMs);
      presetTimersRef.current.push(id);
    };

    let tMs = 60;
    preset.options.forEach((opt, idx) => {
      schedule(tMs, () => {
        applyChunkEvent({ type: 'field', optionIndex: idx, field: 'cropName', value: opt.cropName });
        applyChunkEvent({ type: 'field', optionIndex: idx, field: 'waterNeed', value: opt.waterNeed });
        applyChunkEvent({ type: 'field', optionIndex: idx, field: 'durationNote', value: opt.durationNote });
      });
      tMs += 90;
      schedule(tMs, () => {
        applyChunkEvent({ type: 'field', optionIndex: idx, field: 'reason', value: opt.reason });
      });
      tMs += 80;
      schedule(tMs, () => {
        opt.mainRisks.forEach((risk) => {
          applyChunkEvent({ type: 'field', optionIndex: idx, field: 'risk', value: risk });
        });
      });
      tMs += 60;
    });

    schedule(tMs, () => {
      applyChunkEvent({ type: 'field', field: 'spokenSummary', value: preset.spokenSummary });
      applyChunkEvent({ type: 'field', field: 'disclaimer', value: preset.disclaimer });
      setLoading(false);
      applyFinalAdvice(preset, 'explain');
    });
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    clearPresetTimers();

    // Fast path: when all prefilled default values are unchanged, serve stored estimates
    // progressively through the same skeleton-to-card fill. Changing ANY field uses live AI.
    if (isUsingDefaultValues()) {
      const preset = getDefaultCropAdvicePreset(language, season);
      if (preset) {
        playPresetProgressively(preset);
        return;
      }
    }

    if (profile.isDemo) {
      setErrorMsg('DEMO MODE: Crop advice AI calls require a real signed-in farmer account. Reset to default values for the stored estimate, or exit Demo Mode for live advice.');
      return;
    }
    if (!isOnline) {
      setErrorMsg('You are offline. Crop advice needs internet to run; please retry when connected.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // Immediately show skeleton layout so user never stares at a blank screen
    setHasFinalResult(false);
    setDraft(createEmptyDraft());
    setLoading(true);
    onAvatarState('think');

    const payload = JSON.stringify({
      location: locationText,
      season,
      soilType,
      waterSource,
      landArea,
      previousCrop,
      language,
      addressTerm: profile.addressTerm,
      replyCount: profile.replyCount,
    });

    try {
      const resp = await aiFetch('/api/ai/crop-advice/stream', {
        method: 'POST',
        body: payload,
        signal: controller.signal,
      });

      const contentType = resp.headers.get('content-type') || '';

      // Pre-stream JSON error (e.g., 401, 429, 400 validation)
      if (!contentType.includes('text/event-stream')) {
        if (resp.status === 404) {
          // Graceful fallback to standard endpoint if stream route unavailable
          const fallbackResp = await aiFetch('/api/ai/crop-advice', {
            method: 'POST',
            body: payload,
            signal: controller.signal,
          });
          const data = (await fallbackResp.json()) as {
            safety?: SafetyEvaluation;
            intent?: ReplyIntent;
            advice?: CropAdviceResult;
            error?: string;
          };
          if (data.safety && !data.safety.allowed) {
            setDraft(null);
            onSafetyEvent(data.safety);
            onAvatarState(data.safety.category === 'self_harm' ? 'concerned' : 'ask');
            if (data.safety.replyMessage) onSpeak(data.safety.replyMessage);
            return;
          }
          if (!fallbackResp.ok || !data.advice) {
            setDraft(null);
            setErrorMsg(data.error || 'Could not generate crop advice. Please retry.');
            onAvatarState('concerned');
            return;
          }
          applyFinalAdvice(data.advice, data.intent || 'explain');
          return;
        }

        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        setDraft(null);
        setErrorMsg(errData.error || 'Could not generate crop advice. Please retry.');
        onAvatarState('concerned');
        return;
      }

      if (!resp.body) {
        setDraft(null);
        setErrorMsg('Streaming is not available in this browser. Please retry.');
        onAvatarState('concerned');
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let sseBuffer = '';
      let completed = false;
      let stoppedEarly = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const blocks = sseBuffer.split('\n\n');
        sseBuffer = blocks.pop() ?? '';

        for (const block of blocks) {
          const dataLine = block
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!dataLine) continue;
          const jsonStr = dataLine.slice(5).trim();
          if (!jsonStr) continue;

          let ev: SseEvent;
          try {
            ev = JSON.parse(jsonStr) as SseEvent;
          } catch {
            continue;
          }

          if (ev.type === 'safety') {
            stoppedEarly = true;
            setDraft(null);
            onSafetyEvent(ev.safety);
            onAvatarState(ev.safety.category === 'self_harm' ? 'concerned' : 'ask');
            if (ev.safety.replyMessage) onSpeak(ev.safety.replyMessage);
            break;
          }
          if (ev.type === 'error') {
            stoppedEarly = true;
            setDraft(null);
            setErrorMsg(ev.error || 'Could not generate crop advice. Please retry.');
            onAvatarState('concerned');
            break;
          }
          if (ev.type === 'field' || ev.type === 'partial') {
            applyChunkEvent(ev);
          }
          if (ev.type === 'done') {
            completed = true;
            applyFinalAdvice(ev.advice, ev.intent || 'explain');
          }
        }
        if (stoppedEarly) break;
      }

      if (!completed && !stoppedEarly && !controller.signal.aborted) {
        setDraft((prev) => {
          const hasAny = prev?.options.some((o) => o.cropName.trim().length > 0);
          if (!hasAny) {
            setErrorMsg('Received an incomplete crop recommendation. Please retry.');
            onAvatarState('concerned');
            return null;
          }
          return prev;
        });
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setDraft(null);
      setErrorMsg('Network error. Please retry.');
      onAvatarState('concerned');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
        abortRef.current = null;
      }
    }
  };

  // Once finished, show only populated crop cards; while streaming, show all 3 slots with skeletons
  const visibleOptions = draft
    ? hasFinalResult
      ? draft.options.filter((o) => o.cropName.trim().length > 0)
      : draft.options
    : [];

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

      {draft && (
        <div className="space-y-4" aria-busy={loading}>
          {/* Estimates strip with live audio trigger */}
          <div className="kb-slip-action p-4 text-base font-semibold text-[var(--kb-text)] flex flex-wrap items-center justify-between gap-3">
            <span>{t(language, 'estimatesNote')}</span>
            {draft.spokenSummary ? (
              <button
                type="button"
                onClick={() => onSpeak(draft.spokenSummary)}
                className="shrink-0 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-bg)] border border-[var(--kb-accent)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4 text-[var(--kb-accent)]" />
                <span>{t(language, 'sunao')}</span>
              </button>
            ) : (
              <SkeletonLine className="h-[44px] w-28 shrink-0" />
            )}
          </div>

          {/* 3 progressive crop cards: each blank fills from skeleton to content as chunks arrive */}
          <div className="kb-card divide-y divide-[var(--kb-border)] overflow-hidden">
            {visibleOptions.map((opt, idx) => {
              const hasName = opt.cropName.trim().length > 0;
              const hasMeta = opt.waterNeed !== null || opt.durationNote.trim().length > 0;
              const hasReason = opt.reason.trim().length > 0;
              const hasRisks = opt.mainRisks.length > 0;

              return (
                <div key={idx} className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-[var(--kb-primary)] flex items-center gap-2 min-w-0 flex-1">
                      <Sprout className="w-5 h-5 text-[var(--kb-ok)] shrink-0" />
                      <span className="tabular-nums shrink-0">{idx + 1}.</span>
                      {hasName ? (
                        <span>{opt.cropName}</span>
                      ) : (
                        <SkeletonLine className="h-5 w-40 max-w-full" />
                      )}
                    </h3>
                    <span className="text-sm font-semibold text-[var(--kb-text-muted)] inline-flex items-center gap-1.5">
                      <Droplets className="w-4 h-4 text-[var(--kb-primary)] shrink-0" />
                      {hasMeta ? (
                        <span>
                          Water need: {opt.waterNeed || 'medium'}
                          {opt.durationNote ? ` · ${opt.durationNote}` : ''}
                        </span>
                      ) : (
                        <SkeletonLine className="h-4 w-36" />
                      )}
                    </span>
                  </div>

                  {hasReason ? (
                    <p className="text-base text-[var(--kb-text)] leading-relaxed">{opt.reason}</p>
                  ) : (
                    <div className="space-y-2 py-1">
                      <SkeletonLine className="h-4 w-full" />
                      <SkeletonLine className="h-4 w-4/5" />
                    </div>
                  )}

                  {hasRisks ? (
                    <div className="pt-1">
                      <p className="text-sm font-bold text-[var(--kb-alert)] flex items-center gap-1.5 mb-1">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Main risks to watch</span>
                      </p>
                      <ul className="list-disc pl-5 text-base text-[var(--kb-text-muted)] space-y-0.5">
                        {opt.mainRisks.map((r, ri) => (
                          <li key={ri}>{r}</li>
                        ))}
                        {loading &&
                          opt.mainRisks.length < 2 &&
                          !draft.options[idx + 1]?.cropName && (
                            <li className="list-none -ml-5 pt-1">
                              <SkeletonLine className="h-4 w-3/5" />
                            </li>
                          )}
                      </ul>
                    </div>
                  ) : loading ? (
                    <div className="pt-1 space-y-1.5">
                      <SkeletonLine className="h-4 w-32" />
                      <SkeletonLine className="h-4 w-2/3" />
                      <SkeletonLine className="h-4 w-1/2" />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {draft.disclaimer ? (
            <p className="text-sm text-[var(--kb-text-muted)] px-1">{draft.disclaimer}</p>
          ) : loading ? (
            <div className="px-1">
              <SkeletonLine className="h-4 w-3/4" />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
