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

const LOOPING_CLIPS = new Set<AvatarState>(['idle', 'listen', 'think', 'talk_1', 'talk_2']);
const IMMEDIATE_INTERRUPT_CLIPS = new Set<AvatarState>([
  'alert',
  'listen',
  'concerned',
  'bye',
  'talk_1',
  'talk_2',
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

function clampBubblePos(x: number, y: number, w: number, h: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 16, y: 80 };
  const margin = 12;
  const maxX = Math.max(margin, window.innerWidth - w - margin);
  const maxY = Math.max(72, window.innerHeight - h - 76); // keep clear of header & bottom nav
  return {
    x: Math.min(maxX, Math.max(margin, x)),
    y: Math.min(maxY, Math.max(72, y)),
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

/**
 * Unaltered 1080p MP4 Avatar Stage with:
 * - Two stacked <video> elements (double-buffered) with 250ms crossfade ONLY after first frame paints
 * - Gesture-end switching, immediate interrupts for alerts / mic input / speaking
 * - Dynamic large portrait card <-> draggable obstacle-avoiding floating bubble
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

  // Draggable floating bubble coordinates (exact 9:16 video + footer strip below)
  const bubbleSize = isNarrowScreen ? 84 : 104;
  const bubbleHeight = Math.round((bubbleSize * 16) / 9) + 28;
  const [bubblePos, setBubblePos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 84 };
    const isRtl = getLanguageDir(language) === 'rtl';
    return clampBubblePos(isRtl ? 14 : window.innerWidth - bubbleSize - 14, 78, bubbleSize, bubbleHeight);
  });
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const shouldAutoCompact =
    isKeyboardOpen || isFormFocused || isScrolledCompact || forceCompactForForm;
  const isBubbleMode = shouldAutoCompact && !userExpandedOverride;

  useEffect(() => {
    onBubbleModeChange?.(isBubbleMode);
  }, [isBubbleMode, onBubbleModeChange]);

  // Reset manual expand override when user scrolls back to top and leaves form
  useEffect(() => {
    if (!shouldAutoCompact) {
      setUserExpandedOverride(false);
    }
  }, [shouldAutoCompact]);

  // Deterministic effective clip: loop talk_1 / talk_2 ONLY while audio plays
  const desiredClip: AvatarState = useMemo(() => {
    if (isSpeaking) return talkFrame;
    if (state === 'point_left' || state === 'point_right' || state === 'point_down') {
      if (isBubbleMode) return 'ask'; // highlight field directly in bubble mode instead of pointing
      return isNarrowScreen ? 'point_down' : state;
    }
    if (state === 'talk_1' || state === 'talk_2') {
      return 'idle';
    }
    return state;
  }, [isSpeaking, isNarrowScreen, isBubbleMode, state, talkFrame]);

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

  // Monitor viewport keyboard, form focus, and scroll to switch smoothly into bubble mode
  useEffect(() => {
    const checkViewport = () => {
      if (window.visualViewport) {
        const diff = window.innerHeight - window.visualViewport.height;
        setIsKeyboardOpen(window.innerWidth < 1024 && diff > 140);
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
      }
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          setIsFormFocused(false);
        }
        checkViewport();
      }, 160);
    };

    window.visualViewport?.addEventListener('resize', checkViewport);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      window.visualViewport?.removeEventListener('resize', checkViewport);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  // Smart obstacle avoidance so floating bubble NEVER covers active field or focused button
  useEffect(() => {
    if (!isBubbleMode) return;
    const avoidActiveElement = () => {
      const target =
        (document.querySelector('[data-active-field="true"]') as HTMLElement | null) ||
        (document.activeElement as HTMLElement | null);
      if (!target || target === document.body) return;
      const rect = target.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      setBubblePos((prev) => {
        const bRect = {
          left: prev.x,
          top: prev.y,
          right: prev.x + bubbleSize,
          bottom: prev.y + bubbleHeight,
        };
        if (!rectsOverlap(bRect, rect, 14)) return prev;

        // Candidate safe corners (try opposite horizontal side first, then bottom-right / bottom-left)
        const candidates = [
          clampBubblePos(window.innerWidth - bubbleSize - 14, 78, bubbleSize, bubbleHeight),
          clampBubblePos(14, 78, bubbleSize, bubbleHeight),
          clampBubblePos(window.innerWidth - bubbleSize - 14, window.innerHeight - bubbleHeight - 84, bubbleSize, bubbleHeight),
          clampBubblePos(14, window.innerHeight - bubbleHeight - 84, bubbleSize, bubbleHeight),
        ];
        const safe = candidates.find(
          (c) =>
            !rectsOverlap(
              { left: c.x, top: c.y, right: c.x + bubbleSize, bottom: c.y + bubbleHeight },
              rect,
              14
            )
        );
        return safe ?? prev;
      });
    };

    avoidActiveElement();
    window.addEventListener('resize', avoidActiveElement);
    window.addEventListener('focusin', avoidActiveElement);
    return () => {
      window.removeEventListener('resize', avoidActiveElement);
      window.removeEventListener('focusin', avoidActiveElement);
    };
  }, [isBubbleMode, bubbleSize, bubbleHeight]);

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

  // Pointer drag handlers for floating bubble
  const onBubblePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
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
    if (Math.hypot(dx, dy) > 6) drag.moved = true;
    if (drag.moved) {
      setBubblePos(clampBubblePos(drag.originX + dx, drag.originY + dy, bubbleSize, bubbleHeight));
    }
  };

  const onBubblePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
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
            className="absolute inset-0 w-full h-full object-cover object-top pointer-events-none select-none"
          />
        );
      })}
    </>
  );

  // Draggable Floating Bubble mode (while filling forms or scrolling)
  if (isBubbleMode) {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={t(language, 'tapToExpand')}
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
          width: `${bubbleSize}px`,
          height: `${bubbleHeight}px`,
          touchAction: 'none',
          transition: dragStateRef.current?.moved ? 'none' : 'left 220ms ease, top 220ms ease',
        }}
        className={`fixed z-40 flex flex-col rounded-[6px] overflow-hidden bg-[var(--kb-surface)] shadow-[var(--kb-shadow)] cursor-grab active:cursor-grabbing ${borderStyle}`}
      >
        <div className="relative w-full aspect-[9/16] shrink-0 overflow-hidden bg-[var(--kb-surface-alt)]">
          {videoSurface}
        </div>
        <div className="shrink-0 h-[28px] bg-[var(--kb-surface)] border-t border-[var(--kb-border)] px-1.5 flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-[var(--kb-text)] truncate">
            {isSpeaking ? t(language, 'avatarSpeaking') : t(language, STATE_LABEL_KEYS[currentDisplayedClip])}
          </span>
          <Maximize2 className="w-3.5 h-3.5 text-[var(--kb-primary)] shrink-0" />
        </div>
      </div>
    );
  }

  // Large Portrait 9:16 Card (strictly <= 1080x1920 source dimensions; footer sits BELOW video)
  return (
    <div className="w-full flex flex-col gap-3">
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
