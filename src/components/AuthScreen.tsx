import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Volume2,
  ShieldCheck,
  Check,
  AlertCircle,
  Globe,
  Loader2,
  Lock,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType, phoneToDemoEmail } from '../lib/firebase.ts';
import { BIGHA_TO_ACRE } from '../shared/distressConfig.ts';
import type { AddressTerm, AvatarState, BighaType, FarmerProfile, LandUnit, LanguageCode } from '../shared/types.ts';
import { t } from '../i18n/translations.ts';
import { ts } from '../i18n/spokenStrings.ts';
import { PointTarget } from './PointTarget.tsx';
import { VoiceBar } from './VoiceBar.tsx';

interface AuthScreenProps {
  language: LanguageCode;
  onOpenLanguage: () => void;
  onSignedIn: (profile: FarmerProfile) => void;
  onAvatarState: (state: AvatarState) => void;
  onSpeak: (text: string) => void;
  isNarrowScreen: boolean;
  isBubbleMode?: boolean;
  onEnterDemo?: () => void;
}

const CROP_CHOICES = ['wheat', 'rice', 'tomato', 'potato', 'cotton', 'mustard', 'maize', 'sugarcane'];

export function AuthScreen({
  language,
  onOpenLanguage,
  onSignedIn,
  onAvatarState,
  onSpeak,
  isNarrowScreen,
  isBubbleMode = false,
  onEnterDemo,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [pincode, setPincode] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [landArea, setLandArea] = useState('');
  const [landUnit, setLandUnit] = useState<LandUnit>('acre');
  const [bighaType, setBighaType] = useState<BighaType | ''>('');
  const [mainCrops, setMainCrops] = useState<string[]>(['wheat']);
  const [addressTerm, setAddressTerm] = useState<AddressTerm>('kisan_ji');
  const [officerConsent, setOfficerConsent] = useState(false);

  const [guidedField, setGuidedField] = useState<string | null>('phone');
  const [voiceDraft, setVoiceDraft] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);

  const toggleCrop = (crop: string) => {
    setMainCrops((prev) =>
      prev.includes(crop) ? prev.filter((c) => c !== crop) : [...prev, crop].slice(0, 10)
    );
  };

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const rawMsg = err instanceof Error ? err.message : String(err || '');

    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). Enable it to use phone + PIN demo login.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'This phone number is already registered. Please switch to Sign in.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Phone number or 6-digit PIN did not match. If you are new, switch to Create farmer profile.';
    }
    if (code === 'auth/weak-password') {
      return 'Please enter a valid 6-digit PIN.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many failed attempts. Please wait a minute and try again.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while reaching the sign-in service. Check your internet connection and retry.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This app domain is not authorized in Firebase Auth settings.';
    }
    if (code === 'auth/user-disabled') {
      return 'This account has been disabled.';
    }
    if (code === 'permission-denied' || /PERMISSION_DENIED|insufficient permissions/i.test(rawMsg)) {
      return 'Signed in, but could not access your farmer profile due to database permissions.';
    }
    if (code === 'unavailable' || /client is offline/i.test(rawMsg)) {
      return 'Could not reach your farmer profile database right now. Check your connection and retry.';
    }
    if (code) {
      return `Sign-in failed (${code}). Please check your details and retry.`;
    }
    return 'Sign-in could not be completed. Check your connection and retry.';
  };

  const handleLogin = async () => {
    setErrorMsg('');
    if (cleanPhone.length !== 10) {
      setErrorMsg('Please enter a 10-digit phone number.');
      setGuidedField('phone');
      onAvatarState('point_down');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg('Please type your 6-digit PIN (never spoken aloud).');
      setGuidedField('pin');
      onAvatarState('ask');
      return;
    }

    setBusy(true);
    onAvatarState('think');
    try {
      const email = phoneToDemoEmail(cleanPhone);
      const cred = await signInWithEmailAndPassword(auth, email, pin);
      const snap = await getDoc(doc(db, 'farmers', cred.user.uid));
      if (!snap.exists()) {
        // Recover cleanly when Auth account exists from an interrupted signup without a Firestore profile doc
        setMode('signup');
        setErrorMsg(
          'Your phone and PIN matched, but your farmer profile was not finished saving. Please complete the details below and tap Save & create profile.'
        );
        onAvatarState('ask');
        return;
      }
      onAvatarState('happy');
      onSignedIn(snap.data() as FarmerProfile);
    } catch (err) {
      console.error('Login error:', err);
      setErrorMsg(mapAuthError(err));
      onAvatarState('concerned');
    } finally {
      setBusy(false);
    }
  };

  const validateSignup = (): boolean => {
    if (cleanPhone.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit phone number.');
      setGuidedField('phone');
      onAvatarState('point_down');
      return false;
    }
    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg('Please type a 6-digit numeric PIN. Never speak your PIN aloud.');
      setGuidedField('pin');
      onAvatarState('ask');
      return false;
    }
    if (!name.trim()) {
      setErrorMsg('Please enter your name.');
      setGuidedField('name');
      onAvatarState('point_down');
      return false;
    }
    if (!village.trim() || !district.trim() || !stateName.trim()) {
      setErrorMsg('Please enter village, district, and state.');
      setGuidedField(!village.trim() ? 'village' : !district.trim() ? 'district' : 'stateName');
      onAvatarState('point_down');
      return false;
    }
    if (pincode.replace(/\D/g, '').length !== 6) {
      setErrorMsg('Please enter a 6-digit village PIN code.');
      setGuidedField('pincode');
      onAvatarState('point_down');
      return false;
    }
    const areaNum = Number(landArea);
    if (!Number.isFinite(areaNum) || areaNum <= 0) {
      setErrorMsg('Please enter your land area.');
      setGuidedField('landArea');
      onAvatarState('point_down');
      return false;
    }
    if (landUnit === 'bigha' && !bighaType) {
      setErrorMsg(ts(language, 'bighaUnitError'));
      setGuidedField('bighaType');
      onAvatarState('ask');
      onSpeak(t(language, 'bighaTypeLabel'));
      return false;
    }
    return true;
  };

  const handleOpenSignupConfirm = () => {
    setErrorMsg('');
    if (!validateSignup()) return;
    setConfirmOpen(true);
    const addrLabel =
      addressTerm === 'bhai'
        ? t(language, 'addressBhai')
        : addressTerm === 'behen'
          ? t(language, 'addressBehen')
          : t(language, 'addressKisanJi');
    const readback = ts(language, 'signupReadback', {
      name,
      village,
      district,
      state: stateName,
      area: landArea,
      unit: landUnit,
      address: addrLabel,
      consent: officerConsent ? ts(language, 'yesWord') : ts(language, 'noWord'),
    });
    onSpeak(readback);
    onAvatarState('ask');
  };

  const handleCreateAccount = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setErrorMsg('');
    onAvatarState('think');
    try {
      const email = phoneToDemoEmail(cleanPhone);
      // Reuse existing authenticated user if finishing an interrupted signup for the same phone number
      const uid =
        auth.currentUser?.email?.toLowerCase() === email.toLowerCase()
          ? auth.currentUser.uid
          : (await createUserWithEmailAndPassword(auth, email, pin)).user.uid;
      const now = new Date().toISOString();
      const profile: FarmerProfile = {
        uid,
        phone: cleanPhone,
        name: name.trim(),
        village: village.trim(),
        pincode: pincode.replace(/\D/g, '').slice(0, 6),
        district: district.trim(),
        state: stateName.trim(),
        landArea: Number(landArea),
        landUnit,
        bighaType: landUnit === 'bigha' ? bighaType : '',
        mainCrops: mainCrops.length > 0 ? mainCrops : ['wheat'],
        language,
        addressTerm,
        officerConsent,
        officerConsentAt: officerConsent ? now : '',
        replyCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      try {
        await setDoc(doc(db, 'farmers', uid), profile);
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, `farmers/${uid}`);
      }

      onAvatarState('happy');
      onSignedIn(profile);
    } catch (err) {
      console.error('Signup error:', err);
      setErrorMsg(mapAuthError(err));
      onAvatarState('concerned');
    } finally {
      setBusy(false);
    }
  };

  const applyExtractedFields = (fields: Record<string, string>, clarification: string) => {
    // NEVER allow voice to touch PIN
    let lastVoiceField: string | null = null;
    if (fields.phone) {
      setPhone(fields.phone.replace(/\D/g, '').slice(-10));
      lastVoiceField = 'phone';
    }
    if (fields.name) {
      setName(fields.name);
      lastVoiceField = 'name';
    }
    if (fields.village) {
      setVillage(fields.village);
      lastVoiceField = 'village';
    }
    if (fields.pincode) {
      setPincode(fields.pincode.replace(/\D/g, '').slice(0, 6));
      lastVoiceField = 'pincode';
    }
    if (fields.district) {
      setDistrict(fields.district);
      lastVoiceField = 'district';
    }
    if (fields.state) {
      setStateName(fields.state);
      lastVoiceField = 'stateName';
    }
    if (fields.landArea) {
      setLandArea(fields.landArea.replace(/[^\d.]/g, ''));
      lastVoiceField = 'landArea';
    }
    if (fields.landUnit) {
      const lu = fields.landUnit.toLowerCase();
      if (lu.includes('hectare') || lu.includes('हेक्टेयर')) setLandUnit('hectare');
      else if (lu.includes('bigha') || lu.includes('बीघा') || lu.includes('ਬਿੱਘਾ')) setLandUnit('bigha');
      else if (lu.includes('acre') || lu.includes('एकड़') || lu.includes('ਏਕੜ')) setLandUnit('acre');
      lastVoiceField = 'landUnit';
    }
    if (fields.addressTerm) {
      const at = fields.addressTerm.toLowerCase();
      if (at.includes('bhai') || at.includes('भाई') || at.includes('ਭਰਾ')) setAddressTerm('bhai');
      else if (at.includes('behen') || at.includes('बहन') || at.includes('दीदी') || at.includes('ਭੈਣ')) setAddressTerm('behen');
      else if (at.includes('kisan') || at.includes('किसान') || at.includes('ਕਿਸਾਨ')) setAddressTerm('kisan_ji');
      lastVoiceField = 'addressTerm';
    }

    if (lastVoiceField) {
      setGuidedField(lastVoiceField);
      window.dispatchEvent(
        new CustomEvent('avni:field-focus', {
          detail: { field: lastVoiceField, source: 'voice', nonce: Date.now() },
        })
      );
    }

    if (clarification) {
      setErrorMsg(clarification);
      onAvatarState('ask');
      onSpeak(clarification);
    } else if (Object.keys(fields).length > 0) {
      onAvatarState('happy');
    }
  };

  const handleVoiceSubmit = (text: string) => {
    setVoiceDraft('');
    if (/\bpin\b/i.test(text) && /\d{4,6}/.test(text)) {
      const msg = t(language, 'pinHint');
      setErrorMsg(msg);
      onSpeak(msg);
      return;
    }
    if (mode === 'login' && cleanPhone.length < 10) {
      const digits = text.replace(/\D/g, '').slice(-10);
      if (digits.length >= 10) setPhone(digits);
    }
  };

  const pointDir = isNarrowScreen ? 'down' : 'left';

  return (
    <div className="space-y-4 text-left">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kb-border)] pb-3">
        <div>
          <span className="text-sm font-semibold text-[var(--kb-text-muted)] uppercase tracking-wide">
            {t(language, 'demoLoginBadge')}
          </span>
          <h2 className="text-2xl sm:text-3xl text-[var(--kb-primary)] leading-tight mt-0.5">
            {mode === 'login' ? t(language, 'loginTitle') : t(language, 'signupTitle')}
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenLanguage}
          className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-surface)] border border-[var(--kb-border)] text-[var(--kb-text)] text-base font-semibold inline-flex items-center gap-2 hover:border-[var(--kb-primary)] transition-colors"
        >
          <Globe className="w-5 h-5 text-[var(--kb-primary)]" />
          <span>Language</span>
        </button>
      </div>

      {/* Mode toggle tabs */}
      <div className="grid grid-cols-2 border border-[var(--kb-border)] rounded-[6px] overflow-hidden bg-[var(--kb-surface-alt)]">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setErrorMsg('');
          }}
          className={`min-h-[48px] text-base font-bold transition-colors border-r border-[var(--kb-border)] ${
            mode === 'login'
              ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)]'
              : 'text-[var(--kb-text)] hover:bg-[var(--kb-surface)]'
          }`}
        >
          {t(language, 'signInBtn')}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setErrorMsg('');
          }}
          className={`min-h-[48px] text-base font-bold transition-colors ${
            mode === 'signup'
              ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)]'
              : 'text-[var(--kb-text)] hover:bg-[var(--kb-surface)]'
          }`}
        >
          {t(language, 'signupTitle')}
        </button>
      </div>

      {/* Voice bar (fills any non-PIN field via limited signup helper!) */}
      <VoiceBar
        language={language}
        addressTerm={addressTerm}
        signupHelper
        activeFormFields={
          mode === 'login'
            ? ['phone']
            : ['phone', 'name', 'village', 'pincode', 'district', 'state', 'landArea', 'landUnit', 'addressTerm']
        }
        value={voiceDraft}
        onChange={setVoiceDraft}
        onSubmitText={handleVoiceSubmit}
        onFieldsExtracted={(fields, clarification) => applyExtractedFields(fields, clarification)}
        onListeningChange={(listening) => onAvatarState(listening ? 'listen' : 'idle')}
        onThinkingChange={(thinking) => onAvatarState(thinking ? 'think' : 'idle')}
        placeholder="Tap mic to speak your name, village, phone, or land…"
      />

      <div data-form-boundary="true" className="space-y-4">
      {errorMsg && (
        <div className="kb-slip-alert p-4 text-base font-medium text-[var(--kb-alert)] flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main form */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          if (mode === 'login') void handleLogin();
          else handleOpenSignupConfirm();
        }}
        className="kb-card p-5 space-y-4"
      >
        <PointTarget hideArrows={isBubbleMode} active={guidedField === 'phone'} direction={pointDir} label="Enter or speak phone number">
          <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
            {t(language, 'phoneLabel')}
          </label>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={phone}
            onFocus={() => setGuidedField('phone')}
            onChange={(e) => {
              const raw = e.target.value.replace(/\D/g, '');
              const normalized =
                raw.length > 10 && (raw.startsWith('91') || raw.startsWith('0'))
                  ? raw.slice(-10)
                  : raw.slice(0, 10);
              setPhone(normalized);
            }}
            placeholder="9876543210"
            className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-lg font-semibold tabular-nums text-[var(--kb-text)]"
          />
        </PointTarget>

        <PointTarget hideArrows={isBubbleMode} active={guidedField === 'pin'} direction={pointDir} label="Type PIN only">
          <label className="flex items-center gap-2 text-base font-bold text-[var(--kb-text)] mb-1">
            <Lock className="w-4 h-4 text-[var(--kb-primary)]" />
            <span>{t(language, 'pinLabel')}</span>
          </label>
          <input
            type="password"
            inputMode="numeric"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            maxLength={6}
            value={pin}
            onFocus={() => setGuidedField('pin')}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••••"
            className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-lg tracking-[0.4em] font-bold tabular-nums text-[var(--kb-text)]"
          />
          <p className="text-sm text-[var(--kb-text-muted)] mt-1">{t(language, 'pinHint')}</p>
        </PointTarget>

        {mode === 'signup' && (
          <>
            <div className="border-t border-[var(--kb-border)] pt-4 space-y-4">
              <PointTarget hideArrows={isBubbleMode} active={guidedField === 'name'} direction={pointDir}>
                <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                  {t(language, 'nameLabel')}
                </label>
                <input
                  type="text"
                  value={name}
                  onFocus={() => setGuidedField('name')}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
                />
              </PointTarget>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PointTarget hideArrows={isBubbleMode} active={guidedField === 'village'} direction={pointDir}>
                  <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                    {t(language, 'villageLabel')}
                  </label>
                  <input
                    type="text"
                    value={village}
                    onFocus={() => setGuidedField('village')}
                    onChange={(e) => setVillage(e.target.value)}
                    className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
                  />
                </PointTarget>

                <PointTarget hideArrows={isBubbleMode} active={guidedField === 'pincode'} direction={pointDir}>
                  <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                    {t(language, 'pincodeLabel')}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onFocus={() => setGuidedField('pincode')}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="141001"
                    className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base tabular-nums text-[var(--kb-text)]"
                  />
                </PointTarget>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PointTarget hideArrows={isBubbleMode} active={guidedField === 'district'} direction={pointDir}>
                  <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                    {t(language, 'districtLabel')}
                  </label>
                  <input
                    type="text"
                    value={district}
                    onFocus={() => setGuidedField('district')}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
                  />
                </PointTarget>
                <PointTarget hideArrows={isBubbleMode} active={guidedField === 'stateName'} direction={pointDir}>
                  <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                    {t(language, 'stateLabel')}
                  </label>
                  <input
                    type="text"
                    value={stateName}
                    onFocus={() => setGuidedField('stateName')}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
                  />
                </PointTarget>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PointTarget hideArrows={isBubbleMode} active={guidedField === 'landArea'} direction={pointDir}>
                  <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                    {t(language, 'landAreaLabel')}
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={landArea}
                    onFocus={() => setGuidedField('landArea')}
                    onChange={(e) => setLandArea(e.target.value)}
                    placeholder="4"
                    className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base tabular-nums text-[var(--kb-text)]"
                  />
                </PointTarget>

                <div data-active-field={guidedField === 'landUnit' ? 'true' : undefined}>
                  <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                    {t(language, 'landUnitLabel')}
                  </label>
                  <select
                    value={landUnit}
                    onFocus={() => setGuidedField('landUnit')}
                    onChange={(e) => {
                      const next = e.target.value as LandUnit;
                      setLandUnit(next);
                      if (next === 'bigha') {
                        setGuidedField('bighaType');
                        onAvatarState('ask');
                        onSpeak(t(language, 'bighaTypeLabel'));
                      }
                    }}
                    className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base font-medium text-[var(--kb-text)]"
                  >
                    <option value="acre">Acre</option>
                    <option value="hectare">Hectare</option>
                    <option value="bigha">Bigha (local unit)</option>
                  </select>
                </div>
              </div>

              {landUnit === 'bigha' && (
                <PointTarget hideArrows={isBubbleMode} active={guidedField === 'bighaType'} direction="down" label="Select local bigha size">
                  <label className="block text-base font-bold text-[var(--kb-text)] mb-1.5">
                    {t(language, 'bighaTypeLabel')}
                  </label>
                  <select
                    value={bighaType}
                    onFocus={() => setGuidedField('bighaType')}
                    onChange={(e) => setBighaType(e.target.value as BighaType)}
                    className="w-full min-h-[50px] px-4 rounded-[6px] border border-[var(--kb-accent)] bg-[var(--kb-warn-bg)] text-base font-medium text-[var(--kb-text)]"
                  >
                    <option value="">Choose local bigha…</option>
                    {(Object.keys(BIGHA_TO_ACRE) as BighaType[]).map((bt) => (
                      <option key={bt} value={bt}>
                        {BIGHA_TO_ACRE[bt].label}
                      </option>
                    ))}
                  </select>
                </PointTarget>
              )}

              {/* Main Crops */}
              <div>
                <label className="block text-base font-bold text-[var(--kb-text)] mb-2">
                  {t(language, 'mainCropsLabel')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {CROP_CHOICES.map((crop) => {
                    const selected = mainCrops.includes(crop);
                    return (
                      <button
                        key={crop}
                        type="button"
                        onClick={() => toggleCrop(crop)}
                        className={`min-h-[48px] px-4 rounded-[6px] text-base font-semibold capitalize border transition-colors ${
                          selected
                            ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                            : 'bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-primary)]'
                        }`}
                      >
                        {crop}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mandatory Address Term Question (never guess!) */}
              <div
                className="kb-slip-info p-4"
                data-active-field={guidedField === 'addressTerm' ? 'true' : undefined}
              >
                <p className="text-base font-bold text-[var(--kb-text)] mb-2.5">
                  {t(language, 'addressQuestion')}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'bhai', label: t(language, 'addressBhai') },
                      { id: 'behen', label: t(language, 'addressBehen') },
                      { id: 'kisan_ji', label: t(language, 'addressKisanJi') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onFocus={() => setGuidedField('addressTerm')}
                      onClick={() => {
                        setAddressTerm(opt.id);
                        setGuidedField('addressTerm');
                      }}
                      className={`min-h-[48px] px-2 rounded-[6px] text-base font-bold border transition-colors ${
                        addressTerm === opt.id
                          ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                          : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Explicit Read-Aloud Officer Sharing Consent */}
              <div
                className="kb-slip-action p-4 space-y-3"
                data-active-field={guidedField === 'officerConsent' ? 'true' : undefined}
              >
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[var(--kb-accent)] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-base font-bold text-[var(--kb-text)]">{t(language, 'consentTitle')}</p>
                    <p className="text-base text-[var(--kb-text-muted)] mt-1 leading-relaxed">{t(language, 'consentBody')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onFocus={() => setGuidedField('officerConsent')}
                    onClick={() => {
                      onAvatarState('ask');
                      onSpeak(t(language, 'consentBody'));
                    }}
                    className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-bg)] border border-[var(--kb-accent)] text-[var(--kb-text)] text-base font-bold"
                  >
                    <Volume2 className="w-5 h-5 text-[var(--kb-accent)]" />
                    <span>{t(language, 'consentReadAloud')}</span>
                  </button>
                </div>
                <label className="flex items-center gap-3 min-h-[48px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={officerConsent}
                    onFocus={() => setGuidedField('officerConsent')}
                    onChange={(e) => setOfficerConsent(e.target.checked)}
                    className="w-6 h-6 accent-[var(--kb-primary)] rounded-[4px]"
                  />
                  <span className="text-base font-bold text-[var(--kb-text)]">{t(language, 'consentYes')}</span>
                </label>
              </div>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[52px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          {busy && <Loader2 className="w-5 h-5 animate-spin" />}
          <span>{mode === 'login' ? t(language, 'signInBtn') : t(language, 'createAccountBtn')}</span>
        </button>

        {onEnterDemo && (
          <div className="pt-2 border-t border-[var(--kb-border)] space-y-1.5">
            <button
              type="button"
              onClick={onEnterDemo}
              className="w-full min-h-[48px] rounded-[6px] bg-[var(--kb-warn-bg)] hover:bg-[var(--kb-surface-alt)] border border-[var(--kb-accent)] text-[var(--kb-text)] text-base font-bold transition-colors"
            >
              Try Demo Mode (fictional data — no login needed)
            </button>
            <p className="text-xs text-[var(--kb-text-muted)]">
              Includes a sample leaf, 7-day streak, field timeline, and demo officer alert. Never touches real records.
            </p>
          </div>
        )}
      </form>
      </div>

      {/* Readback confirmation sheet before saving signup profile */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div data-modal-boundary="true" data-form-boundary="true" role="dialog" aria-modal="true" className="kb-card max-w-md w-full p-6 space-y-4 text-left">
            <h2 className="text-2xl text-[var(--kb-primary)] leading-tight">
              {t(language, 'confirmReadbackTitle')}
            </h2>
            <dl className="text-base divide-y divide-[var(--kb-border)] text-[var(--kb-text)] border-y border-[var(--kb-border)]">
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[var(--kb-text-muted)]">Name</dt>
                <dd className="font-bold">{name}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[var(--kb-text-muted)]">Phone</dt>
                <dd className="font-bold tabular-nums">{cleanPhone}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[var(--kb-text-muted)]">Place</dt>
                <dd className="font-bold text-right">{village}, {district}, {stateName} ({pincode})</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[var(--kb-text-muted)]">Land</dt>
                <dd className="font-bold">{landArea} {landUnit}{bighaType ? ` (${bighaType})` : ''}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[var(--kb-text-muted)]">Address term</dt>
                <dd className="font-bold">{addressTerm === 'bhai' ? 'Bhai' : addressTerm === 'behen' ? 'Behen' : 'Kisan ji'}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[var(--kb-text-muted)]">Officer sharing</dt>
                <dd className="font-bold">{officerConsent ? 'Agreed' : 'Not shared'}</dd>
              </div>
            </dl>
            <p className="text-sm text-[var(--kb-text-muted)]">PIN is kept private and never read aloud.</p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[48px] rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-base font-bold"
              >
                {t(language, 'confirmEdit')}
              </button>
              <button
                type="button"
                onClick={handleCreateAccount}
                className="min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold flex items-center justify-center gap-1.5"
              >
                <Check className="w-5 h-5" />
                <span>{t(language, 'confirmYes')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
