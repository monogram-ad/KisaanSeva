import { useEffect, useState } from 'react';
import {
  MapPin,
  Search,
  CloudRain,
  Wind,
  Thermometer,
  Check,
  Loader2,
  Volume2,
} from 'lucide-react';
import { cacheWeatherSnapshot, readCachedWeatherSnapshot } from '../lib/offlineStore.ts';
import type {
  AvatarState,
  ConfirmedLocation,
  FarmerProfile,
  LanguageCode,
  WeatherSnapshot,
} from '../shared/types.ts';
import { t } from '../i18n/translations.ts';
import { ts } from '../i18n/spokenStrings.ts';
import { SpraySafetyCard } from './SpraySafetyCard.tsx';

interface WeatherViewProps {
  profile: FarmerProfile;
  language: LanguageCode;
  onConfirmLocation: (loc: ConfirmedLocation) => void;
  onWeatherWarning: (title: string, body: string) => void;
  onAvatarState: (state: AvatarState) => void;
  onSpeak: (text: string) => void;
  isOnline: boolean;
  guidedFill?: { nonce: number; field: string; value: string } | null;
  guidedSubmitNonce?: number;
  initialSnapshot?: WeatherSnapshot | null;
  onSnapshotLoaded?: (snap: WeatherSnapshot) => void;
}

interface SearchCandidate {
  label: string;
  village: string;
  district: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
}

function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 49) return 'Fog / mist';
  if (code <= 69) return 'Rain';
  if (code <= 79) return 'Snow / cold rain';
  if (code <= 84) return 'Rain showers';
  return 'Thunderstorm';
}

export function WeatherView({
  profile,
  language,
  onConfirmLocation,
  onWeatherWarning,
  onAvatarState,
  onSpeak,
  isOnline,
  guidedFill = null,
  guidedSubmitNonce = 0,
  initialSnapshot = null,
  onSnapshotLoaded,
}: WeatherViewProps) {
  const [searchQuery, setSearchQuery] = useState(
    profile.pincode || profile.village || ''
  );
  const [candidates, setCandidates] = useState<SearchCandidate[]>([]);
  const [pendingLoc, setPendingLoc] = useState<ConfirmedLocation | null>(
    profile.location ?? null
  );
  const [snapshot, setSnapshot] = useState<WeatherSnapshot | null>(initialSnapshot);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (profile.isDemo && initialSnapshot) {
      setSnapshot(initialSnapshot);
      return;
    }
    readCachedWeatherSnapshot().then((cached) => {
      if (cached && !snapshot) setSnapshot(cached);
    });
    if (profile.location?.confirmed && isOnline && !profile.isDemo) {
      loadWeather(profile.location);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (guidedFill?.field === 'searchQuery') {
      setSearchQuery(guidedFill.value);
    }
  }, [guidedFill]);

  useEffect(() => {
    if (guidedSubmitNonce > 0 && searchQuery.trim()) {
      handleSearchPlace();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedSubmitNonce]);

  const loadWeather = async (loc: ConfirmedLocation) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const resp = await fetch(
        `/api/weather?lat=${encodeURIComponent(String(loc.lat))}&lng=${encodeURIComponent(String(loc.lng))}&lang=${language}`
      );
      const data = (await resp.json()) as {
        current?: WeatherSnapshot['current'];
        daily?: WeatherSnapshot['daily'];
        advice?: string[];
        attribution?: string;
        fetchedAt?: string;
        cached?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.current || !data.daily) {
        setErrorMsg(data.error || 'Could not load forecast.');
        return;
      }

      const snap: WeatherSnapshot = {
        location: loc,
        current: data.current,
        daily: data.daily,
        advice: data.advice || [],
        attribution: data.attribution || t(language, 'osmAttribution'),
        fetchedAt: data.fetchedAt || new Date().toISOString(),
        cached: data.cached,
      };
      setSnapshot(snap);
      onSnapshotLoaded?.(snap);
      if (!profile.isDemo) {
        await cacheWeatherSnapshot(snap);
      }

      // Fire weather warning notification if heavy rain/heat/wind soon
      const urgentDay = data.daily.slice(0, 2).find((d) => d.rainProb >= 70 || d.tempMax >= 41 || d.windMaxKmh >= 30);
      if (urgentDay && data.advice && data.advice.length > 0) {
        onWeatherWarning('Weather warning for your field', data.advice[0]);
      }
    } catch {
      const cached = await readCachedWeatherSnapshot();
      if (cached) {
        setSnapshot(cached);
        setErrorMsg('Offline: showing last saved forecast.');
      } else {
        setErrorMsg('Could not reach weather service. Please retry.');
      }
    } finally {
      setLoading(false);
    }
  };

  // 1. Browser GPS
  const handleUseGps = () => {
    setErrorMsg('');
    if (!navigator.geolocation) {
      setErrorMsg('GPS is not supported here. Please search your village or PIN code.');
      return;
    }
    setLoading(true);
    onAvatarState('think');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const resp = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
          const data = (await resp.json()) as { result?: SearchCandidate };
          const r = data.result;
          const loc: ConfirmedLocation = {
            label: r?.label || `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
            village: r?.village || profile.village,
            district: r?.district || profile.district,
            state: r?.state || profile.state,
            pincode: r?.pincode || profile.pincode,
            lat,
            lng,
            source: 'gps',
            confirmed: false,
          };
          setPendingLoc(loc);
          await loadWeather(loc);
          onAvatarState('ask');
        } catch {
          setErrorMsg('Got GPS coordinates, please confirm your place name.');
          setPendingLoc({
            label: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
            village: profile.village,
            district: profile.district,
            state: profile.state,
            pincode: profile.pincode,
            lat,
            lng,
            source: 'gps',
            confirmed: false,
          });
        } finally {
          setLoading(false);
        }
      },
      () => {
        setLoading(false);
        setErrorMsg('GPS permission denied. Please type or speak your village or PIN code.');
        onAvatarState('ask');
      },
      { timeout: 10000 }
    );
  };

  // 2. Typed / spoken village or PIN search
  const handleSearchPlace = async () => {
    if (!searchQuery.trim()) return;
    setErrorMsg('');
    setLoading(true);
    onAvatarState('think');
    try {
      const resp = await fetch(`/api/geocode/search?q=${encodeURIComponent(searchQuery.trim())}`);
      const data = (await resp.json()) as { results?: SearchCandidate[]; error?: string };
      if (!resp.ok || !data.results?.length) {
        setErrorMsg(data.error || 'No matching place found. Try your 6-digit PIN code or district name.');
        setCandidates([]);
        return;
      }
      setCandidates(data.results);
      onAvatarState('ask');
    } catch {
      setErrorMsg('Place search failed. Check connection and retry.');
    } finally {
      setLoading(false);
    }
  };

  // 3. Approximate IP fallback
  const handleApproxIp = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const resp = await fetch('/api/geocode/ip');
      const data = (await resp.json()) as { result?: SearchCandidate; error?: string };
      if (!resp.ok || !data.result) {
        setErrorMsg(data.error || 'Approximate location unavailable. Please search your village.');
        return;
      }
      const r = data.result;
      const loc: ConfirmedLocation = {
        label: r.label,
        village: r.village,
        district: r.district,
        state: r.state,
        pincode: r.pincode,
        lat: r.lat,
        lng: r.lng,
        source: 'ip_approximate',
        confirmed: false,
      };
      setPendingLoc(loc);
      await loadWeather(loc);
      onAvatarState('ask');
    } catch {
      setErrorMsg('Approximate IP lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  const confirmSelectedPlace = (loc: ConfirmedLocation) => {
    const confirmed: ConfirmedLocation = {
      ...loc,
      confirmed: true,
      confirmedAt: new Date().toISOString(),
    };
    setPendingLoc(confirmed);
    onConfirmLocation(confirmed);
    onAvatarState('happy');
    onSpeak(ts(language, 'locationConfirmed', { place: confirmed.village || confirmed.label }));
  };

  return (
    <div className="space-y-4 text-left">
      <div className="border-b border-[var(--kb-border)] pb-3">
        <h2 className="text-2xl sm:text-3xl text-[var(--kb-primary)] leading-tight">
          {t(language, 'weatherTitle')}
        </h2>
      </div>

      {/* Location selector in required order: GPS -> search -> IP approximate */}
      <div className="kb-card p-5 space-y-3.5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleUseGps}
            className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold inline-flex items-center gap-2 transition-colors"
          >
            <MapPin className="w-5 h-5" />
            <span>{t(language, 'useGps')}</span>
          </button>
          <button
            type="button"
            onClick={handleApproxIp}
            className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-surface-alt)] border border-[var(--kb-border)] text-[var(--kb-text)] text-base font-bold hover:border-[var(--kb-accent)] transition-colors"
          >
            {t(language, 'useApproxIp')}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearchPlace()}
            placeholder={t(language, 'searchPlacePlaceholder')}
            className="flex-1 min-h-[48px] px-4 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
          />
          <button
            type="button"
            onClick={handleSearchPlace}
            className="min-h-[48px] px-5 rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] text-base font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Search className="w-5 h-5" />
            <span>{t(language, 'searchPlaceBtn')}</span>
          </button>
        </div>

        {/* Search candidates */}
        {candidates.length > 0 && (
          <div className="divide-y divide-[var(--kb-border)] border border-[var(--kb-border)] rounded-[6px] overflow-hidden">
            {candidates.map((c, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  const loc: ConfirmedLocation = {
                    ...c,
                    source: 'search',
                    confirmed: false,
                  };
                  setPendingLoc(loc);
                  setCandidates([]);
                  loadWeather(loc);
                }}
                className="w-full min-h-[48px] text-left px-4 py-3 bg-[var(--kb-surface)] hover:bg-[var(--kb-surface-alt)] text-base text-[var(--kb-text)] transition-colors"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {/* Confirmation banner */}
        {pendingLoc && (
          <div
            className={`${
              pendingLoc.confirmed ? 'kb-slip-info bg-[var(--kb-ok-bg)]' : 'kb-slip-action'
            } p-4 flex flex-wrap items-center justify-between gap-3`}
          >
            <div className="min-w-0">
              <p className="text-base font-bold text-[var(--kb-text)]">
                {pendingLoc.confirmed ? t(language, 'locationConfirmed') : 'Please confirm this place'}
                {pendingLoc.source === 'ip_approximate' && (
                  <span className="ml-2 text-sm font-bold text-[var(--kb-accent)]">
                    ({t(language, 'approxLabel')})
                  </span>
                )}
              </p>
              <p className="text-sm text-[var(--kb-text-muted)] truncate">{pendingLoc.label}</p>
            </div>
            {!pendingLoc.confirmed && (
              <button
                type="button"
                onClick={() => confirmSelectedPlace(pendingLoc)}
                className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] text-base font-bold inline-flex items-center gap-2"
              >
                <Check className="w-5 h-5" />
                <span>{t(language, 'confirmPlaceBtn')}</span>
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <p className="kb-slip-alert p-3.5 text-base font-medium text-[var(--kb-alert)]">
            {errorMsg}
          </p>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-base text-[var(--kb-primary)] px-1">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading 7-day forecast…</span>
        </div>
      )}

      {snapshot && (
        <div className="space-y-4">
          {/* Current weather ledger summary */}
          <div className="kb-card p-5 border-l-4 border-l-[var(--kb-primary)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[var(--kb-text-muted)]">
                  {snapshot.location.village || snapshot.location.label}
                </p>
                <p className="text-4xl font-bold tabular-nums text-[var(--kb-primary)] mt-0.5">
                  {Math.round(snapshot.current.tempC)}°C
                </p>
                <p className="text-base text-[var(--kb-text)] mt-0.5">
                  {describeWeatherCode(snapshot.current.weatherCode)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-base text-[var(--kb-text)]">
                <div className="flex items-center gap-2">
                  <CloudRain className="w-5 h-5 text-[var(--kb-primary)]" />
                  <span className="tabular-nums">{snapshot.current.rainMm} mm</span>
                </div>
                <div className="flex items-center gap-2">
                  <Wind className="w-5 h-5 text-[var(--kb-primary)]" />
                  <span className="tabular-nums">{Math.round(snapshot.current.windKmh)} km/h</span>
                </div>
                <div className="flex items-center gap-2 col-span-2">
                  <Thermometer className="w-5 h-5 text-[var(--kb-accent)]" />
                  <span className="tabular-nums">Humidity {snapshot.current.humidity}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Farm advice */}
          <div className="kb-slip-action p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[var(--kb-text)]">Farm advice from forecast</h3>
              <button
                type="button"
                onClick={() => onSpeak(snapshot.advice.join(' '))}
                className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-bg)] border border-[var(--kb-accent)] text-[var(--kb-text)] text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4 text-[var(--kb-accent)]" />
                <span>{t(language, 'sunao')}</span>
              </button>
            </div>
            <ul className="space-y-1.5 text-base text-[var(--kb-text)] font-medium list-disc pl-5">
              {snapshot.advice.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          {/* Rain/Wind spray safety & PPE check */}
          <SpraySafetyCard
            language={language}
            weatherSnapshot={snapshot}
            loading={loading}
            onRefreshWeather={profile.isDemo ? undefined : () => loadWeather(snapshot.location)}
            title={t(language, 'sprayCheckTitle')}
          />

          {/* 7-day forecast ledger rows */}
          <div className="kb-card overflow-hidden">
            <div className="px-5 py-3 border-b border-[var(--kb-border)] bg-[var(--kb-surface-alt)]">
              <h3 className="text-base font-bold text-[var(--kb-text)]">7-day forecast</h3>
            </div>
            <div className="divide-y divide-[var(--kb-border)]">
              {snapshot.daily.map((d) => (
                <div key={d.date} className="px-5 py-3 grid grid-cols-[68px_1fr_auto] sm:grid-cols-[84px_1fr_130px_92px] items-center gap-2 text-base">
                  <span className="font-bold text-[var(--kb-text)] tabular-nums">
                    {d.date.slice(5)}
                  </span>
                  <span className="text-[var(--kb-text-muted)] truncate">
                    {describeWeatherCode(d.weatherCode)}
                  </span>
                  <span className="hidden sm:inline text-sm text-[var(--kb-primary)] font-semibold tabular-nums text-right">
                    {d.rainProb}% · {d.rainMm}mm
                  </span>
                  <span className="font-bold text-[var(--kb-text)] tabular-nums text-right">
                    {Math.round(d.tempMax)}° / {Math.round(d.tempMin)}°
                  </span>
                </div>
              ))}
            </div>
            <p className="text-sm text-[var(--kb-text-muted)] px-5 py-3 border-t border-[var(--kb-border)]">
              {snapshot.attribution}{snapshot.cached ? ' · Cached' : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
