import { AlertTriangle, Bell, Check, Volume2 } from 'lucide-react';
import type { AppNotification, LanguageCode } from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface NotificationsViewProps {
  language: LanguageCode;
  notifications: AppNotification[];
  onAcknowledge: (n: AppNotification) => void;
  onSpeak: (text: string) => void;
}

export function NotificationsView({
  language,
  notifications,
  onAcknowledge,
  onSpeak,
}: NotificationsViewProps) {
  return (
    <div className="space-y-4 text-left">
      <h2 className="text-2xl text-[var(--kb-text)] border-b border-[var(--kb-border)] pb-3">
        {t(language, 'notificationsTitle')}
      </h2>
      {notifications.length === 0 ? (
        <div className="kb-card p-6 text-base text-[var(--kb-text-muted)]">
          {t(language, 'noNotifications')}
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => {
            const slipClass =
              n.type === 'urgent'
                ? 'kb-slip-alert'
                : n.type === 'action'
                  ? 'kb-slip-action'
                  : 'kb-slip-info';
            return (
              <div
                key={n.id}
                className={`${slipClass} p-4 space-y-2.5 ${n.read ? 'opacity-85' : ''}`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {n.type === 'urgent' ? (
                    <AlertTriangle className="w-5 h-5 text-[var(--kb-alert)] shrink-0 mt-0.5" />
                  ) : (
                    <Bell className="w-5 h-5 text-[var(--kb-primary)] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-[var(--kb-text)] leading-snug">{n.title}</h3>
                    <p className="text-sm text-[var(--kb-text-muted)] tabular-nums">
                      {n.type.toUpperCase()} · {n.createdAt.slice(0, 16).replace('T', ' ')}
                    </p>
                  </div>
                </div>
                <p className="text-base text-[var(--kb-text)] leading-relaxed">{n.body}</p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {!n.read ? (
                    <button
                      type="button"
                      onClick={() => onAcknowledge(n)}
                      className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-base font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--kb-primary-hover)] transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      <span>{t(language, 'samajhGaya')}</span>
                    </button>
                  ) : (
                    <span className="text-sm font-semibold text-[var(--kb-ok)] inline-flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>
                        {t(language, 'acknowledgedAt')}{' '}
                        {n.acknowledgedAt ? n.acknowledgedAt.slice(0, 16).replace('T', ' ') : ''}
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onSpeak(n.spokenText || n.body)}
                    className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-surface-alt)] border border-[var(--kb-border)] text-[var(--kb-text)] text-base font-semibold inline-flex items-center gap-1.5 hover:border-[var(--kb-primary)] transition-colors"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>{t(language, 'sunao')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
