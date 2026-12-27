import { X, LogOut, Volume2, VolumeX, Download, RefreshCw, Star, Palette } from 'lucide-react';
import { LANGUAGE_OPTIONS, t } from '../i18n/translations.ts';
import type { AddressTerm, FarmerProfile, LanguageCode } from '../shared/types.ts';
import type { SpeechSpeed } from '../shared/appActions.ts';
import {
  ENHANCED_THEME_UNLOCK_STREAK,
  getEarnedStars,
  normalizeStreakInterval,
  STREAK_STAR_MILESTONES,
  type StreakIntervalDays,
} from '../shared/snapAndStreak.ts';
import { DeviceLinkPanel } from './DeviceLinkPanel.tsx';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  profile: FarmerProfile;
  language: LanguageCode;
  muted: boolean;
  speechSpeed: SpeechSpeed;
  isOnline: boolean;
  pendingSyncCount: number;
  enhancedThemeUnlocked: boolean;
  enhancedThemeEnabled: boolean;
  onToggleEnhancedTheme: (enabled: boolean) => void;
  onChangeStreakInterval: (days: StreakIntervalDays) => void;
  onSyncNow: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onChangeAddressTerm: (term: AddressTerm) => void;
  onChangeConsent: (consent: boolean) => void;
  onChangeSpeechSpeed: (speed: SpeechSpeed) => void;
  onToggleMute: () => void;
  onSignOut: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
}

export function SettingsDrawer({
  open,
  onClose,
  profile,
  language,
  muted,
  speechSpeed,
  isOnline,
  pendingSyncCount,
  enhancedThemeUnlocked,
  enhancedThemeEnabled,
  onToggleEnhancedTheme,
  onChangeStreakInterval,
  onSyncNow,
  onChangeLanguage,
  onChangeAddressTerm,
  onChangeConsent,
  onChangeSpeechSpeed,
  onToggleMute,
  onSignOut,
  canInstallPwa,
  onInstallPwa,
}: SettingsDrawerProps) {
  if (!open) return null;

  const intervalDays = normalizeStreakInterval(profile.streakIntervalDays ?? 1);
  const streakCount = profile.streakCount ?? 0;
  const longestStreak = profile.longestStreak ?? streakCount;
  const earnedStars = getEarnedStars(Math.max(streakCount, longestStreak));

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="kb-card w-full sm:max-w-lg rounded-b-none sm:rounded-[6px] p-5 space-y-5 max-h-[90vh] overflow-y-auto text-left">
        <div className="flex items-center justify-between border-b border-[var(--kb-border)] pb-3">
          <h2 className="text-2xl text-[var(--kb-text)]">{t(language, 'settingsTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            <span>{t(language, 'close')}</span>
          </button>
        </div>

        {/* Profile ledger summary */}
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-4 text-base">
          <p className="font-bold text-[var(--kb-text)]">{profile.name}</p>
          <p className="text-[var(--kb-text-muted)]">
            {profile.village}, {profile.district}, {profile.state} ({profile.pincode})
          </p>
          <p className="text-[var(--kb-text-muted)] tabular-nums">
            {profile.phone} · {profile.landArea} {profile.landUnit}
          </p>
        </div>

        {/* Daily Snap Streak Interval & Stars */}
        <div className="space-y-2.5 border-t border-[var(--kb-border)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-base font-bold text-[var(--kb-text)]">
              {t(language, 'streakIntervalTitle')}
            </label>
            <span className="text-sm font-semibold text-[var(--kb-text-muted)] tabular-nums">
              {t(language, 'streakCurrent')
                .replace('{count}', String(streakCount))
                .replace('{best}', String(longestStreak))}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([1, 2, 3] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => onChangeStreakInterval(days)}
                className={`min-h-[48px] px-2 rounded-[6px] text-base font-semibold border transition-colors ${
                  intervalDays === days
                    ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                    : 'bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)]'
                }`}
              >
                {t(language, 'streakEveryDays')
                  .replace('{days}', String(days))
                  .replace('{unit}', days === 1 ? t(language, 'dayOne') : t(language, 'dayMany'))}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {STREAK_STAR_MILESTONES.map((m) => {
              const hasStar = earnedStars.includes(m);
              return (
                <span
                  key={m}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border text-xs font-bold tabular-nums ${
                    hasStar
                      ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] border-[var(--kb-accent)]'
                      : 'bg-[var(--kb-bg)] text-[var(--kb-text-muted)] border-[var(--kb-border)]'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>{t(language, 'streakCheckIns').replace('{n}', String(m))}</span>
                </span>
              );
            })}
          </div>
          <p className="text-xs text-[var(--kb-text-muted)]">
            {t(language, 'streakNote')}
          </p>
        </div>

        {/* Enhanced Theme (permanently unlocked at 15 check-ins, Light & Dark versions) */}
        <div className="bg-[var(--kb-surface-alt)] border border-[var(--kb-border)] rounded-[6px] p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold text-[var(--kb-text)] flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-[var(--kb-primary)] shrink-0" />
              <span>{t(language, 'enhancedThemeTitle')}</span>
            </p>
            <p className="text-xs text-[var(--kb-text-muted)]">
              {enhancedThemeUnlocked
                ? t(language, 'enhancedThemeUnlocked')
                : t(language, 'enhancedThemeLocked')
                    .replace('{n}', String(ENHANCED_THEME_UNLOCK_STREAK))
                    .replace('{left}', String(Math.max(0, ENHANCED_THEME_UNLOCK_STREAK - Math.max(streakCount, longestStreak))))}
            </p>
          </div>
          <button
            type="button"
            disabled={!enhancedThemeUnlocked}
            onClick={() => onToggleEnhancedTheme(!enhancedThemeEnabled)}
            className={`min-h-[48px] px-3.5 rounded-[6px] border text-sm font-bold shrink-0 disabled:opacity-50 ${
              enhancedThemeUnlocked && enhancedThemeEnabled
                ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] border-[var(--kb-accent)]'
                : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
            }`}
          >
            {enhancedThemeUnlocked
              ? enhancedThemeEnabled
                ? t(language, 'themeOn')
                : t(language, 'themeOff')
              : t(language, 'themeLocked')}
          </button>
        </div>

        {/* Preferred address term (ONLY among the 3 locked options) */}
        <div className="space-y-2">
          <label className="block text-base font-bold text-[var(--kb-text)]">
            {t(language, 'changeAddressTerm')}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'bhai', label: t(language, 'addressBhai') },
                { id: 'behen', label: t(language, 'addressBehen') },
                { id: 'kisan_ji', label: t(language, 'addressKisanJi') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeAddressTerm(opt.id)}
                className={`min-h-[48px] px-2 rounded-[6px] text-base font-semibold border transition-colors ${
                  profile.addressTerm === opt.id
                    ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                    : 'bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Speech speed */}
        <div className="space-y-2">
          <label className="block text-base font-bold text-[var(--kb-text)]">
            {t(language, 'speechSpeedTitle')}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'slow', label: t(language, 'speedSlow') },
                { id: 'normal', label: t(language, 'speedNormal') },
                { id: 'fast', label: t(language, 'speedFast') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeSpeechSpeed(opt.id)}
                className={`min-h-[48px] px-2 rounded-[6px] text-base font-semibold border transition-colors ${
                  speechSpeed === opt.id
                    ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                    : 'bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Language */}
        <div className="space-y-2">
          <label className="block text-base font-bold text-[var(--kb-text)]">
            {t(language, 'changeLanguage')}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                dir={opt.dir}
                onClick={() => onChangeLanguage(opt.code)}
                className={`min-h-[48px] px-3 rounded-[6px] text-base font-semibold border text-start transition-colors ${
                  language === opt.code
                    ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                    : 'bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)]'
                }`}
              >
                {opt.nativeName}
                {opt.beta ? ` (${t(language, 'beta')})` : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Officer sharing consent toggle */}
        <label className="kb-slip-action flex items-start gap-3 p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={profile.officerConsent}
            onChange={(e) => onChangeConsent(e.target.checked)}
            className="w-6 h-6 accent-[var(--kb-primary)] mt-0.5 shrink-0"
          />
          <div>
            <p className="text-base font-bold text-[var(--kb-text)]">{t(language, 'consentToggleLabel')}</p>
            <p className="text-sm text-[var(--kb-text-muted)] mt-0.5">
              {t(language, 'consentDesc')}
            </p>
          </div>
        </label>

        {/* Avni Device (ESP32 small text screen) */}
        <DeviceLinkPanel language={language} isOnline={isOnline} isDemo={profile.isDemo} />

        {/* Sound & Sync */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-text)] text-base font-semibold inline-flex items-center gap-2"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? t(language, 'unmute') : t(language, 'mute')}</span>
          </button>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={!isOnline}
            className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-info-bg)] text-[var(--kb-primary)] text-base font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{pendingSyncCount > 0 ? `${pendingSyncCount} ${t(language, 'syncPending')}` : t(language, 'synced')}</span>
          </button>
          {canInstallPwa && onInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] text-base font-bold inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>{t(language, 'installApp')}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[48px] rounded-[6px] border border-[var(--kb-alert)] text-[var(--kb-alert)] bg-[var(--kb-alert-bg)] font-bold text-base flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>{t(language, 'signOut')}</span>
        </button>
      </div>
    </div>
  );
}
