import { useEffect } from 'react';
import { AlertTriangle, Bell, Check, Volume2 } from 'lucide-react';
import type { AppNotification, LanguageCode } from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface NotificationPopupProps {
  notification: AppNotification | null;
  language: LanguageCode;
  onAcknowledge: (notif: AppNotification) => void;
  onSpeak: (text: string) => void;
  onDismissNonUrgent: () => void;
}

export function NotificationPopup({
  notification,
  language,
  onAcknowledge,
  onSpeak,
  onDismissNonUrgent,
}: NotificationPopupProps) {
  useEffect(() => {
    if (!notification) return;
    if (notification.type === 'urgent') return;
    const timer = window.setTimeout(() => {
      onDismissNonUrgent();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [notification, onDismissNonUrgent]);

  if (!notification) return null;

  const isUrgent = notification.type === 'urgent';
  const isAction = notification.type === 'action';
  const slipClass = isUrgent ? 'kb-slip-alert' : isAction ? 'kb-slip-action' : 'kb-slip-info';

  return (
    <div
      role="alertdialog"
      aria-live={isUrgent ? 'assertive' : 'polite'}
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-lg"
      style={{ animation: 'km-popup-in 180ms ease-out' }}
    >
      <div className={`${slipClass} p-4 text-left`}>
        <div className="flex items-start gap-3">
          {isUrgent ? (
            <AlertTriangle className="w-5 h-5 text-[var(--kb-alert)] shrink-0 mt-0.5" />
          ) : (
            <Bell className="w-5 h-5 text-[var(--kb-primary)] shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-base font-bold text-[var(--kb-text)] leading-snug">{notification.title}</p>
            <p className="text-base text-[var(--kb-text-muted)] mt-1 leading-relaxed">
              {notification.body}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onAcknowledge(notification)}
                className="inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-[6px] text-base font-semibold bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] hover:bg-[var(--kb-primary-hover)] transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>{t(language, 'samajhGaya')}</span>
              </button>
              <button
                type="button"
                onClick={() => onSpeak(notification.spokenText || notification.body)}
                className="inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-[6px] text-base font-semibold border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] hover:border-[var(--kb-primary)] transition-colors"
              >
                <Volume2 className="w-4 h-4" />
                <span>{t(language, 'sunao')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
