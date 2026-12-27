import { useRef, useState } from 'react';
import { ArrowRight, Globe, Mic, MicOff, Loader2, Check } from 'lucide-react';
import { LANGUAGE_OPTIONS, t } from '../i18n/translations.ts';
import {
  getLanguageDir,
  getLanguageMeta,
  isSupportedLanguage,
  type LanguageDetectionResult,
} from '../shared/languages.ts';
import type { LanguageCode } from '../shared/types.ts';
import type { ThemeMode } from '../lib/useTheme.ts';
import { blobToBase64 } from '../lib/voiceManager.ts';
import { ThemeToggle } from './ThemeToggle.tsx';

interface LanguageSelectorProps {
  selected: LanguageCode;
  onSelect: (lang: LanguageCode) => void;
  onContinue: () => void;
  isModal?: boolean;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export function LanguageSelector({
  selected,
  onSelect,
  onContinue,
  isModal = false,
  theme,
  onToggleTheme,
}: LanguageSelectorProps) {
  const [greetFailed, setGreetFailed] = useState(false);
  const [recording, setRecording] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectMsg, setDetectMsg] = useState('');
  const [detectedCandidate, setDetectedCandidate] = useState<LanguageCode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const dir = getLanguageDir(selected);

  const startDetectRecording = async () => {
    setDetectMsg('');
    setDetectedCandidate(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setDetectMsg('Microphone is not supported on this browser. Please select your language below.');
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
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: preferredMime });
        if (blob.size < 400) {
          setDetectMsg(t(selected, 'detectionUncertain'));
          return;
        }
        setDetecting(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const resp = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: preferredMime,
              language: selected,
              addressTerm: 'kisan_ji',
              signupHelper: true,
              detectOnly: true,
            }),
          });
          const data = (await resp.json()) as {
            transcript?: string;
            languageDetection?: LanguageDetectionResult;
            error?: string;
          };
          if (!resp.ok) {
            setDetectMsg(data.error || t(selected, 'detectionUncertain'));
            return;
          }
          const det = data.languageDetection;
          if (!det || det.detectedLanguage === 'unknown' || det.confidence === 'low' || !isSupportedLanguage(det.detectedLanguage)) {
            setDetectMsg(t(selected, 'detectionUncertain'));
            return;
          }
          setDetectedCandidate(det.detectedLanguage);
          setDetectMsg('');
        } catch {
          setDetectMsg('Could not reach the server to detect language. Please pick from the list below.');
        } finally {
          setDetecting(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setDetectMsg('Microphone permission denied. Please choose your language from the list.');
    }
  };

  const stopDetectRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const candidateMeta = detectedCandidate ? getLanguageMeta(detectedCandidate) : null;

  return (
    <div
      dir={dir}
      className={
        isModal
          ? 'kb-card p-6 max-w-xl w-full text-start max-h-[90vh] overflow-y-auto'
          : 'min-h-screen bg-[var(--kb-bg)] text-[var(--kb-text)] flex flex-col justify-center items-center p-5'
      }
    >
      <div className={isModal ? 'w-full' : 'w-full max-w-2xl space-y-5'}>
        {!isModal && (
          <div className="flex items-start justify-between gap-4 border-b border-[var(--kb-border)] pb-4">
            <div className="flex items-center gap-4">
              <div className="w-20 aspect-[9/16] max-h-32 rounded-[6px] overflow-hidden border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] shrink-0 flex items-center justify-center">
                {greetFailed ? (
                  <p className="text-xs font-semibold text-[var(--kb-alert)] bg-[var(--kb-alert-bg)] w-full h-full flex items-center justify-center text-left p-2 break-all">
                    Failed to load /avatar/greet.mp4
                  </p>
                ) : (
                  <video
                    src="/avatar/greet.mp4"
                    muted
                    autoPlay
                    loop
                    playsInline
                    preload="auto"
                    onError={() => setGreetFailed(true)}
                    style={{ maxWidth: '1080px', maxHeight: '1920px' }}
                    className="w-full h-full object-cover object-top"
                  />
                )}
              </div>
              <div className="text-start">
                <h1 className="text-3xl text-[var(--kb-primary)] leading-tight">Avni</h1>
                <p className="text-base text-[var(--kb-text-muted)] mt-0.5">{t(selected, 'chooseLanguage')}</p>
              </div>
            </div>
            {theme && onToggleTheme && <ThemeToggle language={selected} theme={theme} onToggle={onToggleTheme} />}
          </div>
        )}

        <div className={isModal ? '' : 'kb-card p-5 sm:p-6 text-start space-y-4'}>
          <div>
            <div className="flex items-center gap-2 mb-1 text-[var(--kb-text)]">
              <Globe className="w-5 h-5 text-[var(--kb-primary)] shrink-0" />
              <h2 className="text-2xl leading-tight">{t(selected, 'chooseLanguage')}</h2>
            </div>
            <p className="text-base text-[var(--kb-text-muted)]">{t(selected, 'chooseLanguageSub')}</p>
          </div>

          {/* First-use spoken language detection */}
          <div className="kb-slip-info p-3.5 space-y-3">
            <button
              type="button"
              onClick={recording ? stopDetectRecording : startDetectRecording}
              disabled={detecting}
              className={`w-full min-h-[50px] px-4 rounded-[6px] font-bold text-base inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                recording
                  ? 'bg-[var(--kb-alert)] text-[var(--kb-alert-ink)]'
                  : 'bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)]'
              }`}
            >
              {detecting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : recording ? (
                <MicOff className="w-5 h-5" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
              <span>
                {detecting
                  ? t(selected, 'detectingLanguage')
                  : recording
                    ? t(selected, 'micStop')
                    : t(selected, 'detectLanguageBtn')}
              </span>
            </button>

            {detectedCandidate && candidateMeta && (
              <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3.5 space-y-3" dir={candidateMeta.dir}>
                <p className="text-base font-bold text-[var(--kb-text)]">
                  {t(detectedCandidate, 'confirmDetectedLang').replace(
                    '{lang}',
                    `${candidateMeta.nativeName} (${candidateMeta.englishName})`
                  )}
                </p>
                <div className="flex flex-wrap gap-2" dir={dir}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(detectedCandidate);
                      setDetectedCandidate(null);
                    }}
                    className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] text-base font-bold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>{t(selected, 'yesSaveLang')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetectedCandidate(null)}
                    className="min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-base font-semibold"
                  >
                    {t(selected, 'chooseAnotherLang')}
                  </button>
                </div>
              </div>
            )}

            {detectMsg && (
              <p className="text-sm font-medium text-[var(--kb-text-muted)]">{detectMsg}</p>
            )}
          </div>

          <div className="max-h-[46vh] overflow-y-auto divide-y divide-[var(--kb-border)] border border-[var(--kb-border)] rounded-[6px]">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = selected === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onSelect(opt.code)}
                  dir={opt.dir}
                  className={`w-full min-h-[54px] px-4 py-2.5 text-start flex items-center justify-between gap-3 transition-colors ${
                    active
                      ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)]'
                      : 'bg-[var(--kb-surface)] text-[var(--kb-text)] hover:bg-[var(--kb-surface-alt)]'
                  }`}
                >
                  <div>
                    <div className="text-lg font-bold leading-tight">{opt.nativeName}</div>
                    <div className={`text-sm ${active ? 'opacity-90' : 'text-[var(--kb-text-muted)]'}`}>
                      {opt.englishName}
                      {opt.beta ? ` · ${t(selected, 'beta')}` : ''}
                    </div>
                  </div>
                  <span className="text-sm font-semibold shrink-0">
                    {active ? 'Selected' : 'Select'}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onContinue}
            className="mt-4 w-full min-h-[52px] rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] text-base font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <span>{t(selected, 'continue')}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
