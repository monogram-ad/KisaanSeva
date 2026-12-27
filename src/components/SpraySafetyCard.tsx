import { CloudRain, Wind, ShieldAlert, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';
import { evaluateSpraySafety } from '../shared/spraySafety.ts';
import type { LanguageCode, WeatherSnapshot } from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface SpraySafetyCardProps {
  language?: LanguageCode;
  weatherSnapshot: WeatherSnapshot | null;
  loading?: boolean;
  onRefreshWeather?: () => void;
  title?: string;
}

export function SpraySafetyCard({
  language = 'en',
  weatherSnapshot,
  loading = false,
  onRefreshWeather,
  title,
}: SpraySafetyCardProps) {
  const check = evaluateSpraySafety(weatherSnapshot);

  const displayTitle = title || t(language, 'sprayCheckTitle');
  const displayHeadline =
    check.status === 'do_not_spray'
      ? t(language, 'sprayWaitTitle')
      : check.status === 'ok_window'
        ? t(language, 'spraySafeTitle')
        : t(language, 'sprayCautionTitle');

  const today = weatherSnapshot?.daily?.[0];
  const rainDisplay =
    weatherSnapshot && today
      ? `${t(language, 'sprayRainLabel')}: ${Math.round(Number(today.rainProb || 0))}% (${Number(today.rainMm || 0).toFixed(1)} mm)`
      : t(language, 'sprayNoWeather');
  const windDisplay =
    weatherSnapshot && weatherSnapshot.current
      ? `${t(language, 'sprayWindLabel')}: ${Math.round(Number(weatherSnapshot.current.windKmh || 0))} km/h`
      : t(language, 'sprayNoWeather');

  const gearList = [
    t(language, 'sprayGearMask'),
    t(language, 'sprayGearGloves'),
    t(language, 'sprayGearFull'),
    t(language, 'sprayGearBoots'),
  ];

  const slipClass =
    check.status === 'do_not_spray'
      ? 'kb-slip-alert'
      : check.status === 'ok_window'
        ? 'kb-slip-info bg-[var(--kb-ok-bg)]'
        : 'kb-slip-action';

  const Icon =
    check.status === 'do_not_spray'
      ? ShieldAlert
      : check.status === 'ok_window'
        ? ShieldCheck
        : AlertTriangle;

  const accentText =
    check.status === 'do_not_spray'
      ? 'text-[var(--kb-alert)]'
      : check.status === 'ok_window'
        ? 'text-[var(--kb-ok)]'
        : 'text-[var(--kb-text)]';

  return (
    <div className={`${slipClass} p-4 space-y-3 text-start`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kb-text-muted)]">
            {displayTitle}
            {check.locationLabel ? ` · ${check.locationLabel}` : ''}
          </p>
          <h4 className={`text-base sm:text-lg font-bold flex items-center gap-2 mt-0.5 ${accentText}`}>
            <Icon className="w-5 h-5 shrink-0" />
            <span>{displayHeadline}</span>
          </h4>
        </div>
        {onRefreshWeather && (
          <button
            type="button"
            disabled={loading}
            onClick={onRefreshWeather}
            className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{t(language, 'sprayRefreshBtn')}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
        <div className="bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded-[6px] p-2.5 flex items-center gap-2">
          <CloudRain className="w-4 h-4 text-[var(--kb-primary)] shrink-0" />
          <span className="font-semibold text-[var(--kb-text)] tabular-nums">{rainDisplay}</span>
        </div>
        <div className="bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded-[6px] p-2.5 flex items-center gap-2">
          <Wind className="w-4 h-4 text-[var(--kb-primary)] shrink-0" />
          <span className="font-semibold text-[var(--kb-text)] tabular-nums">{windDisplay}</span>
        </div>
      </div>

      <div className="pt-2 border-t border-[var(--kb-border)] space-y-1.5">
        <p className="text-sm font-bold text-[var(--kb-text)]">
          {t(language, 'sprayGearTitle')}
        </p>
        <ul className="list-disc ps-5 text-sm text-[var(--kb-text)] space-y-1">
          {gearList.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
