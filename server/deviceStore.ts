import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type DeviceMessageSource =
  | 'chat'
  | 'crop_check'
  | 'daily_snap'
  | 'crop_advice'
  | 'diary_qa'
  | 'alert'
  | 'weather'
  | 'officer'
  | 'test';

export type DeviceMessagePriority = 'urgent' | 'normal';

export interface DeviceMessage {
  id: number;
  text: string;
  priority: DeviceMessagePriority;
  source: DeviceMessageSource;
  createdAt: string;
}

export interface DeviceRecord {
  farmerUid: string;
  tokenHash: string;
  tokenPrefix: string;
  linkedAt: string;
  lastSeenAt: string | null;
  lastPollAtMs: number;
  burstCredits: number;
  messages: DeviceMessage[];
  lastMessageId: number;
}

interface PersistedDeviceFile {
  version: 1;
  devices: Record<string, DeviceRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'avni_devices.json');
const MAX_MESSAGES_PER_DEVICE = 30;
// Allow 1 poll every 3 seconds with tolerance (2.2s minimum spacing + 1 burst credit for jitter)
export const DEVICE_POLL_MIN_INTERVAL_MS = Number(process.env.DEVICE_POLL_MIN_MS || 2200);
const DEVICE_POLL_REFILL_MS = 3000;
const DEVICE_MAX_BURST = 2;

let loaded = false;
let devicesByUid = new Map<string, DeviceRecord>();
let lastDiskFlushMs = 0;

function ensureLoaded(): void {
  if (loaded) return;
  loaded = true;
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedDeviceFile>;
    if (parsed && parsed.devices && typeof parsed.devices === 'object') {
      for (const [uid, rec] of Object.entries(parsed.devices)) {
        if (rec && typeof rec.tokenHash === 'string' && rec.farmerUid === uid) {
          devicesByUid.set(uid, {
            ...rec,
            burstCredits: typeof rec.burstCredits === 'number' ? rec.burstCredits : DEVICE_MAX_BURST,
            lastPollAtMs: typeof rec.lastPollAtMs === 'number' ? rec.lastPollAtMs : 0,
            messages: Array.isArray(rec.messages) ? rec.messages.slice(-MAX_MESSAGES_PER_DEVICE) : [],
            lastMessageId: typeof rec.lastMessageId === 'number' ? rec.lastMessageId : 0,
          });
        }
      }
    }
  } catch {
    devicesByUid = new Map();
  }
}

function persistToDisk(force = true): void {
  const now = Date.now();
  if (!force && now - lastDiskFlushMs < 30_000) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const payload: PersistedDeviceFile = {
      version: 1,
      devices: Object.fromEntries(devicesByUid.entries()),
    };
    const tmpPath = `${STORE_PATH}.${process.pid}.${now}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
    lastDiskFlushMs = now;
  } catch {
    // Non-fatal in ephemeral read-only environments; keep in-memory state intact
  }
}

export function hashDeviceToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function generateRawDeviceToken(): string {
  // 32 random bytes -> 43-char URL-safe base64 token (256-bit entropy)
  return crypto.randomBytes(32).toString('base64url');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export interface DeviceStatusView {
  linked: boolean;
  linkedAt: string | null;
  lastSeenAt: string | null;
  tokenPrefix: string | null;
  messageCount: number;
  lastMessage: DeviceMessage | null;
}

export function hasLinkedDevice(farmerUid: string): boolean {
  ensureLoaded();
  return devicesByUid.has(farmerUid);
}

export function getDeviceStatus(farmerUid: string): DeviceStatusView {
  ensureLoaded();
  const rec = devicesByUid.get(farmerUid);
  if (!rec) {
    return {
      linked: false,
      linkedAt: null,
      lastSeenAt: null,
      tokenPrefix: null,
      messageCount: 0,
      lastMessage: null,
    };
  }
  const lastMessage = rec.messages.length > 0 ? rec.messages[rec.messages.length - 1] : null;
  return {
    linked: true,
    linkedAt: rec.linkedAt,
    lastSeenAt: rec.lastSeenAt,
    tokenPrefix: rec.tokenPrefix,
    messageCount: rec.messages.length,
    lastMessage,
  };
}

/**
 * Links a new device for a farmer (one device per farmer).
 * Stores ONLY the SHA-256 hash of the token on the server.
 * Returns the raw DEVICE_TOKEN ONCE for the farmer to flash onto their ESP32.
 */
export function linkOrRegenerateDevice(farmerUid: string, preserveMessages = false): {
  deviceToken: string;
  status: DeviceStatusView;
} {
  ensureLoaded();
  const existing = devicesByUid.get(farmerUid);
  const rawToken = generateRawDeviceToken();
  const tokenHash = hashDeviceToken(rawToken);
  const tokenPrefix = rawToken.slice(0, 6);
  const nowISO = new Date().toISOString();

  const nextRec: DeviceRecord = {
    farmerUid,
    tokenHash,
    tokenPrefix,
    linkedAt: preserveMessages && existing ? existing.linkedAt : nowISO,
    lastSeenAt: preserveMessages && existing ? existing.lastSeenAt : null,
    lastPollAtMs: 0,
    burstCredits: DEVICE_MAX_BURST,
    messages: preserveMessages && existing ? existing.messages : [],
    lastMessageId: existing ? existing.lastMessageId : 0,
  };

  devicesByUid.set(farmerUid, nextRec);
  persistToDisk(true);
  return { deviceToken: rawToken, status: getDeviceStatus(farmerUid) };
}

export function unlinkDevice(farmerUid: string): boolean {
  ensureLoaded();
  const deleted = devicesByUid.delete(farmerUid);
  if (deleted) persistToDisk(true);
  return deleted;
}

export function findDeviceByRawToken(rawToken: string): DeviceRecord | null {
  ensureLoaded();
  const trimmed = (rawToken || '').trim();
  if (trimmed.length < 24 || trimmed.length > 128) return null;
  const incomingHash = hashDeviceToken(trimmed);
  let matched: DeviceRecord | null = null;
  for (const rec of devicesByUid.values()) {
    if (constantTimeHexEqual(rec.tokenHash, incomingHash)) {
      matched = rec;
    }
  }
  return matched;
}

export function queueDeviceMessage(
  farmerUid: string,
  text: string,
  opts: {
    priority?: DeviceMessagePriority;
    source: DeviceMessageSource;
  }
): DeviceMessage | null {
  ensureLoaded();
  const rec = devicesByUid.get(farmerUid);
  if (!rec) return null;

  const nowMs = Date.now();
  const id = Math.max(nowMs, rec.lastMessageId + 1);
  const msg: DeviceMessage = {
    id,
    text,
    priority: opts.priority === 'urgent' ? 'urgent' : 'normal',
    source: opts.source,
    createdAt: new Date(nowMs).toISOString(),
  };

  rec.lastMessageId = id;
  rec.messages.push(msg);
  if (rec.messages.length > MAX_MESSAGES_PER_DEVICE) {
    // Drop oldest normal message first so urgent alerts survive longer
    const normalIdx = rec.messages.findIndex((m) => m.priority === 'normal');
    if (normalIdx >= 0) {
      rec.messages.splice(normalIdx, 1);
    } else {
      rec.messages.shift();
    }
  }

  persistToDisk(true);
  return msg;
}

export interface PollDeviceResult {
  status: 200 | 204 | 401 | 429;
  retryAfterSec?: number;
  message?: DeviceMessage;
}

/**
 * Authenticates an ESP32 poll strictly via X-Device-Token hash.
 * Rate limits to ~1 poll per 3 seconds per device (with jitter tolerance).
 * Urgent alerts take priority over normal messages.
 */
export function pollLatestForDevice(rawToken: string, afterId: number): PollDeviceResult {
  const rec = findDeviceByRawToken(rawToken);
  if (!rec) {
    return { status: 401 };
  }

  const nowMs = Date.now();
  // Refill burst credits smoothly every 3 seconds
  if (rec.lastPollAtMs > 0) {
    const elapsed = nowMs - rec.lastPollAtMs;
    const refilled = elapsed / DEVICE_POLL_REFILL_MS;
    rec.burstCredits = Math.min(DEVICE_MAX_BURST, rec.burstCredits + refilled);
    if (elapsed < DEVICE_POLL_MIN_INTERVAL_MS && rec.burstCredits < 1) {
      const waitMs = Math.max(DEVICE_POLL_MIN_INTERVAL_MS - elapsed, 1000);
      return { status: 429, retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)) };
    }
  }
  rec.burstCredits = Math.max(0, rec.burstCredits - 1);
  rec.lastPollAtMs = nowMs;
  rec.lastSeenAt = new Date(nowMs).toISOString();
  persistToDisk(false);

  const safeAfter = Number.isFinite(afterId) && afterId >= 0 ? Math.floor(afterId) : 0;
  const newer = rec.messages.filter((m) => m.id > safeAfter);
  if (newer.length === 0) {
    return { status: 204 };
  }

  // Urgent alerts ALWAYS take priority over normal replies
  const urgent = newer.filter((m) => m.priority === 'urgent');
  const chosen = urgent.length > 0 ? urgent[urgent.length - 1] : newer[newer.length - 1];
  return { status: 200, message: chosen };
}
