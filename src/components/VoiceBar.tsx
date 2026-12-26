import { useRef, useState } from 'react';
import { Mic, MicOff, Send, HeartHandshake, Phone, ShieldAlert, Loader2 } from 'lucide-react';
import type { AddressTerm, LanguageCode, SafetyEvaluation } from '../shared/types.ts';
import { t } from '../i18n/translations.ts';
import { blobToBase64 } from '../lib/voiceManager.ts';
import { aiFetch } from '../lib/authFetch.ts';

interface VoiceBarProps {
  language: LanguageCode;
  addressTerm: AddressTerm;
  activeFormFields?: string[];
  value: string;
  onChange: (val: string) => void;
  onSubmitText: (text: string) => void;
  onFieldsExtracted?: (fields: Record<string, string>, clarification: string, intent: string) => void;
  onListeningChange?: (listening: boolean) => void;
  onThinkingChange?: (thinking: boolean) => void;
  disabled?: boolean;
  placeholder?: string;
  farmerUid?: string;
  signupHelper?: boolean;
  safetyBanner?: SafetyEvaluation | null;
  onClearSafetyBanner?: () => void;
}

export function VoiceBar({
  language,
  addressTerm,
  activeFormFields,
  value,
  onChange,
  onSubmitText,
  onFieldsExtracted,
  onListeningChange,
  onThinkingChange,
  disabled = false,
  placeholder,
  signupHelper = false,
  safetyBanner,
  onClearSafetyBanner,
}: VoiceBarProps) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    setErrorMsg('');
    if (disabled) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Microphone recording is not supported on this browser. Please type instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: preferredMime });
        if (blob.size < 400) {
          setErrorMsg('Recording was too short. Please speak clearly and try again.');
          onListeningChange?.(false);
          return;
        }

        setTranscribing(true);
        onListeningChange?.(false);
        onThinkingChange?.(true);
        try {
          const base64 = await blobToBase64(blob);
          const resp = await aiFetch('/api/ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: preferredMime,
              language,
              addressTerm,
              activeFormFields,
              ...(signupHelper ? { signupHelper: true } : {}),
            }),
          });
          const data = (await resp.json()) as {
            transcript?: string;
            intent?: string;
            extractedFields?: Record<string, string>;
            clarificationNeeded?: string;
            safety?: SafetyEvaluation;
            error?: string;
          };

          if (data.safety && !data.safety.allowed) {
            setErrorMsg(data.safety.replyMessage || 'Message blocked.');
            onChange('');
            onFieldsExtracted?.({}, data.safety.replyMessage || '', data.safety.category);
            return;
          }

          if (!resp.ok || data.error) {
            setErrorMsg(data.error || 'Could not transcribe audio. Please type or retry.');
            return;
          }

          const transcript = (data.transcript || '').trim();
          if (transcript) {
            onChange(transcript);
            if (onFieldsExtracted) {
              onFieldsExtracted(data.extractedFields || {}, data.clarificationNeeded || '', data.intent || 'general');
            }
          } else {
            setErrorMsg('I could not hear words clearly. Please try again or type.');
          }
        } catch {
          setErrorMsg('Network error while sending audio. You can type below while offline.');
        } finally {
          setTranscribing(false);
          onThinkingChange?.(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      onListeningChange?.(true);
    } catch {
      setErrorMsg('Microphone permission denied. You can allow mic access or type instead.');
      onListeningChange?.(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleSend = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled || transcribing) return;
    setErrorMsg('');
    onSubmitText(trimmed);
  };

  return (
    <div className="space-y-2.5 text-left">
      {/* Self-harm compassionate care slip (Tele-MANAS 14416 & 112) */}
      {safetyBanner?.category === 'self_harm' && (
        <div className="kb-slip-info p-4">
          <div className="flex items-start gap-3">
            <HeartHandshake className="w-6 h-6 text-[var(--kb-primary)] shrink-0 mt-0.5" />
            <div className="space-y-2.5 flex-1">
              <p className="text-base font-medium leading-relaxed text-[var(--kb-text)]">
                {safetyBanner.replyMessage}
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href="tel:14416"
                  className="inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-base font-semibold"
                >
                  <Phone className="w-4 h-4" />
                  <span>Tele-MANAS 14416</span>
                </a>
                <a
                  href="tel:112"
                  className="inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-accent)] text-[var(--kb-accent-ink)] text-base font-semibold"
                >
                  <Phone className="w-4 h-4" />
                  <span>Emergency 112</span>
                </a>
              </div>
              {onClearSafetyBanner && (
                <button
                  type="button"
                  onClick={onClearSafetyBanner}
                  className="min-h-[48px] px-2 text-sm font-semibold text-[var(--kb-primary)] underline"
                >
                  {t(language, 'close')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Polite refusal / cooldown stamped slip */}
      {safetyBanner && safetyBanner.category !== 'safe' && safetyBanner.category !== 'self_harm' && (
        <div className="kb-slip-action p-3.5 flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-[var(--kb-alert)] shrink-0 mt-0.5" />
          <div className="flex-1 text-base font-medium leading-relaxed text-[var(--kb-text)]">
            {safetyBanner.replyMessage}
          </div>
          {onClearSafetyBanner && (
            <button
              type="button"
              onClick={onClearSafetyBanner}
              className="min-h-[48px] px-2 text-sm font-semibold text-[var(--kb-primary)] underline shrink-0"
            >
              {t(language, 'close')}
            </button>
          )}
        </div>
      )}

      {/* Prominent mic + editable transcript composer */}
      <div className="kb-card p-3 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={disabled || transcribing}
          className={`shrink-0 min-h-[54px] px-5 rounded-[6px] flex items-center justify-center gap-2 text-base font-bold transition-colors disabled:opacity-50 ${
            recording
              ? 'bg-[var(--kb-alert)] text-[var(--kb-alert-ink)]'
              : 'bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)]'
          }`}
        >
          {transcribing ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : recording ? (
            <MicOff className="w-5 h-5" />
          ) : (
            <Mic className="w-5 h-5" />
          )}
          <span>{recording ? t(language, 'micStop') : t(language, 'micStart')}</span>
        </button>

        <textarea
          value={value}
          dir="auto"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          rows={1}
          disabled={disabled}
          placeholder={placeholder || t(language, 'askAnythingPlaceholder')}
          className="flex-1 min-h-[54px] max-h-32 resize-none bg-[var(--kb-bg)] rounded-[6px] px-3.5 py-3 text-base text-[var(--kb-text)] border border-[var(--kb-border)] focus:border-[var(--kb-primary)] outline-none"
        />

        <button
          type="button"
          onClick={handleSend}
          disabled={disabled || transcribing || !value.trim()}
          className="shrink-0 min-h-[54px] px-5 rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] text-base font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45"
        >
          <Send className="w-4 h-4" />
          <span>{t(language, 'send')}</span>
        </button>
      </div>

      {recording && (
        <p className="text-sm font-semibold text-[var(--kb-alert)]">
          Listening… tap {t(language, 'micStop')} when you finish speaking.
        </p>
      )}
      {errorMsg && (
        <p className="kb-slip-alert p-3 text-base font-medium text-[var(--kb-text)]">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
