import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Minimize2,
  Maximize2,
} from 'lucide-react';
import type { AvatarState, LanguageCode } from '../shared/types.ts';
import { getLanguageDir } from '../shared/languages.ts';
import { t } from '../i18n/translations.ts';

const SOURCE_WIDTH = 1080;
const SOURCE_HEIGHT = 1920;

const DESKTOP_BREAKPOINT = 1024;
const DEFAULT_DESKTOP_BUBBLE_WIDTH = 240;
const DEFAULT_PHONE_BUBBLE_WIDTH = 150;
const MIN_DESKTOP_BUBBLE_WIDTH = 150;
const MAX_DESKTOP_BUBBLE_WIDTH = 340;
const MIN_PHONE_BUBBLE_WIDTH = 100;
const MAX_PHONE_BUBBLE_WIDTH = 220;
const BUBBLE_FOOTER_HEIGHT = 28;
const BUBBLE_BORDER_TOTAL = 4; // 2px top/bottom or left/right max border box allowance
const VIEWPORT_MARGIN = 12;
const FORM_GAP = 16;

const STORAGE_KEY_DESKTOP_WIDTH = 'avni_bubble_width_desktop_v1';
const STORAGE_KEY_PHONE_WIDTH = 'avni_bubble_width_phone_v1';

const LOOPING_CLIPS = new Set<AvatarState>(['idle', 'listen', 'think', 'talk_1', 'talk_2']);
const IMMEDIATE_INTERRUPT_CLIPS = new Set<AvatarState>([
  'alert',
  'listen',
  'concerned',
  'bye',
  'talk_1',
  'talk_2',
]);
const NON_POINTING_PRIORITY_STATES = new Set<AvatarState>([
  'listen',
  'think',
  'alert',
  'concerned',
  'happy',
  'bye',
  'look_photo',
  'greet',
]);

const STATE_LABEL_KEYS: Record<AvatarState, string> = {
  idle: 'avatarReady',
  greet: 'avatarGreet',
  listen: 'avatarListening',
  think: 'avatarThinking',
  talk_1: 'avatarSpeaking',
  talk_2: 'avatarSpeaking',
  ask: 'avatarAsk',
  point_left: 'avatarFieldLeft',
  point_right: 'avatarFieldRight',
  point_down: 'avatarLookBelow',
  look_photo: 'avatarLookPhoto',
  happy: 'avatarHappy',
  concerned: 'avatarConcerned',
  alert: 'avatarAlert',
  bye: 'avatarBye',
};

interface AvatarStageProps {
  state: AvatarState;
  isSpeaking: boolean;
  muted: boolean;
  onToggleMute: () => void;
  lastReplyText?: string;
  lastReplyLanguage?: LanguageCode;
  onReplayLast?: () => void;
  speechNotice?: string;
  language: LanguageCode;
  isNarrowScreen: boolean;
  pointingDirection?: 'left' | 'right' | 'down' | null;
  forceCompactForForm?: boolean;
  onBubbleModeChange?: (isBubble: boolean) => void;
}

interface SlotState {
  clip: AvatarState;
  version: number;
}

interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

function getHeaderBottom(): number {
  if (typeof document === 'undefined') return 64;
  const header = document.querySelector('header');
  if (!header) return 64;
  const rect = header.getBoundingClientRect();
  return Math.max(64, Math.ceil(rect.bottom));
}

function computeBubbleHeight(width: number): number {
  const innerWidth = Math.max(40, width - BUBBLE_BORDER_TOTAL);
  return Math.round((innerWidth * 16) / 9) + BUBBLE_FOOTER_HEIGHT + BUBBLE_BORDER_TOTAL;
}

function getBubbleLimits(isDesktop: boolean, vw: number, vh: number): { min: number; max: number } {
  const headerBottom = getHeaderBottom();
  const maxAvailHeight = Math.max(180, vh - headerBottom - VIEWPORT_MARGIN * 2);
  const maxWidthFromHeight = Math.floor(((maxAvailHeight - BUBBLE_FOOTER_HEIGHT - BUBBLE_BORDER_TOTAL) * 9) / 16) + BUBBLE_BORDER_TOTAL;

  if (isDesktop) {
    const max = Math.max(
      MIN_DESKTOP_BUBBLE_WIDTH,
      Math.min(MAX_DESKTOP_BUBBLE_WIDTH, maxWidthFromHeight)
    );
    return { min: MIN_DESKTOP_BUBBLE_WIDTH, max };
  }
  const maxFromWidth = Math.floor(vw * 0.55);
  const max = Math.max(
    MIN_PHONE_BUBBLE_WIDTH,
    Math.min(MAX_PHONE_BUBBLE_WIDTH, maxFromWidth, maxWidthFromHeight)
  );
  return { min: MIN_PHONE_BUBBLE_WIDTH, max };
}

function readStoredBubbleWidth(isDesktop: boolean): number {
  const fallback = isDesktop ? DEFAULT_DESKTOP_BUBBLE_WIDTH : DEFAULT_PHONE_BUBBLE_WIDTH;
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(
      isDesktop ? STORAGE_KEY_DESKTOP_WIDTH : STORAGE_KEY_PHONE_WIDTH
    );
    const parsed = raw ? Number(raw) : NaN;
    if (!Number.isFinite(parsed)) return fallback;
    const { min, max } = getBubbleLimits(isDesktop, window.innerWidth, window.innerHeight);
    return Math.round(Math.min(max, Math.max(min, parsed)));
  } catch {
    return fallback;
  }
}

function clampBubblePos(
  x: number,
  y: number,
  w: number,
  h: number,
  isDesktop: boolean,
  visibleHeight?: number
): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 16, y: 80 };
  const minY = getHeaderBottom() + VIEWPORT_MARGIN;
  const effH = visibleHeight ?? window.innerHeight;
  const bottomReserve = isDesktop ? VIEWPORT_MARGIN : Math.max(VIEWPORT_MARGIN, effH < window.innerHeight - 100 ? VIEWPORT_MARGIN : 76);
  const maxX = Math.max(VIEWPORT_MARGIN, window.innerWidth - w - VIEWPORT_MARGIN);
  const maxY = Math.max(minY, effH - h - bottomReserve);
  return {
    x: Math.round(Math.min(maxX, Math.max(VIEWPORT_MARGIN, x))),
    y: Math.round(Math.min(maxY, Math.max(minY, y))),
  };
}

function rectsOverlap(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
  pad = 10
): boolean {
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}

function findActiveFieldElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  // 1. If a dialog/modal is open, prefer active elements inside it first
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[data-modal-boundary="true"], [role="dialog"]'));
  const openDialog = dialogs.find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

  if (openDialog) {
    const activeInDialog = openDialog.querySelector<HTMLElement>('[data-active-field="true"]');
    if (activeInDialog) {
      const r = activeInDialog.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return activeInDialog;
    }
    const focused = document.activeElement as HTMLElement | null;
    if (focused && openDialog.contains(focused)) {
      const tag = focused.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return focused.closest<HTMLElement>('[data-field-row="true"]') || focused;
      }
    }
    return openDialog;
  }

  // 2. Active focused form control outside modals
  const focused = document.activeElement as HTMLElement | null;
  if (focused && focused !== document.body) {
    const tag = focused.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return focused.closest<HTMLElement>('[data-active-field="true"]') || focused;
    }
  }

  // 3. Explicit active field marker (from voice fills or guided field tracking)
  const marked = document.querySelector<HTMLElement>('[data-active-field="true"]');
  if (marked) {
    const r = marked.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return marked;
  }

  return null;
}

function findProtectedBoundary(fieldEl: HTMLElement | null): RectLike | null {
  if (!fieldEl) return null;
  const boundaryEl =
    fieldEl.closest<HTMLElement>('[data-modal-boundary="true"], [data-form-boundary="true"]') ||
    fieldEl.closest<HTMLElement>('.kb-card') ||
    fieldEl;
  const r = boundaryEl.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;

  // Expand vertically only? No — horizontally we want the full boundary width so avatar
  // never covers the field, its label, error slip, or action buttons inside the same form!
  return {
    left: r.left,
    top: r.top,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

interface DesktopPlacement {
  x: number;
  y: number;
  side: 'left' | 'right';
}

function computeDesktopPlacement(
  fieldEl: HTMLElement | null,
  bubbleW: number,
  bubbleH: number
): DesktopPlacement | null {
  if (typeof window === 'undefined' || !fieldEl) return null;
  const boundary = findProtectedBoundary(fieldEl);
  if (!boundary) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const minY = getHeaderBottom() + VIEWPORT_MARGIN;
  const maxY = Math.max(minY, vh - bubbleH - VIEWPORT_MARGIN);

  // Measure horizontal free space on each side of the protected form/modal boundary
  const leftFree = boundary.left - FORM_GAP - VIEWPORT_MARGIN;
  const rightFree = vw - boundary.right - FORM_GAP - VIEWPORT_MARGIN;

  const fitsLeft = leftFree >= bubbleW;
  const fitsRight = rightFree >= bubbleW;

  // If neither side has enough room to fit the floating avatar cleanly, DO NOT float!
  if (!fitsLeft && !fitsRight) return null;

  const rawFieldRect = fieldEl.getBoundingClientRect();
  const fieldRect =
    rawFieldRect.width > 0 && rawFieldRect.height > 0 ? rawFieldRect : boundary;

  // Clamp field's vertical center to the visible viewport segment of the boundary
  const modalVisibleTop = Math.max(minY, boundary.top);
  const modalVisibleBottom = Math.min(vh - VIEWPORT_MARGIN, boundary.bottom);
  let fieldCenterY = fieldRect.top + fieldRect.height / 2;
  if (modalVisibleBottom > modalVisibleTop) {
    fieldCenterY = Math.min(modalVisibleBottom, Math.max(modalVisibleTop, fieldCenterY));
  }

  let side: 'left' | 'right';
  if (fitsLeft && fitsRight) {
    // Pick the side nearest the active field center (ties prefer left column)
    const fieldCenterX = fieldRect.left + fieldRect.width / 2;
    const boundaryCenterX = boundary.left + boundary.width / 2;
    side = fieldCenterX > boundaryCenterX + 12 ? 'right' : 'left';
  } else {
    side = fitsLeft ? 'left' : 'right';
  }

  const rawX = side === 'left' ? boundary.left - FORM_GAP - bubbleW : boundary.right + FORM_GAP;
  const rawY = fieldCenterY - bubbleH / 2;
  const clamped = clampBubblePos(rawX, rawY, bubbleW, bubbleH, true);

  return {
    x: clamped.x,
    y: Math.min(maxY, Math.max(minY, clamped.y)),
    side,
  };
}

/**
 * Unaltered 1080p MP4 Avatar Stage with:
 * - Two stacked <video> elements (double-buffered) with 250ms crossfade ONLY after first frame paints
 * - Gesture-end switching, immediate interrupts for alerts / mic input / speaking
 * - Desktop: field-following, resizable portrait floating bubble beside forms/modals (falls back to left column if tight)
 * - Phone: corner-floating obstacle-avoiding portrait bubble keeping clear of fields and keyboard
 * - Zero canvas redraw, zero CSS filters, zero sharpening, strictly <= 1080x1920
 */
export function AvatarStage({
  state,
  isSpeaking,
  muted,
  onToggleMute,
  lastReplyText,
  lastReplyLanguage,
  onReplayLast,
  speechNotice,
  language,
  isNarrowScreen,
  pointingDirection,
  forceCompactForForm = false,
  onBubbleModeChange,
}: AvatarStageProps) {
  const [talkFrame, setTalkFrame] = useState<'talk_1' | 'talk_2'>('talk_1');
  const [failedClips, setFailedClips] = useState<Record<string, boolean>>({});
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [isFormFocused, setIsFormFocused] = useState(false);
  const [isScrolledCompact, setIsScrolledCompact] = useState(false);
  const [userExpandedOverride, setUserExpandedOverride] = useState(false);

  const [viewport, setViewport] = useState<{ w: number; h: number; visualH: number }>(() => {
    if (typeof window === 'undefined') return { w: 1366, h: 768, visualH: 768 };
    return {
      w: window.innerWidth,
      h: window.innerHeight,
      visualH: window.visualViewport?.height ?? window.innerHeight,
    };
  });
  const isDesktop = viewport.w >= DESKTOP_BREAKPOINT;

  // Resizable floating bubble widths persisted per form factor (desktop / phone)
  const [desktopWidth, setDesktopWidth] = useState<number>(() => readStoredBubbleWidth(true));
  const [phoneWidth, setPhoneWidth] = useState<number>(() => readStoredBubbleWidth(false));

  const limits = useMemo(
    () => getBubbleLimits(isDesktop, viewport.w, isDesktop ? viewport.h : viewport.visualH),
    [isDesktop, viewport.w, viewport.h, viewport.visualH]
  );

  const requestedWidth = isDesktop ? desktopWidth : phoneWidth;
  // Clamp displayed width cleanly against viewport & keyboard height without overwriting stored preference
  const bubbleWidth = Math.round(Math.min(limits.max, Math.max(limits.min, requestedWidth)));
  const bubbleHeight = computeBubbleHeight(bubbleWidth);

  // Two stacked <video> slots for zero-flash double buffering
  const [slots, setSlots] = useState<[SlotState, SlotState]>([
    { clip: 'greet', version: 1 },
    { clip: 'idle', version: 1 },
  ]);
  const [visibleSlot, setVisibleSlot] = useState<0 | 1>(0);
  const [currentDisplayedClip, setCurrentDisplayedClip] = useState<AvatarState>('greet');

  const slotRefs = useRef<[HTMLVideoElement | null, HTMLVideoElement | null]>([null, null]);
  const visibleSlotRef = useRef<0 | 1>(0);
  const displayedClipRef = useRef<AvatarState>('greet');
  const pendingClipRef = useRef<AvatarState | null>(null);
  const switchingToRef = useRef<{ slot: 0 | 1; clip: AvatarState; timer: number | null } | null>(null);
  const gestureTimeoutRef = useRef<number | null>(null);

  const [bubblePos, setBubblePos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 84 };
    const isRtl = getLanguageDir(language) === 'rtl';
    return clampBubblePos(
      isRtl ? VIEWPORT_MARGIN : window.innerWidth - bubbleWidth - VIEWPORT_MARGIN,
      getHeaderBottom() + VIEWPORT_MARGIN,
      bubbleWidth,
      bubbleHeight,
      window.innerWidth >= DESKTOP_BREAKPOINT
    );
  });
  const [bubbleSide, setBubbleSide] = useState<'left' | 'right'>('left');
  const [canDesktopFloat, setCanDesktopFloat] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [hasModalOpen, setHasModalOpen] = useState(false);

  const manualPosRef = useRef<boolean>(false);
  const lastTrackedFieldRef = useRef<HTMLElement | null>(null);
  const lastVoiceEventKeyRef = useRef<string>('');
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const resizeStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startWidth: number;
    anchorRight: number;
    anchorLeft: number;
    side: 'left' | 'right';
    originY: number;
    bubbleHeightAtStart: number;
  } | null>(null);

  // Determine whether floating bubble should activate
  const shouldAutoCompact = isDesktop
    ? isFormFocused || forceCompactForForm
    : isKeyboardOpen || isFormFocused || isScrolledCompact || forceCompactForForm;

  const isBubbleMode = shouldAutoCompact && !userExpandedOverride && (!isDesktop || canDesktopFloat);

  useEffect(() => {
    onBubbleModeChange?.(isBubbleMode);
  }, [isBubbleMode, onBubbleModeChange]);

  // Reset manual expand override & manual drag override when leaving form
  useEffect(() => {
    if (!shouldAutoCompact) {
      setUserExpandedOverride(false);
      manualPosRef.current = false;
      lastTrackedFieldRef.current = null;
    }
  }, [shouldAutoCompact]);

  // Deterministic effective clip: loop talk_1 / talk_2 ONLY while audio plays
  // On desktop floating bubble: point_right when left of active field, point_left when right of it
  const desiredClip: AvatarState = useMemo(() => {
    if (isSpeaking) return talkFrame;

    if (isBubbleMode && isDesktop) {
      if (NON_POINTING_PRIORITY_STATES.has(state)) {
        return state;
      }
      return bubbleSide === 'left' ? 'point_right' : 'point_left';
    }

    if (state === 'point_left' || state === 'point_right' || state === 'point_down') {
      if (isBubbleMode) return 'ask'; // keep phone floating bubble behaviour unchanged
      return isNarrowScreen ? 'point_down' : state;
    }
    if (state === 'talk_1' || state === 'talk_2') {
      return 'idle';
    }
    return state;
  }, [isSpeaking, isNarrowScreen, isBubbleMode, isDesktop, bubbleSide, state, talkFrame]);

  // Alternate talk_1 and talk_2 ONLY while audio plays
  useEffect(() => {
    if (!isSpeaking) return;
    const id = window.setInterval(() => {
      setTalkFrame((prev) => (prev === 'talk_1' ? 'talk_2' : 'talk_1'));
    }, 1800);
    return () => window.clearInterval(id);
  }, [isSpeaking]);

  // Perform the double-buffered A/B load -> wait first frame -> 250ms crossfade
  const commitSwapToClip = useCallback(
    (nextClip: AvatarState) => {
      if (displayedClipRef.current === nextClip) return;
      if (switchingToRef.current?.clip === nextClip) return;

      // Clear any previous pending timer
      if (switchingToRef.current?.timer) {
        window.clearTimeout(switchingToRef.current.timer);
      }

      const active = visibleSlotRef.current;
      const hidden: 0 | 1 = active === 0 ? 1 : 0;
      switchingToRef.current = { slot: hidden, clip: nextClip, timer: null };

      // Load next clip into hidden slot
      setSlots((prev) => {
        const updated: [SlotState, SlotState] = [prev[0], prev[1]];
        updated[hidden] = { clip: nextClip, version: prev[hidden].version + 1 };
        return updated;
      });
    },
    []
  );

  // Called when a hidden slot's first frame is genuinely ready to paint (zero black flash!)
  const promoteSlotIfReady = useCallback((slotIndex: 0 | 1, clipName: AvatarState) => {
    const sw = switchingToRef.current;
    if (!sw || sw.slot !== slotIndex || sw.clip !== clipName) return;
    if (sw.timer) window.clearTimeout(sw.timer);
    switchingToRef.current = null;
    visibleSlotRef.current = slotIndex;
    displayedClipRef.current = clipName;
    setVisibleSlot(slotIndex);
    setCurrentDisplayedClip(clipName);
  }, []);

  // Schedule clip transition: immediate interrupt for alerts/mic/speaking; otherwise wait for current gesture clip to end
  useEffect(() => {
    if (desiredClip === displayedClipRef.current) {
      pendingClipRef.current = null;
      return;
    }

    const currentIsLoop = LOOPING_CLIPS.has(displayedClipRef.current);
    const shouldInterruptNow =
      IMMEDIATE_INTERRUPT_CLIPS.has(desiredClip) ||
      currentIsLoop ||
      Boolean(failedClips[displayedClipRef.current]);

    if (shouldInterruptNow) {
      pendingClipRef.current = null;
      if (gestureTimeoutRef.current) {
        window.clearTimeout(gestureTimeoutRef.current);
        gestureTimeoutRef.current = null;
      }
      commitSwapToClip(desiredClip);
    } else {
      pendingClipRef.current = desiredClip;
      if (gestureTimeoutRef.current) window.clearTimeout(gestureTimeoutRef.current);
      // Fallback in case a clip end event is missed by a browser
      gestureTimeoutRef.current = window.setTimeout(() => {
        if (pendingClipRef.current) {
          const target = pendingClipRef.current;
          pendingClipRef.current = null;
          commitSwapToClip(target);
        }
      }, 4500);
    }
  }, [desiredClip, failedClips, commitSwapToClip]);

  // Monitor viewport size, soft keyboard, form focus, voice focus events, and scroll
  useEffect(() => {
    const checkViewport = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const visualH = window.visualViewport?.height ?? vh;
      setViewport({ w: vw, h: vh, visualH });
      if (window.visualViewport) {
        const diff = vh - visualH;
        setIsKeyboardOpen(vw < DESKTOP_BREAKPOINT && diff > 140);
      }
    };
    const onScroll = () => {
      const threshold = window.innerWidth < 640 ? 120 : 280;
      setIsScrolledCompact(window.scrollY > threshold);
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        setIsFormFocused(true);
        // Any new field focus clears manual drag override so avatar follows the new field
        const fieldRow =
          el?.closest<HTMLElement>('[data-active-field="true"], [data-field-row="true"]') || el;
        if (fieldRow && fieldRow !== lastTrackedFieldRef.current) {
          manualPosRef.current = false;
          lastTrackedFieldRef.current = fieldRow;
        }
      }
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (dragStateRef.current || resizeStateRef.current) return;
        const el = document.activeElement as HTMLElement | null;
        const tag = el?.tagName;
        const inFloatingAvatar = Boolean(el?.closest('[data-avatar-mode="floating"]'));
        const modalOpen = Boolean(document.querySelector('[data-modal-boundary="true"]'));
        if (
          !modalOpen &&
          !inFloatingAvatar &&
          tag !== 'INPUT' &&
          tag !== 'TEXTAREA' &&
          tag !== 'SELECT'
        ) {
          setIsFormFocused(false);
        }
        checkViewport();
      }, 160);
    };
    const onVoiceFieldFocus = (e: Event) => {
      const detail = (e as CustomEvent<{ field?: string; source?: string; nonce?: number }>).detail;
      const key = `${detail?.field || ''}:${detail?.nonce ?? Date.now()}`;
      if (key === lastVoiceEventKeyRef.current) return;
      lastVoiceEventKeyRef.current = key;
      setIsFormFocused(true);
      manualPosRef.current = false;
    };

    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.visualViewport?.addEventListener('resize', checkViewport);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    window.addEventListener('avni:field-focus', onVoiceFieldFocus as EventListener);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.visualViewport?.removeEventListener('resize', checkViewport);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('avni:field-focus', onVoiceFieldFocus as EventListener);
    };
  }, []);

  // Recompute floating position on focus, voice field change, scroll (capture for modal scroll), resize, and DOM updates
  useEffect(() => {
    const recalculate = () => {
      const openModal = document.querySelector<HTMLElement>('[data-modal-boundary="true"]');
      setHasModalOpen(Boolean(openModal));

      if (!shouldAutoCompact || userExpandedOverride) return;

      const activeField = findActiveFieldElement();
      const desktopNow = window.innerWidth >= DESKTOP_BREAKPOINT;

      if (desktopNow) {
        if (!activeField) {
          // If forced compact (e.g. crop advice/weather tab without a focused form field), check if card fits beside main section
          setCanDesktopFloat(false);
          return;
        }

        // If the marked active field changed (e.g. via voice fill), clear manual drag override
        if (lastTrackedFieldRef.current && activeField !== lastTrackedFieldRef.current) {
          manualPosRef.current = false;
        }
        lastTrackedFieldRef.current = activeField;

        const placement = computeDesktopPlacement(activeField, bubbleWidth, bubbleHeight);
        if (!placement) {
          // Not enough free space on either side -> DO NOT float, keep original large card in left column
          setCanDesktopFloat(false);
          return;
        }

        setCanDesktopFloat(true);
        if (manualPosRef.current) {
          setBubblePos((prev) => {
            const clamped = clampBubblePos(prev.x, prev.y, bubbleWidth, bubbleHeight, true);
            const fRect = activeField.getBoundingClientRect();
            const fCenterX = fRect.left + fRect.width / 2;
            const bCenterX = clamped.x + bubbleWidth / 2;
            setBubbleSide(bCenterX <= fCenterX ? 'left' : 'right');
            return clamped;
          });
        } else {
          setBubbleSide(placement.side);
          setBubblePos({ x: placement.x, y: placement.y });
        }
        return;
      }

      // Phone (<1024px): keep current obstacle-avoiding corner behaviour without covering active field or keyboard
      setCanDesktopFloat(true);
      const visH = window.visualViewport?.height ?? window.innerHeight;
      if (manualPosRef.current) {
        setBubblePos((prev) => clampBubblePos(prev.x, prev.y, bubbleWidth, bubbleHeight, false, visH));
        return;
      }

      const rect = activeField?.getBoundingClientRect() ?? null;
      setBubblePos((prev) => {
        const clampedPrev = clampBubblePos(prev.x, prev.y, bubbleWidth, bubbleHeight, false, visH);
        if (!rect || rect.width === 0 || rect.height === 0) return clampedPrev;

        const bRect = {
          left: clampedPrev.x,
          top: clampedPrev.y,
          right: clampedPrev.x + bubbleWidth,
          bottom: clampedPrev.y + bubbleHeight,
        };
        if (!rectsOverlap(bRect, rect, 12)) return clampedPrev;

        const minY = getHeaderBottom() + VIEWPORT_MARGIN;
        const bottomSafeY = Math.max(
          minY,
          visH - bubbleHeight - (visH < window.innerHeight - 100 ? VIEWPORT_MARGIN : 84)
        );
        const candidates = [
          clampBubblePos(window.innerWidth - bubbleWidth - VIEWPORT_MARGIN, minY, bubbleWidth, bubbleHeight, false, visH),
          clampBubblePos(VIEWPORT_MARGIN, minY, bubbleWidth, bubbleHeight, false, visH),
          clampBubblePos(window.innerWidth - bubbleWidth - VIEWPORT_MARGIN, bottomSafeY, bubbleWidth, bubbleHeight, false, visH),
          clampBubblePos(VIEWPORT_MARGIN, bottomSafeY, bubbleWidth, bubbleHeight, false, visH),
        ];
        const safe = candidates.find(
          (c) =>
            !rectsOverlap(
              { left: c.x, top: c.y, right: c.x + bubbleWidth, bottom: c.y + bubbleHeight },
              rect,
              12
            )
        );
        return safe ?? clampedPrev;
      });
    };

    const rafId = window.requestAnimationFrame(recalculate);
    window.addEventListener('resize', recalculate);
    window.visualViewport?.addEventListener('resize', recalculate);
    window.addEventListener('scroll', recalculate, { passive: true, capture: true });
    window.addEventListener('focusin', recalculate);
    window.addEventListener('avni:field-focus', recalculate as EventListener);

    const observer = new MutationObserver(() => {
      window.requestAnimationFrame(recalculate);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-active-field', 'data-modal-boundary'],
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', recalculate);
      window.visualViewport?.removeEventListener('resize', recalculate);
      window.removeEventListener('scroll', recalculate, { capture: true });
      window.removeEventListener('focusin', recalculate);
      window.removeEventListener('avni:field-focus', recalculate as EventListener);
      observer.disconnect();
    };
  }, [shouldAutoCompact, userExpandedOverride, bubbleWidth, bubbleHeight, viewport.w, viewport.h, viewport.visualH]);

  // Attach first-frame listener whenever a hidden slot loads a new clip
  const bindVideoRef = useCallback(
    (slotIndex: 0 | 1) => (el: HTMLVideoElement | null) => {
      slotRefs.current[slotIndex] = el;
    },
    []
  );

  const handleSlotLoadedOrPlaying = (slotIndex: 0 | 1, clipName: AvatarState, vid: HTMLVideoElement) => {
    const sw = switchingToRef.current;
    if (!sw || sw.slot !== slotIndex || sw.clip !== clipName) return;

    const triggerReady = () => promoteSlotIfReady(slotIndex, clipName);

    const anyVid = vid as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    };
    if (typeof anyVid.requestVideoFrameCallback === 'function') {
      anyVid.requestVideoFrameCallback(() => triggerReady());
      // Safety net in case callback waits while hidden on mobile Safari
      sw.timer = window.setTimeout(triggerReady, 180);
    } else if (vid.readyState >= 2) {
      window.requestAnimationFrame(triggerReady);
    }
  };

  const handleSlotEnded = (slotIndex: 0 | 1) => {
    if (slotIndex !== visibleSlotRef.current) return;
    if (pendingClipRef.current) {
      const next = pendingClipRef.current;
      pendingClipRef.current = null;
      if (gestureTimeoutRef.current) {
        window.clearTimeout(gestureTimeoutRef.current);
        gestureTimeoutRef.current = null;
      }
      commitSwapToClip(next);
    } else if (!LOOPING_CLIPS.has(displayedClipRef.current)) {
      // Return naturally to idle after a one-shot gesture clip finishes
      commitSwapToClip('idle');
    }
  };

  // Start playback on any newly loaded slot source
  useEffect(() => {
    ([0, 1] as const).forEach((idx) => {
      const vid = slotRefs.current[idx];
      const clipName = slots[idx].clip;
      if (!vid || failedClips[clipName]) return;
      try {
        vid.play().catch(() => {
          // Ignore muted autoplay rejections
        });
      } catch {
        // Ignore
      }
    });
  }, [slots, failedClips]);

  // Persist resized width to localStorage
  const persistWidth = useCallback((nextWidth: number, desktopFlag: boolean) => {
    try {
      window.localStorage.setItem(
        desktopFlag ? STORAGE_KEY_DESKTOP_WIDTH : STORAGE_KEY_PHONE_WIDTH,
        String(Math.round(nextWidth))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Corner resize handlers (grows away from the form so it never overlaps fields)
  const onResizePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    resizeStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startWidth: bubbleWidth,
      anchorRight: bubblePos.x + bubbleWidth,
      anchorLeft: bubblePos.x,
      side: bubbleSide,
      originY: bubblePos.y,
      bubbleHeightAtStart: bubbleHeight,
    };
    setIsResizing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onResizePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rs = resizeStateRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dx = e.clientX - rs.startX;
    const dy = e.clientY - rs.startY;
    // Grow outward away from the form edge on desktop; bottom-right handle on phone
    const horizontalDelta = isDesktop && rs.side === 'left' ? -dx : dx;
    const verticalDelta = (dy * 9) / 16;
    const delta = Math.abs(horizontalDelta) >= Math.abs(verticalDelta) ? horizontalDelta : verticalDelta;

    const currentLimits = getBubbleLimits(
      isDesktop,
      window.innerWidth,
      isDesktop ? window.innerHeight : (window.visualViewport?.height ?? window.innerHeight)
    );
    let maxAllowed = currentLimits.max;

    // On desktop keep resize safely within the free space on the bubble's side of the form
    if (isDesktop && !manualPosRef.current) {
      const active = findActiveFieldElement();
      const boundary = findProtectedBoundary(active);
      if (boundary) {
        const sideFree =
          rs.side === 'left'
            ? boundary.left - FORM_GAP - VIEWPORT_MARGIN
            : window.innerWidth - boundary.right - FORM_GAP - VIEWPORT_MARGIN;
        if (sideFree >= currentLimits.min) {
          maxAllowed = Math.min(maxAllowed, Math.floor(sideFree));
        }
      }
    }

    const nextWidth = Math.round(
      Math.min(maxAllowed, Math.max(currentLimits.min, rs.startWidth + delta))
    );
    const nextHeight = computeBubbleHeight(nextWidth);

    if (isDesktop) setDesktopWidth(nextWidth);
    else setPhoneWidth(nextWidth);

    // Anchor the edge facing the form so resizing never expands across the form boundary
    const nextX = isDesktop && rs.side === 'left' ? rs.anchorRight - nextWidth : rs.anchorLeft;
    const nextY = rs.originY + (rs.bubbleHeightAtStart - nextHeight) / 2;
    const visH = isDesktop ? window.innerHeight : (window.visualViewport?.height ?? window.innerHeight);
    setBubblePos(clampBubblePos(nextX, nextY, nextWidth, nextHeight, isDesktop, visH));
  };

  const onResizePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rs = resizeStateRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    e.stopPropagation();
    resizeStateRef.current = null;
    setIsResizing(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
    persistWidth(bubbleWidth, isDesktop);
  };

  // Pointer drag handlers for floating bubble body
  const onBubblePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('[data-resize-handle="true"]')) return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: bubblePos.x,
      originY: bubblePos.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onBubblePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 6 && !drag.moved) {
      drag.moved = true;
      setIsDragging(true);
    }
    if (drag.moved) {
      const visH = isDesktop ? window.innerHeight : (window.visualViewport?.height ?? window.innerHeight);
      const next = clampBubblePos(drag.originX + dx, drag.originY + dy, bubbleWidth, bubbleHeight, isDesktop, visH);
      manualPosRef.current = true;
      setBubblePos(next);
      if (isDesktop) {
        const active = findActiveFieldElement();
        if (active) {
          const r = active.getBoundingClientRect();
          setBubbleSide(next.x + bubbleWidth / 2 <= r.left + r.width / 2 ? 'left' : 'right');
        }
      }
    }
  };

  const onBubblePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (!drag.moved) {
      setUserExpandedOverride(true);
    }
  };

  const currentClipFailed = Boolean(failedClips[currentDisplayedClip]);
  const activeClipPath = `/avatar/${currentDisplayedClip}.mp4`;
  const isPointing =
    !isBubbleMode &&
    (currentDisplayedClip === 'point_left' ||
      currentDisplayedClip === 'point_right' ||
      currentDisplayedClip === 'point_down');

  const borderStyle =
    currentDisplayedClip === 'listen'
      ? 'border-2 border-[var(--kb-accent)]'
      : currentDisplayedClip === 'alert'
        ? 'border-2 border-[var(--kb-alert)]'
        : currentDisplayedClip === 'concerned'
          ? 'border-2 border-[var(--kb-accent)]'
          : isSpeaking
            ? 'border-2 border-[var(--kb-primary)]'
            : 'border border-[var(--kb-border)]';

  const replyDir = getLanguageDir(lastReplyLanguage || language);

  // Double-buffered unaltered 1080p video surface (shared between Card and Bubble modes)
  const videoSurface = (
    <>
      {currentClipFailed && (
        <div className="absolute inset-0 flex items-center justify-center p-3 bg-[var(--kb-alert-bg)] text-[var(--kb-alert)] text-left z-30">
          <p className={`${isBubbleMode ? 'text-[10px]' : 'text-base'} font-semibold leading-snug break-all`}>
            {isBubbleMode ? `${currentDisplayedClip}.mp4` : `Failed to load video file: ${activeClipPath}`}
          </p>
        </div>
      )}

      {([0, 1] as const).map((slotIdx) => {
        const slot = slots[slotIdx];
        const isVisible = visibleSlot === slotIdx;
        if (failedClips[slot.clip]) return null;
        return (
          <video
            key={`slot-${slotIdx}-${slot.clip}-${slot.version}`}
            ref={bindVideoRef(slotIdx)}
            src={`/avatar/${slot.clip}.mp4`}
            muted
            autoPlay
            loop={LOOPING_CLIPS.has(slot.clip)}
            playsInline
            preload="auto"
            onLoadedData={(e) => handleSlotLoadedOrPlaying(slotIdx, slot.clip, e.currentTarget)}
            onPlaying={(e) => handleSlotLoadedOrPlaying(slotIdx, slot.clip, e.currentTarget)}
            onEnded={() => handleSlotEnded(slotIdx)}
            onError={() => {
              setFailedClips((prev) => ({ ...prev, [slot.clip]: true }));
              // If the hidden slot failed, cancel waiting and report that file honestly
              if (switchingToRef.current?.slot === slotIdx) {
                switchingToRef.current = null;
                displayedClipRef.current = slot.clip;
                setCurrentDisplayedClip(slot.clip);
              }
            }}
            style={{
              opacity: isVisible ? 1 : 0,
              transition: 'opacity 250ms ease',
              maxWidth: `${SOURCE_WIDTH}px`,
              maxHeight: `${SOURCE_HEIGHT}px`,
            }}
            className={`absolute inset-0 w-full h-full pointer-events-none select-none ${
              isBubbleMode ? 'object-contain object-center' : 'object-cover object-top'
            }`}
          />
        );
      })}
    </>
  );

  // Draggable & corner-resizable Floating Bubble mode
  if (isBubbleMode) {
    // On desktop, put the resize corner on the outer side facing away from the form
    const resizeCornerClass =
      isDesktop && bubbleSide === 'left'
        ? 'bottom-0 left-0 cursor-nesw-resize rounded-tr-[6px]'
        : 'bottom-0 right-0 cursor-nwse-resize rounded-tl-[6px]';

    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={t(language, 'tapToExpand')}
        data-avatar-mode="floating"
        data-bubble-side={bubbleSide}
        data-pointing-clip={desiredClip}
        onPointerDown={onBubblePointerDown}
        onPointerMove={onBubblePointerMove}
        onPointerUp={onBubblePointerUp}
        onPointerCancel={onBubblePointerUp}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setUserExpandedOverride(true);
          }
        }}
        style={{
          left: `${bubblePos.x}px`,
          top: `${bubblePos.y}px`,
          width: `${bubbleWidth}px`,
          touchAction: 'none',
          transition:
            isDragging || isResizing
              ? 'none'
              : 'left 300ms ease, top 300ms ease, width 300ms ease',
        }}
        className={`fixed ${
          hasModalOpen ? 'z-[60]' : 'z-40'
        } flex flex-col rounded-[6px] overflow-hidden bg-[var(--kb-surface)] shadow-[var(--kb-shadow)] cursor-grab active:cursor-grabbing ${borderStyle}`}
      >
        <div className="relative w-full aspect-[9/16] shrink-0 overflow-hidden bg-[var(--kb-surface-alt)]">
          {videoSurface}
        </div>
        <div className="shrink-0 h-[28px] bg-[var(--kb-surface)] border-t border-[var(--kb-border)] px-2 flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-[var(--kb-text)] truncate">
            {isSpeaking ? t(language, 'avatarSpeaking') : t(language, STATE_LABEL_KEYS[currentDisplayedClip])}
          </span>
          <Maximize2 className="w-3.5 h-3.5 text-[var(--kb-primary)] shrink-0" />
        </div>

        {/* Corner resize handle (drag to resize portrait avatar within safe limits) */}
        <button
          type="button"
          data-resize-handle="true"
          aria-label="Resize avatar"
          title="Drag to resize"
          onPointerDown={onResizePointerDown}
          onPointerMove={onResizePointerMove}
          onPointerUp={onResizePointerUp}
          onPointerCancel={onResizePointerUp}
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-30 w-6 h-6 bg-[var(--kb-surface)]/90 border border-[var(--kb-border)] text-[var(--kb-primary)] flex items-center justify-center hover:bg-[var(--kb-surface)] ${resizeCornerClass}`}
        >
          <span
            className={`block w-2.5 h-2.5 border-b-2 border-current ${
              isDesktop && bubbleSide === 'left' ? 'border-l-2' : 'border-r-2'
            }`}
          />
        </button>
      </div>
    );
  }

  // Large Portrait 9:16 Card (strictly <= 1080x1920 source dimensions; footer sits BELOW video)
  return (
    <div className="w-full flex flex-col gap-3" data-avatar-mode="docked">
      <div
        style={{
          width: isNarrowScreen ? 'min(72vw, 240px, calc(54svh * 9 / 16))' : undefined,
        }}
        className={`mx-auto w-full flex flex-col overflow-hidden bg-[var(--kb-surface)] rounded-[6px] shadow-[var(--kb-shadow)] transition-all duration-200 ${borderStyle} ${
          isNarrowScreen ? '' : 'sm:max-w-[240px] lg:max-w-none'
        }`}
      >
        <div
          style={{
            maxWidth: `${SOURCE_WIDTH}px`,
            maxHeight: `min(68vh, ${SOURCE_HEIGHT}px)`,
          }}
          className="relative w-full aspect-[9/16] overflow-hidden bg-[var(--kb-surface-alt)]"
        >
          {videoSurface}

          {/* Minimize to bubble button when expanded over form/scroll */}
          {shouldAutoCompact && (
            <button
              type="button"
              onClick={() => setUserExpandedOverride(false)}
              aria-label={t(language, 'minimizeAvatar')}
              className="absolute top-2.5 right-2.5 z-30 min-h-[40px] min-w-[40px] px-2 rounded-[6px] bg-[var(--kb-surface)]/95 border border-[var(--kb-border)] text-[var(--kb-text)] inline-flex items-center justify-center gap-1 text-xs font-bold"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          )}

          {isPointing && !currentClipFailed && (
            <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-sm font-semibold whitespace-nowrap">
              {currentDisplayedClip === 'point_left' && <ArrowLeft className="w-4 h-4" />}
              {currentDisplayedClip === 'point_right' && <ArrowRight className="w-4 h-4" />}
              {currentDisplayedClip === 'point_down' && <ArrowDown className="w-4 h-4" />}
              <span>
                {pointingDirection === 'left' && !isNarrowScreen
                  ? t(language, 'avatarFieldLeft')
                  : pointingDirection === 'right' && !isNarrowScreen
                    ? t(language, 'avatarFieldRight')
                    : t(language, 'avatarLookBelow')}
              </span>
            </div>
          )}

          {(isSpeaking || currentDisplayedClip === 'listen') && !currentClipFailed && (
            <div className="absolute top-2.5 left-2.5 z-20 flex items-end gap-1 px-2 py-1.5 rounded-[6px] bg-[var(--kb-surface)] border border-[var(--kb-border)]">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-[2px]"
                  style={{
                    height: '14px',
                    backgroundColor:
                      currentDisplayedClip === 'listen' ? 'var(--kb-accent)' : 'var(--kb-primary)',
                    animation: `km-sound-bar 0.7s ease-in-out ${idx * 0.12}s infinite`,
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Solid footer strip placed BELOW video so it never covers Avni's face or hands */}
        <div className="bg-[var(--kb-surface)] border-t border-[var(--kb-border)] px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0 text-start">
            <p className="text-sm font-bold text-[var(--kb-text)] leading-tight truncate">
              {t(language, 'agentName')}
            </p>
            <p className="text-xs text-[var(--kb-text-muted)] leading-tight truncate">
              {isSpeaking ? t(language, 'avatarSpeaking') : t(language, STATE_LABEL_KEYS[currentDisplayedClip])}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? t(language, 'unmute') : t(language, 'mute')}
            className="min-h-[48px] px-3 rounded-[6px] bg-[var(--kb-surface-alt)] border border-[var(--kb-border)] text-[var(--kb-text)] inline-flex items-center gap-1.5 text-sm font-semibold shrink-0 hover:border-[var(--kb-primary)] transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? t(language, 'unmute') : t(language, 'mute')}</span>
          </button>
        </div>
      </div>

      {/* Latest reply slip with Sunao replay (uses reply's own RTL/LTR dir!) */}
      {lastReplyText && (
        <div className="kb-slip-info p-3.5 text-start" dir={replyDir}>
          <p className="text-base leading-relaxed text-[var(--kb-text)]">{lastReplyText}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2" dir={getLanguageDir(language)}>
            {onReplayLast && (
              <button
                type="button"
                onClick={onReplayLast}
                className="inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-primary)] bg-[var(--kb-info-bg)] text-[var(--kb-primary)] text-base font-semibold hover:bg-[var(--kb-primary)] hover:text-[var(--kb-primary-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t(language, 'sunao')}</span>
              </button>
            )}
            {speechNotice && (
              <span className="text-sm text-[var(--kb-text-muted)]">{speechNotice}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
