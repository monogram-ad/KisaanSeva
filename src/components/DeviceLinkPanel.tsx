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
  isOnline: boolean;
  isDemo?: boolean;
}

function formatLastSeen(iso: string | null): string {
  if (!iso) return 'Never polled yet';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'Unknown';
    return dt.toLocaleString(undefined, {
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

export function DeviceLinkPanel({ isOnline, isDemo }: DeviceLinkPanelProps) {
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
          <h3 className="text-base font-bold text-[var(--kb-text)]">Link device (Avni Device)</h3>
        </div>
        {status?.linked && !isDemo && (
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading || !isOnline}
            className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-text)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      <p className="text-sm text-[var(--kb-text-muted)]">
        Connect one small ESP32 text screen to read short Avni replies, weather warnings, and officer alerts.
        Only a token hash is saved on the server; no API keys or passwords go on the device.
      </p>

      {isDemo ? (
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3.5 text-sm text-[var(--kb-text-muted)]">
          Device linking is paused in Demo Mode so real device tokens are never touched. Exit Demo Mode to link your Avni Device.
        </div>
      ) : !isOnline ? (
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3.5 text-sm text-[var(--kb-text-muted)]">
          Internet connection is needed to link or manage your Avni Device.
        </div>
      ) : (
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3.5 space-y-3">
          {/* Status summary */}
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-xs text-[var(--kb-text-muted)]">Status</p>
              <p className="font-bold text-[var(--kb-text)]">
                {loading && !status ? 'Checking...' : status?.linked ? 'Linked' : 'Not linked'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--kb-text-muted)]">Last seen</p>
              <p className="font-semibold text-[var(--kb-text)] tabular-nums">
                {status?.linked ? formatLastSeen(status.lastSeenAt) : '-'}
              </p>
            </div>
            {status?.linked && status.tokenPrefix && (
              <div className="col-span-2">
                <p className="text-xs text-[var(--kb-text-muted)]">Active token prefix</p>
                <p className="font-mono text-xs text-[var(--kb-text)]">
                  {status.tokenPrefix}... (only hash stored)
                </p>
              </div>
            )}
            {status?.linked && status.lastMessage && (
              <div className="col-span-2 border-t border-[var(--kb-border)] pt-2">
                <p className="text-xs text-[var(--kb-text-muted)]">
                  Last queued message ({status.lastMessage.priority === 'urgent' ? 'Urgent' : status.lastMessage.source})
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
                  Save this token now. It is shown only once and cannot be viewed again.
                </p>
              </div>

              <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2.5 font-mono text-xs text-[var(--kb-text)] break-all select-all">
                {newToken}
              </div>

              <button
                type="button"
                onClick={() => void copyText(newToken, 'token')}
                className="min-h-[48px] w-full px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                {copiedToken ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedToken ? 'Token copied' : 'Copy DEVICE_TOKEN'}</span>
              </button>

              <div className="space-y-1.5 pt-1">
                <p className="text-xs font-semibold text-[var(--kb-text)]">ESP32 config lines</p>
                {appUrlInfo.needsPublish && (
                  <p className="text-xs text-[var(--kb-alert)]">
                    Publish the app first to get your public APP_URL before flashing the ESP32.
                  </p>
                )}
                <pre className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2.5 font-mono text-xs text-[var(--kb-text)] overflow-x-auto whitespace-pre-wrap break-all">
                  {defineSnippet}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyText(defineSnippet, 'defines')}
                  className="min-h-[48px] w-full px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  {copiedDefines ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedDefines ? 'Lines copied' : 'Copy #define lines'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Inline confirmation for destructive token changes */}
          {confirmAction && (
            <div className="bg-[var(--kb-alert-bg)] border border-[var(--kb-alert)] rounded-[6px] p-3 space-y-2">
              <p className="text-sm font-semibold text-[var(--kb-text)]">
                {confirmAction === 'unlink'
                  ? 'Unlink this device? Your screen will stop receiving updates right away.'
                  : 'Regenerate token? The old token on your ESP32 will stop working right away.'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void (confirmAction === 'unlink' ? handleUnlink() : handleRegenerate())
                  }
                  disabled={busyAction !== null}
                  className="min-h-[48px] px-3 rounded-[6px] bg-[var(--kb-alert)] text-white text-sm font-bold disabled:opacity-60"
                >
                  {confirmAction === 'unlink' ? 'Yes, unlink' : 'Yes, regenerate'}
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
              <span>{busyAction === 'link' ? 'Linking...' : 'Link device'}</span>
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
                <span>{busyAction === 'test' ? 'Sending...' : 'Send test message'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('regenerate')}
                  disabled={busyAction !== null}
                  className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Regenerate token</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('unlink')}
                  disabled={busyAction !== null}
                  className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-alert)] bg-[var(--kb-alert-bg)] text-[var(--kb-alert)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <Unlink className="w-4 h-4" />
                  <span>Unlink</span>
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
