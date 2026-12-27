import { useState } from 'react';
import { Film, Copy, Check, RefreshCw, Share2 } from 'lucide-react';

export const GOOGLE_FLOW_DEMO_PROMPT =
  'Create a calm, practical 45-second overview video (16:9, 720p) of "Kisan Mitra" featuring the warm farm advisor "Avni". ' +
  'Visual style: warm cream paper ledger aesthetic (#F3EEE1) with deep teal (#0F5E63) and harvest amber (#E5A11B) accents, set on sunny Indian farmland. ' +
  'Scene 1: An Indian farmer holds a smartphone in a lush tomato field and taps the mic to ask Avni a question in Hindi. ' +
  'Scene 2: Quick close-up of scanning a tomato leaf with Crop Check and recording a short live Daily Snap video showing the leaf underside. ' +
  'Scene 3: A field timeline showing improving crop health across dates with a simple streak badge and stars. ' +
  'Scene 4: A rain and wind forecast check before spraying with protective mask and gloves reminder, then sharing a photo with a local agriculture officer. ' +
  'Scene 5: A tiny ESP32 text display beside a farmer showing a short plain-text weather alert. Warm, realistic, trustworthy tone, no flashy neon effects.';

const DEMO_VIDEO_URL = '/demo-video/overview.mp4';

export function DemoOverviewVideo() {
  const [videoMissing, setVideoMissing] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_FLOW_DEMO_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleCopyLink = async () => {
    try {
      const url = typeof window !== 'undefined' ? `${window.location.origin}/demo` : '/demo';
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore copy failure
    }
  };

  const handleRetryVideo = () => {
    setVideoMissing(false);
    setReloadNonce((n) => n + 1);
  };

  return (
    <section className="kb-card p-4 sm:p-5 space-y-3 text-left border-l-4 border-l-[var(--kb-primary)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Film className="w-5 h-5 text-[var(--kb-primary)] shrink-0" />
          <h2 className="text-xl text-[var(--kb-text)]">App overview video (Demo)</h2>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className="min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center gap-1.5"
        >
          {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          <span>{copiedLink ? 'Link copied' : 'Copy /demo link'}</span>
        </button>
      </div>

      {!videoMissing ? (
        <div className="space-y-2">
          <div className="rounded-[6px] overflow-hidden border border-[var(--kb-border)] bg-black aspect-video">
            <video
              key={reloadNonce}
              src={`${DEMO_VIDEO_URL}${reloadNonce > 0 ? `?v=${reloadNonce}` : ''}`}
              controls
              playsInline
              preload="metadata"
              onError={() => setVideoMissing(true)}
              className="w-full h-full object-contain"
            />
          </div>
          <p className="text-sm text-[var(--kb-text-muted)]">
            Quick walkthrough of Avni, Crop Check, Live Daily Snap, streaks, field health timelines, officer alerts, spray safety checks, and Avni Device.
          </p>
        </div>
      ) : (
        <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-4 space-y-3">
          <div className="space-y-1">
            <p className="text-base font-bold text-[var(--kb-text)]">
              Add your Google Flow overview video to show it here
            </p>
            <p className="text-sm text-[var(--kb-text-muted)]">
              Generate the video in Google Flow using the prompt below, export as 720p MP4 (to keep disk usage well under 250 MB), and save it at{' '}
              <code className="font-mono text-xs bg-[var(--kb-surface)] border border-[var(--kb-border)] px-1.5 py-0.5 rounded-[4px] text-[var(--kb-text)]">
                public/demo/overview.mp4
              </code>
              .
            </p>
          </div>

          <div className="bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded-[6px] p-3 text-sm text-[var(--kb-text)] leading-relaxed">
            {GOOGLE_FLOW_DEMO_PROMPT}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-sm font-bold inline-flex items-center gap-2"
            >
              {copiedPrompt ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedPrompt ? 'Prompt copied' : 'Copy Google Flow prompt'}</span>
            </button>
            <button
              type="button"
              onClick={handleRetryVideo}
              className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-sm font-semibold inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Check for video</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
