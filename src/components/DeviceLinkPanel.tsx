import { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  Link2,
  Unlink,
  RefreshCw,
  Send,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { aiFetch } from '../lib/authFetch.ts';
import type { LanguageCode } from '../shared/types.ts';
import { t } from '../i18n/translations.ts';

interface DeviceLastMessage {
  id: number;
  text: string;
  priority: 'urgent' | 'normal';
  source: string;
  createdAt: string;
}

interface DeviceStatusView {
  linked: boolean;
  linkedAt: string | null;
  lastSeenAt: string | null;
  tokenPrefix: string | null;
  messageCount: number;
  lastMessage: DeviceLastMessage | null;
}

interface DeviceLinkPanelProps {
  language?: LanguageCode;
  isOnline: boolean;
  isDemo?: boolean;
}

function formatLastSeen(iso: string | null, language: LanguageCode): string {
  if (!iso) return t(language, 'deviceNeverPolled');
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '—';
    return dt.toLocaleString(language === 'en' ? undefined : `${language}-IN`, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

function getEsp32AppUrl(): { value: string; needsPublish: boolean } {
  if (typeof window === 'undefined') {
    return { value: '<PUBLISH_FIRST_TO_GET_PUBLIC_URL>', needsPublish: true };
  }
  const origin = window.location.origin;
  const isDevOrLocal =
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    origin.includes('ais-dev-') ||
    origin.includes('ais-pre-');
  if (isDevOrLocal) {
    return { value: '<PUBLISH_FIRST_TO_GET_PUBLIC_URL>', needsPublish: true };
  }
  return { value: origin, needsPublish: false };
}

export function DeviceLinkPanel({ language = 'en', isOnline, isDemo }: DeviceLinkPanelProps) {
  const [status, setStatus] = useState<DeviceStatusView | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<'link' | 'regenerate' | 'unlink' | 'test' | null>(null);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedDefines, setCopiedDefines] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'regenerate' | 'unlink' | null>(null);

  const loadStatus = useCallback(async () => {
    if (isDemo || !isOnline) return;
    setLoading(true);
    try {
      const resp = await aiFetch('/api/device/status', { method: 'GET' });
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: 'Could not load device status.' });
        return;
      }
      const data = (await resp.json()) as { status: DeviceStatusView };
      setStatus(data.status);
    } catch {
      setFeedback({ kind: 'err', text: 'Could not reach server for device status.' });
    } finally {
      setLoading(false);
    }
  }, [isDemo, isOnline]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleLink = async () => {
    setBusyAction('link');
    setFeedback(null);
    setConfirmAction(null);
    try {
      const resp = await aiFetch('/api/device/link', { method: 'POST' });
      const data = (await resp.json()) as { deviceToken?: string; status?: DeviceStatusView; error?: string };
      if (!resp.ok || !data.deviceToken || !data.status) {
        setFeedback({ kind: 'err', text: data.error || 'Could not link device.' });
        return;
      }
      setStatus(data.status);
      setNewToken(data.deviceToken);
      setFeedback({
        kind: 'ok',
        text: 'Device linked. Copy the token below now — only its hash is stored on the server.',
      });
    } catch {
      setFeedback({ kind: 'err', text: 'Network error while linking device.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerate = async () => {
    setBusyAction('regenerate');
    setFeedback(null);
    setConfirmAction(null);
    try {
      const resp = await aiFetch('/api/device/regenerate', { method: 'POST' });
      const data = (await resp.json()) as { deviceToken?: string; status?: DeviceStatusView; error?: string };
      if (!resp.ok || !data.deviceToken || !data.status) {
        setFeedback({ kind: 'err', text: data.error || 'Could not regenerate token.' });
        return;
      }
      setStatus(data.status);
      setNewToken(data.deviceToken);
      setFeedback({
        kind: 'ok',
        text: 'New token created. The old token stopped working right away.',
      });
    } catch {
      setFeedback({ kind: 'err', text: 'Network error while regenerating token.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnlink = async () => {
    setBusyAction('unlink');
    setFeedback(null);
    setConfirmAction(null);
    try {
      const resp = await aiFetch('/api/device/unlink', { method: 'POST' });
      const data = (await resp.json()) as { status?: DeviceStatusView; error?: string };
      if (!resp.ok || !data.status) {
        setFeedback({ kind: 'err', text: data.error || 'Could not unlink device.' });
        return;
      }
      setStatus(data.status);
      setNewToken(null);
      setFeedback({ kind: 'ok', text: 'Device unlinked and token revoked.' });
    } catch {
      setFeedback({ kind: 'err', text: 'Network error while unlinking device.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendTest = async () => {
    setBusyAction('test');
    setFeedback(null);
    try {
      const resp = await aiFetch('/api/device/test', { method: 'POST' });
      const data = (await resp.json()) as { status?: DeviceStatusView; error?: string };
      if (!resp.ok) {
        setFeedback({ kind: 'err', text: data.error || 'Could not send test message.' });
        return;
      }
      if (data.status) setStatus(data.status);
      setFeedback({
        kind: 'ok',
        text: 'Test message queued for your Avni Device. It will appear on the next poll.',
      });
    } catch {
      setFeedback({ kind: 'err', text: 'Network error while sending test message.' });
    } finally {
      setBusyAction(null);
    }
  };

  const copyText = async (value: string, which: 'token' | 'defines') => {
    try {
      await navigator.clipboard.writeText(value);
      if (which === 'token') {
        setCopiedToken(true);
        setTimeout(() => setCopiedToken(false), 2000);
      } else {
        setCopiedDefines(true);
        setTimeout(() => setCopiedDefines(false), 2000);
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Copy failed. Please select and copy manually.' });
    }
  };

  const appUrlInfo = getEsp32AppUrl();
  const defineSnippet = newToken
    ? `#define APP_URL "${appUrlInfo.value}"\n#define DEVICE_TOKEN "${newToken}"`
    : '';

  return (
    <div className="space-y-3 border-t border-[var(--kb-border)] pt-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-5 h-5 text-[var(--kb-primary)] shrink-0" />
          <h3 className="text-base font-bold text-[var(--kb-text)]">{t(language, 'deviceLinkTitle')}</h3>
        </div>
        {status?.linked && !isDemo && (
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading || !isOnline}
            className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-text)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{t(language, 'refreshBtn')}</span>
          </button>
        )}
      </div>

      <p className="text-sm text-[var(--kb-text-muted)]">
        {t(language, 'deviceLinkDesc')}
      </p>

      {isDemo ? (
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3.5 text-sm text-[var(--kb-text-muted)]">
          {t(language, 'deviceDemoPaused')}
        </div>
      ) : !isOnline ? (
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3.5 text-sm text-[var(--kb-text-muted)]">
          {t(language, 'deviceOffline')}
        </div>
      ) : (
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3.5 space-y-3">
          {/* Status summary */}
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-xs text-[var(--kb-text-muted)]">{t(language, 'deviceStatus')}</p>
              <p className="font-bold text-[var(--kb-text)]">
                {loading && !status
                  ? t(language, 'deviceChecking')
                  : status?.linked
                    ? t(language, 'deviceLinked')
                    : t(language, 'deviceNotLinked')}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--kb-text-muted)]">{t(language, 'deviceLastSeen')}</p>
              <p className="font-semibold text-[var(--kb-text)] tabular-nums">
                {status?.linked ? formatLastSeen(status.lastSeenAt, language) : '-'}
              </p>
            </div>
            {status?.linked && status.tokenPrefix && (
              <div className="col-span-2">
                <p className="text-xs text-[var(--kb-text-muted)]">{t(language, 'devicePrefixLabel')}</p>
                <p className="font-mono text-xs text-[var(--kb-text)]" dir="ltr">
                  {status.tokenPrefix}...
                </p>
              </div>
            )}
            {status?.linked && status.lastMessage && (
              <div className="col-span-2 border-t border-[var(--kb-border)] pt-2">
                <p className="text-xs text-[var(--kb-text-muted)]">
                  {t(language, 'deviceLastMsgLabel')} ({status.lastMessage.source})
                </p>
                <p className="font-mono text-xs text-[var(--kb-text)] break-words mt-0.5">
                  {status.lastMessage.text}
                </p>
              </div>
            )}
          </div>

          {/* One-time token reveal after Link or Regenerate */}
          {newToken && (
            <div className="bg-[var(--kb-surface)] border border-[var(--kb-accent)] border-l-4 rounded-[6px] p-3 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--kb-accent)] shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-[var(--kb-text)]">
                  {t(language, 'deviceOnceWarning')}
                </p>
              </div>

              <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2.5 font-mono text-xs text-[var(--kb-text)] break-all select-all" dir="ltr">
                {newToken}
              </div>

              <button
                type="button"
                onClick={() => void copyText(newToken, 'token')}
                className="min-h-[48px] w-full px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                {copiedToken ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedToken ? t(language, 'deviceCopied') : t(language, 'deviceCopyToken')}</span>
              </button>

              <div className="space-y-1.5 pt-1">
                <pre className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2.5 font-mono text-xs text-[var(--kb-text)] overflow-x-auto whitespace-pre-wrap break-all" dir="ltr">
                  {defineSnippet}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyText(defineSnippet, 'defines')}
                  className="min-h-[48px] w-full px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  {copiedDefines ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedDefines ? t(language, 'deviceCopied') : t(language, 'deviceCopyDefines')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Inline confirmation for destructive token changes */}
          {confirmAction && (
            <div className="bg-[var(--kb-alert-bg)] border border-[var(--kb-alert)] rounded-[6px] p-3 space-y-2">
              <p className="text-sm font-semibold text-[var(--kb-text)]">
                {confirmAction === 'unlink'
                  ? t(language, 'deviceConfirmUnlink')
                  : t(language, 'deviceConfirmRegen')}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-sm font-semibold"
                >
                  {t(language, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void (confirmAction === 'unlink' ? handleUnlink() : handleRegenerate())
                  }
                  disabled={busyAction !== null}
                  className="min-h-[48px] px-3 rounded-[6px] bg-[var(--kb-alert)] text-white text-sm font-bold disabled:opacity-60"
                >
                  {confirmAction === 'unlink' ? t(language, 'deviceYesUnlink') : t(language, 'deviceYesRegen')}
                </button>
              </div>
            </div>
          )}

          {/* Action buttons */}
          {!status?.linked ? (
            <button
              type="button"
              onClick={() => void handleLink()}
              disabled={busyAction !== null || loading}
              className="w-full min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-base font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Link2 className="w-4 h-4" />
              <span>{t(language, 'deviceLinkBtn')}</span>
            </button>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleSendTest()}
                disabled={busyAction !== null}
                className="w-full min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-base font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{t(language, 'deviceSendTest')}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('regenerate')}
                  disabled={busyAction !== null}
                  className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{t(language, 'deviceRegenerate')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('unlink')}
                  disabled={busyAction !== null}
                  className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-alert)] bg-[var(--kb-alert-bg)] text-[var(--kb-alert)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <Unlink className="w-4 h-4" />
                  <span>{t(language, 'deviceUnlink')}</span>
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <p
              className={`text-sm font-semibold ${
                feedback.kind === 'err' ? 'text-[var(--kb-alert)]' : 'text-[var(--kb-primary)]'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
