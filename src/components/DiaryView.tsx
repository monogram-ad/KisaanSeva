import { useEffect, useState } from 'react';
import { Volume2, Search, Loader2, WifiOff } from 'lucide-react';
import type {
  AvatarState,
  DiaryEntry,
  FarmerProfile,
  LanguageCode,
  SafetyEvaluation,
} from '../shared/types.ts';
import { t } from '../i18n/translations.ts';
import { aiFetch } from '../lib/authFetch.ts';

interface DiaryViewProps {
  profile: FarmerProfile;
  language: LanguageCode;
  entries: DiaryEntry[];
  isOnline: boolean;
  onAvatarState: (state: AvatarState) => void;
  onSpeak: (text: string) => void;
  onSafetyEvent: (safety: SafetyEvaluation) => void;
  guidedSearch?: { nonce: number; query?: string; crop?: string; season?: string; type?: string } | null;
  guidedFill?: { nonce: number; field: string; value: string } | null;
  guidedSubmitNonce?: number;
}

export function DiaryView({
  profile,
  language,
  entries,
  isOnline,
  onAvatarState,
  onSpeak,
  onSafetyEvent,
  guidedSearch = null,
  guidedFill = null,
  guidedSubmitNonce = 0,
}: DiaryViewProps) {
  const [cropFilter, setCropFilter] = useState('all');
  const [seasonFilter, setSeasonFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [refDates, setRefDates] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!guidedSearch) return;
    if (guidedSearch.crop) setCropFilter(guidedSearch.crop);
    if (guidedSearch.season) setSeasonFilter(guidedSearch.season);
    if (guidedSearch.type) setTypeFilter(guidedSearch.type);
    if (guidedSearch.query) setQuestion(guidedSearch.query);
  }, [guidedSearch]);

  useEffect(() => {
    if (!guidedFill) return;
    if (guidedFill.field === 'question') setQuestion(guidedFill.value);
    else if (guidedFill.field === 'crop') setCropFilter(guidedFill.value);
    else if (guidedFill.field === 'season') setSeasonFilter(guidedFill.value);
    else if (guidedFill.field === 'type') setTypeFilter(guidedFill.value);
  }, [guidedFill]);

  useEffect(() => {
    if (guidedSubmitNonce > 0 && question.trim() && !asking) {
      handleAskDiary();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedSubmitNonce]);

  const crops = Array.from(new Set(entries.map((e) => e.crop).filter(Boolean)));
  const seasons = Array.from(new Set(entries.map((e) => e.season).filter(Boolean)));

  const filtered = entries.filter((e) => {
    if (cropFilter !== 'all' && e.crop !== cropFilter) return false;
    if (seasonFilter !== 'all' && e.season !== seasonFilter) return false;
    if (typeFilter !== 'all' && e.type !== typeFilter) return false;
    return true;
  });

  const handleAskDiary = async () => {
    if (!question.trim()) return;
    setErrorMsg('');
    if (profile.isDemo) {
      setErrorMsg('DEMO MODE: All sample diary rows are shown below. AI Diary Q&A requires a real signed-in account.');
      return;
    }
    if (!isOnline) {
      setErrorMsg('You are offline — your timeline below is still readable offline, and diary Q&A will work once connected.');
      return;
    }

    setAsking(true);
    onAvatarState('think');
    try {
      const resp = await aiFetch('/api/ai/diary-qa', {
        method: 'POST',
        body: JSON.stringify({
          question: question.trim(),
          entries: entries.slice(0, 60).map((e) => ({
            dateISO: e.dateISO,
            type: e.type,
            crop: e.crop,
            title: e.title,
            summary: e.summary.slice(0, 580),
          })),
          language,
          addressTerm: profile.addressTerm,
          replyCount: profile.replyCount,
        }),
      });
      const data = (await resp.json()) as {
        safety?: SafetyEvaluation;
        answer?: string;
        referencedDates?: string[];
        error?: string;
      };
      if (data.safety && !data.safety.allowed) {
        onSafetyEvent(data.safety);
        return;
      }
      if (!resp.ok || !data.answer) {
        setErrorMsg(data.error || 'Could not answer from diary right now.');
        return;
      }
      setAnswer(data.answer);
      setRefDates(data.referencedDates || []);
      onAvatarState('happy');
      onSpeak(data.answer);
    } catch {
      setErrorMsg('Network error while checking diary.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-4 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <h2 className="text-2xl text-[var(--kb-text)]">{t(language, 'diaryTitle')}</h2>
        {!isOnline && (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--kb-text)] bg-[var(--kb-warn-bg)] border border-[var(--kb-border)] rounded-[6px] px-3 py-1.5">
            <WifiOff className="w-4 h-4 text-[var(--kb-accent)]" />
            <span>Offline copy</span>
          </span>
        )}
      </div>

      {/* History-only Q&A bar */}
      <div className="kb-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAskDiary()}
            placeholder={t(language, 'diaryAskPlaceholder')}
            className="flex-1 min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base"
          />
          <button
            type="button"
            disabled={asking}
            onClick={handleAskDiary}
            className="min-h-[48px] px-5 rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{t(language, 'diaryAskBtn')}</span>
          </button>
        </div>

        {answer && (
          <div className="kb-slip-info p-3.5 space-y-2">
            <p className="text-base text-[var(--kb-text)] leading-relaxed">{answer}</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {refDates.length > 0 && (
                <span className="text-sm font-semibold text-[var(--kb-text-muted)] tabular-nums">
                  Dates: {refDates.join(', ')}
                </span>
              )}
              <button
                type="button"
                onClick={() => onSpeak(answer)}
                className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4" />
                <span>{t(language, 'sunao')}</span>
              </button>
            </div>
          </div>
        )}
        {errorMsg && <p className="text-base font-medium text-[var(--kb-alert)]">{errorMsg}</p>}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select
          value={cropFilter}
          onChange={(e) => setCropFilter(e.target.value)}
          className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-base font-medium"
        >
          <option value="all">{t(language, 'allCrops')}</option>
          {crops.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={seasonFilter}
          onChange={(e) => setSeasonFilter(e.target.value)}
          className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-base font-medium"
        >
          <option value="all">{t(language, 'allSeasons')}</option>
          {seasons.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-base font-medium"
        >
          <option value="all">{t(language, 'allTypes')}</option>
          <option value="crop_check">Crop checks</option>
          <option value="remedy">Remedies</option>
          <option value="crop_advice">Crop advice</option>
          <option value="loss_report">Loss reports</option>
          <option value="weather_warning">Weather</option>
          <option value="conversation">Conversations</option>
        </select>
      </div>

      {/* Dated Ledger Rows */}
      <div className="kb-card overflow-hidden">
        <div className="hidden sm:grid sm:grid-cols-[120px_1fr_auto] gap-4 px-4 py-2.5 bg-[var(--kb-surface-alt)] border-b border-[var(--kb-border)] text-sm font-bold text-[var(--kb-text-muted)]">
          <div>Date</div>
          <div>Entry & notes</div>
          <div>Audio</div>
        </div>
        {filtered.length === 0 ? (
          <div className="p-6 text-base text-[var(--kb-text-muted)]">
            No diary records yet for this filter. Crop checks, advice, weather alerts, conversations, and loss reports appear here automatically.
          </div>
        ) : (
          <div className="divide-y divide-[var(--kb-border)]">
            {filtered.map((entry) => (
              <article
                key={entry.id}
                className="p-4 grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] gap-3 sm:gap-4 items-start hover:bg-[var(--kb-surface-alt)]/40 transition-colors"
              >
                <div className="text-sm tabular-nums text-[var(--kb-text-muted)] sm:border-r sm:border-[var(--kb-border)] sm:pr-3">
                  <div className="font-bold text-[var(--kb-text)]">{entry.dateISO.slice(0, 10)}</div>
                  <div>{entry.season}</div>
                  <div className="capitalize">{entry.crop}</div>
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--kb-primary)] capitalize">
                    {entry.type.replace('_', ' ')}
                  </div>
                  <h3 className="text-lg font-bold text-[var(--kb-text)] leading-snug">{entry.title}</h3>
                  <p className="text-base text-[var(--kb-text-muted)] leading-relaxed whitespace-pre-line">
                    {entry.summary}
                  </p>
                  {entry.photoDataUrl && entry.previousPhotoDataUrl ? (
                    <div className="grid grid-cols-2 gap-2 pt-2 max-w-md">
                      <img src={entry.previousPhotoDataUrl} alt="Previous crop photo" className="w-full h-28 object-cover rounded-[6px] border border-[var(--kb-border)]" />
                      <img src={entry.photoDataUrl} alt="Latest crop photo" className="w-full h-28 object-cover rounded-[6px] border-2 border-[var(--kb-primary)]" />
                    </div>
                  ) : entry.photoDataUrl ? (
                    <img src={entry.photoDataUrl} alt={entry.title} className="mt-2 max-w-sm w-full max-h-48 object-cover rounded-[6px] border border-[var(--kb-border)]" />
                  ) : null}
                </div>
                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onSpeak(entry.spokenText || entry.summary)}
                    className="min-h-[48px] px-3.5 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] hover:border-[var(--kb-primary)] text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>{t(language, 'sunao')}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
