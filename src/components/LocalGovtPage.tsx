import { useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ShieldCheck,
  LogOut,
  Send,
  Database,
  RefreshCw,
  AlertTriangle,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OFFICER_ALLOWLIST_EMAIL,
  OperationType,
} from '../lib/firebase.ts';
import { coarsenCoordinate, computeDistressFromFactors, getCurrentIndianSeason } from '../shared/distressConfig.ts';
import type { AlertStatus, OfficerAlert, OfficerRequest } from '../shared/types.ts';
import { useTheme } from '../lib/useTheme.ts';
import { ThemeToggle } from './ThemeToggle.tsx';

export function LocalGovtPage() {
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [officerTab, setOfficerTab] = useState<'alerts' | 'questions'>('alerts');
  const [alerts, setAlerts] = useState<OfficerAlert[]>([]);
  const [selected, setSelected] = useState<OfficerAlert | null>(null);
  const [requests, setRequests] = useState<OfficerRequest[]>([]);
  const [selectedReq, setSelectedReq] = useState<OfficerRequest | null>(null);
  const [replyInput, setReplyInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [noteInput, setNoteInput] = useState('');
  const [msgInput, setMsgInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isAuthorizedOfficer = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === OFFICER_ALLOWLIST_EMAIL.toLowerCase()
  );

  const loadAlerts = async () => {
    if (!isAuthorizedOfficer) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const snap = await getDocs(
        query(collection(db, 'officerAlerts'), orderBy('createdAt', 'desc'), limit(100))
      );
      const list = snap.docs.map((d) => d.data() as OfficerAlert);
      setAlerts(list);
      if (selected) {
        const refreshed = list.find((a) => a.id === selected.id);
        if (refreshed) setSelected(refreshed);
      }
    } catch (err) {
      setErrorMsg('Could not load officer alerts. Ensure this account is allow-listed and rules are deployed.');
      try {
        handleFirestoreError(err, OperationType.LIST, 'officerAlerts');
      } catch {
        // already logged
      }
    } finally {
      setBusy(false);
    }
  };

  const loadRequests = async () => {
    if (!isAuthorizedOfficer) return;
    try {
      const snap = await getDocs(
        query(collection(db, 'officerRequests'), orderBy('createdAt', 'desc'), limit(100))
      );
      const list = snap.docs.map((d) => d.data() as OfficerRequest);
      setRequests(list);
      if (selectedReq) {
        const refreshed = list.find((r) => r.id === selectedReq.id);
        if (refreshed) setSelectedReq(refreshed);
      }
    } catch {
      // Non-fatal; rules may not yet be deployed during preview
    }
  };

  useEffect(() => {
    if (authReady && isAuthorizedOfficer) {
      loadAlerts();
      loadRequests();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, isAuthorizedOfficer]);

  // Render Leaflet OpenStreetMap with alert markers
  const visibleAlerts = alerts.filter((a) => statusFilter === 'all' || a.status === statusFilter);

  useEffect(() => {
    if (!isAuthorizedOfficer || !mapRef.current) return;
    if (!leafletMapRef.current) {
      const map = L.map(mapRef.current).setView([30.72, 76.22], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(map);
      leafletMapRef.current = map;
      markersLayerRef.current = L.layerGroup().addTo(map);
    }
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const bounds: Array<[number, number]> = [];
    for (const a of visibleAlerts) {
      if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
      const color = a.status === 'resolved' ? '#255734' : a.score >= 60 ? '#B23A2B' : '#E5A11B';
      const marker = L.circleMarker([a.lat, a.lng], {
        radius: 10,
        fillColor: color,
        color: '#FFFBF2',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      });
      marker.bindPopup(
        `<strong>${a.farmerName}${a.isDemo ? ' (Demo)' : ''}</strong><br/>${a.village} · ${a.crop}<br/>Score: ${a.score}/100 · ${a.status}`
      );
      marker.on('click', () => {
        setSelected(a);
        setNoteInput(a.officerNote || '');
      });
      marker.addTo(layer);
      bounds.push([a.lat, a.lng]);
    }
    if (bounds.length > 0 && leafletMapRef.current) {
      leafletMapRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    }
  }, [visibleAlerts, isAuthorizedOfficer]);

  useEffect(() => {
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Officer Google sign-in error:', err);
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        setErrorMsg('Sign-in popup was blocked by your browser. Allow popups or open this app in a new tab.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google sign-in popup was closed before completing.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg('This domain is not authorized for Google sign-in in Firebase Auth settings.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg('Google sign-in is not enabled in Firebase Console (Authentication → Sign-in method → Google).');
      } else if (code) {
        setErrorMsg(`Google sign-in failed (${code}).`);
      } else {
        setErrorMsg('Google sign-in was cancelled or blocked.');
      }
    }
  };

  // Load clearly labelled fictional demo data near Khanna village (Ludhiana, Punjab)
  const handleLoadDemoData = async () => {
    setBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    const now = new Date().toISOString();
    const season = getCurrentIndianSeason();
    const baseLat = 30.7046;
    const baseLng = 76.2222;

    const demoFarmers = [
      { id: 'demo_f1', name: 'Harpreet Singh (Demo)', phone: '9800000101', crop: 'wheat', cause: 'Yellow rust', problemKey: 'yellow_rust', lat: baseLat + 0.008, lng: baseLng + 0.004, L: 0.65, R: 0.667, C: 0.6, S: 0.9, sown: 8, lost: 5.2 },
      { id: 'demo_f2', name: 'Gurdeep Kaur (Demo)', phone: '9800000102', crop: 'wheat', cause: 'Yellow rust', problemKey: 'yellow_rust', lat: baseLat - 0.009, lng: baseLng + 0.006, L: 0.55, R: 0.667, C: 0.6, S: 0.6, sown: 6, lost: 3.3 },
      { id: 'demo_f3', name: 'Balwinder Verma (Demo)', phone: '9800000103', crop: 'wheat', cause: 'Yellow rust', problemKey: 'yellow_rust', lat: baseLat + 0.011, lng: baseLng - 0.007, L: 0.80, R: 0.333, C: 0.6, S: 0.9, sown: 5, lost: 4.0 },
      { id: 'demo_f4', name: 'Sukhbir Gill (Demo)', phone: '9800000104', crop: 'rice', cause: 'Waterlogging', problemKey: 'waterlogging', lat: baseLat - 0.005, lng: baseLng - 0.011, L: 0.45, R: 0.333, C: 0.2, S: 0.6, sown: 4, lost: 1.8 },
      { id: 'demo_f5', name: 'Manjit Devi (Demo)', phone: '9800000105', crop: 'wheat', cause: 'Yellow rust', problemKey: 'yellow_rust', lat: baseLat + 0.004, lng: baseLng + 0.013, L: 0.60, R: 0.667, C: 0.4, S: 0.8, sown: 5, lost: 3.0 },
    ];

    try {
      for (const f of demoFarmers) {
        const sigId = `demo_sig_${f.id}`;
        await setDoc(doc(db, 'neighbourhoodSignals', sigId), {
          id: sigId,
          crop: f.crop,
          problemKey: f.problemKey,
          coarseLat: coarsenCoordinate(f.lat),
          coarseLng: coarsenCoordinate(f.lng),
          season,
          farmerAnonHash: `anon_${f.id}_khanna`,
          reportedAt: now,
          isDemo: true,
        });

        const breakdown = computeDistressFromFactors({
          L: f.L,
          R: f.R,
          C: f.C,
          S: f.S,
          nearbyFarmerCount: 5,
          nearbyMatchingCount: f.crop === 'wheat' ? 4 : 1,
          separateReportsCount: f.R > 0.5 ? 2 : 1,
        });

        if (breakdown.tier === 'alert') {
          const alertId = `demo_alert_${f.id}`;
          const alertDoc: OfficerAlert = {
            id: alertId,
            farmerUid: f.id,
            farmerName: f.name,
            farmerPhone: f.phone,
            village: 'Khanna (Demo cluster)',
            district: 'Ludhiana',
            state: 'Punjab',
            pincode: '141401',
            lat: f.lat,
            lng: f.lng,
            crop: f.crop,
            cause: f.cause,
            problemKey: f.problemKey,
            sownArea: f.sown,
            areaLost: f.lost,
            unit: 'acre',
            score: breakdown.score,
            tier: breakdown.tier,
            breakdown,
            triggerReason: breakdown.overrideReason || `Demo alert score ${breakdown.score}`,
            status: 'new',
            officerNote: 'Fictional demo record for neighbourhood cluster demonstration.',
            lastOfficerMessage: '',
            acknowledgedByOfficer: false,
            isDemo: true,
            createdAt: now,
            updatedAt: now,
          };
          await setDoc(doc(db, 'officerAlerts', alertId), alertDoc);
        }
      }
      setStatusMsg('Loaded 5 clearly labelled fictional demo farmers near Khanna (Ludhiana) with neighbourhood cluster alerts.');
      await loadAlerts();
    } catch {
      setErrorMsg('Could not load demo data. Ensure you are signed in with the allow-listed officer account.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateAlert = async (newStatus: AlertStatus) => {
    if (!selected) return;
    setBusy(true);
    setStatusMsg('');
    const now = new Date().toISOString();
    const messageToSend = msgInput.trim();
    try {
      await updateDoc(doc(db, 'officerAlerts', selected.id), {
        status: newStatus,
        officerNote: noteInput,
        lastOfficerMessage: messageToSend || selected.lastOfficerMessage,
        acknowledgedByOfficer: true,
        updatedAt: now,
      });

      // Notify real (non-demo) farmer accounts about status change or officer message
      if (!selected.isDemo && selected.farmerUid && !selected.farmerUid.startsWith('demo_')) {
        const nid = `notif_off_${Date.now()}`;
        const body = messageToSend
          ? `Agriculture officer message (${newStatus}): ${messageToSend}`
          : `Your ${selected.crop} alert status is now "${newStatus}".`;
        await setDoc(doc(db, 'farmers', selected.farmerUid, 'notifications', nid), {
          id: nid,
          ownerId: selected.farmerUid,
          type: 'action',
          title: `Officer update: ${newStatus}`,
          body,
          spokenText: body,
          read: false,
          source: 'officer_message',
          createdAt: now,
        });
      }

      setMsgInput('');
      setStatusMsg(`Updated alert status to "${newStatus}".`);
      await loadAlerts();
    } catch {
      setErrorMsg('Could not update alert. Check permissions and retry.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendOfficerReply = async () => {
    if (!selectedReq) return;
    const text = replyInput.trim();
    if (!text) {
      setErrorMsg('Write a reply before sending to the farmer.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'officerRequests', selectedReq.id), {
        status: 'replied',
        officerReply: text,
        repliedAt: now,
        repliedByEmail: user?.email || OFFICER_ALLOWLIST_EMAIL,
        updatedAt: now,
      });

      // Deliver live notification to real (non-demo) farmer account
      if (!selectedReq.isDemo && selectedReq.farmerUid && !selectedReq.farmerUid.startsWith('demo_')) {
        const nid = `notif_reply_${Date.now()}`;
        await setDoc(doc(db, 'farmers', selectedReq.farmerUid, 'notifications', nid), {
          id: nid,
          ownerId: selectedReq.farmerUid,
          type: 'action',
          title: `Officer replied: ${selectedReq.crop} (${selectedReq.fieldName})`,
          body: text,
          spokenText: `Agriculture officer replied about your ${selectedReq.crop} in ${selectedReq.fieldName}: ${text}`,
          read: false,
          source: 'officer_reply',
          createdAt: now,
        });
      }

      setReplyInput('');
      setStatusMsg(`Reply sent to ${selectedReq.farmerName} and notification queued.`);
      await loadRequests();
    } catch {
      setErrorMsg('Could not send officer reply. Check Firestore rules and retry.');
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--kb-bg)] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--kb-primary)]" />
      </div>
    );
  }

  if (!user || !isAuthorizedOfficer) {
    return (
      <div className="min-h-screen bg-[var(--kb-bg)] text-[var(--kb-text)] flex flex-col p-4 sm:p-6">
        <div className="flex justify-end">
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-md w-full kb-card p-6 space-y-4 text-left">
            <div className="flex items-center gap-2.5 text-[var(--kb-primary)]">
              <ShieldCheck className="w-6 h-6 shrink-0" />
              <h1 className="text-2xl leading-tight">Agriculture Officer Console</h1>
            </div>
            <p className="text-base text-[var(--kb-text-muted)] leading-relaxed">
              This portal is restricted to verified allow-listed agriculture officers and enforced by Firestore security rules.
            </p>
            {user && !isAuthorizedOfficer && (
              <div className="kb-slip-alert p-3.5 text-base text-[var(--kb-alert)]">
                Signed in as <strong>{user.email}</strong>, which is not on the officer allow-list.
              </div>
            )}
            {errorMsg && <p className="text-base text-[var(--kb-alert)]">{errorMsg}</p>}
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] text-base font-bold transition-colors"
              >
                Sign in with Google (Officer)
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="w-full min-h-[48px] rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] text-base font-semibold"
                >
                  Sign out
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--kb-bg)] text-[var(--kb-text)] p-4 sm:p-6 text-left">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--kb-border)] pb-4">
          <div>
            <h1 className="text-2xl sm:text-3xl text-[var(--kb-primary)] leading-tight">
              Agriculture Officer Alert Console
            </h1>
            <p className="text-sm text-[var(--kb-text-muted)] mt-0.5 tabular-nums">
              Signed in as {user.email} · {alerts.length} alerts loaded
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <button
              type="button"
              disabled={busy}
              onClick={handleLoadDemoData}
              className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-accent)] hover:bg-[var(--kb-accent-hover)] text-[var(--kb-accent-ink)] text-base font-bold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Database className="w-4 h-4" />
              <span>Load demo data</span>
            </button>
            <button
              type="button"
              onClick={loadAlerts}
              className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-surface)] border border-[var(--kb-border)] text-[var(--kb-text)] text-base font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="min-h-[48px] px-4 rounded-[6px] bg-[var(--kb-surface)] border border-[var(--kb-border)] text-[var(--kb-text)] text-base font-bold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="kb-slip-info bg-[var(--kb-ok-bg)] p-3.5 text-base font-semibold text-[var(--kb-ok)]">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="kb-slip-alert p-3.5 text-base font-semibold text-[var(--kb-alert)]">
            {errorMsg}
          </div>
        )}

        {/* Top Console Mode Switcher: Alerts vs Farmer Questions */}
        <div className="flex flex-wrap gap-2 border-b border-[var(--kb-border)] pb-3">
          <button
            type="button"
            onClick={() => setOfficerTab('alerts')}
            className={`min-h-[48px] px-4 rounded-[6px] text-base font-bold border inline-flex items-center gap-2 ${
              officerTab === 'alerts'
                ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Alerts ({alerts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOfficerTab('questions');
              loadRequests();
            }}
            className={`min-h-[48px] px-4 rounded-[6px] text-base font-bold border inline-flex items-center gap-2 ${
              officerTab === 'questions'
                ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Farmer Questions ({requests.filter((r) => r.status === 'open').length} open)</span>
          </button>
        </div>

        {officerTab === 'questions' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 kb-card overflow-hidden">
              <div className="px-4 py-3 bg-[var(--kb-surface-alt)] border-b border-[var(--kb-border)] flex items-center justify-between">
                <h2 className="text-lg font-bold text-[var(--kb-text)]">Consented farmer questions</h2>
                <button
                  type="button"
                  onClick={loadRequests}
                  className="min-h-[40px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-surface)] text-sm font-bold inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reload</span>
                </button>
              </div>
              {requests.length === 0 ? (
                <p className="p-6 text-base text-[var(--kb-text-muted)]">
                  No farmer questions yet. When a farmer taps &ldquo;Ask an officer&rdquo; and gives explicit consent, their request appears here.
                </p>
              ) : (
                <div className="divide-y divide-[var(--kb-border)]">
                  {requests.map((req) => (
                    <button
                      key={req.id}
                      type="button"
                      onClick={() => {
                        setSelectedReq(req);
                        setReplyInput(req.officerReply || '');
                      }}
                      className={`w-full p-4 text-left hover:bg-[var(--kb-surface-alt)]/60 transition-colors space-y-1 ${
                        selectedReq?.id === req.id ? 'bg-[var(--kb-info-bg)]' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[var(--kb-text)]">
                          {req.farmerName} · {req.crop} ({req.fieldName})
                        </span>
                        <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-[4px] border border-[var(--kb-border)] bg-[var(--kb-bg)]">
                          {req.status}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--kb-text)] line-clamp-2">{req.question}</p>
                      <p className="text-xs text-[var(--kb-text-muted)] tabular-nums">
                        {req.village}, {req.district} · {req.sharePhoto ? 'Photo shared' : 'No photo'} ·{' '}
                        {req.shareHistory ? `${req.historySummary?.length || 0} history rows` : 'No history'} ·{' '}
                        {req.createdAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="kb-card p-5 space-y-3">
              <h2 className="text-xl text-[var(--kb-primary)]">Reply to farmer</h2>
              {!selectedReq ? (
                <p className="text-base text-[var(--kb-text-muted)]">
                  Select a farmer question on the left to review consented details and send a reply notification.
                </p>
              ) : (
                <div className="space-y-3 text-base">
                  <div>
                    <p className="font-bold text-[var(--kb-text)]">{selectedReq.farmerName}</p>
                    <p className="text-sm text-[var(--kb-text-muted)] tabular-nums">
                      {selectedReq.farmerPhone} · {selectedReq.village}, {selectedReq.district}
                    </p>
                    <p className="text-xs font-semibold text-[var(--kb-ok)] mt-1">
                      Consent recorded: {selectedReq.consentAt.slice(0, 16).replace('T', ' ')}
                    </p>
                  </div>

                  <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3">
                    <p className="text-xs font-bold uppercase text-[var(--kb-text-muted)] mb-1">Question</p>
                    <p className="text-sm text-[var(--kb-text)]">{selectedReq.question}</p>
                  </div>

                  {selectedReq.sharePhoto && selectedReq.photoDataUrl && (
                    <img
                      src={selectedReq.photoDataUrl}
                      alt="Farmer shared leaf photo"
                      className="w-full max-h-56 object-contain rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)]"
                    />
                  )}

                  {selectedReq.shareHistory && selectedReq.historySummary?.length > 0 && (
                    <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-3 space-y-1">
                      <p className="text-xs font-bold uppercase text-[var(--kb-text-muted)]">
                        Shared history ({selectedReq.historySummary.length})
                      </p>
                      {selectedReq.historySummary.map((h, i) => (
                        <p key={i} className="text-xs text-[var(--kb-text)] tabular-nums">
                          {h.dateISO} · {h.fieldName} ({h.crop}): {h.status}
                          {h.disease ? ` — ${h.disease} (${h.severity})` : ''}
                        </p>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    placeholder="Write clear guidance for the farmer (they will receive a live notification)…"
                    className="w-full p-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
                  />

                  <button
                    type="button"
                    disabled={busy || !replyInput.trim()}
                    onClick={handleSendOfficerReply}
                    className="w-full min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] hover:bg-[var(--kb-primary-hover)] text-[var(--kb-primary-ink)] font-bold text-base inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send reply & notify farmer</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
        <>
        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          {(['all', 'new', 'verified', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[48px] px-4 rounded-[6px] text-base font-bold capitalize border transition-colors ${
                statusFilter === st
                  ? 'bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] border-[var(--kb-primary)]'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {/* Map + Detail Split */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 kb-card overflow-hidden">
            <div ref={mapRef} className="w-full h-[360px]" />
          </div>

          <div className="kb-card p-5 space-y-3">
            <h2 className="text-xl text-[var(--kb-primary)]">Alert action panel</h2>
            {!selected ? (
              <p className="text-base text-[var(--kb-text-muted)] leading-relaxed">
                Select any alert row or map pin to review factor breakdown, change status, add a note, or message the farmer.
              </p>
            ) : (
              <div className="space-y-3 text-base">
                <div>
                  <p className="font-bold text-lg text-[var(--kb-text)]">
                    {selected.farmerName}
                    {selected.isDemo && ' (Demo)'}
                  </p>
                  <p className="text-sm text-[var(--kb-text-muted)] tabular-nums">
                    {selected.farmerPhone} · {selected.village}, {selected.district}
                  </p>
                  <p className="text-sm text-[var(--kb-alert)] font-bold mt-1 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{selected.triggerReason}</span>
                  </p>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-sm tabular-nums">
                  <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2">L: <b>{selected.breakdown.L}</b></div>
                  <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2">R: <b>{selected.breakdown.R}</b></div>
                  <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2">C: <b>{selected.breakdown.C}</b></div>
                  <div className="bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded-[6px] p-2">S: <b>{selected.breakdown.S}</b></div>
                </div>
                <textarea
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  rows={2}
                  placeholder="Officer note (internal record)"
                  className="w-full p-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
                />
                <input
                  type="text"
                  value={msgInput}
                  onChange={(e) => setMsgInput(e.target.value)}
                  placeholder="Message to send to farmer (optional)"
                  className="w-full min-h-[48px] px-3 rounded-[6px] border border-[var(--kb-border)] bg-[var(--kb-bg)] text-base text-[var(--kb-text)]"
                />
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUpdateAlert('new')}
                    className="min-h-[48px] rounded-[6px] bg-[var(--kb-alert-bg)] text-[var(--kb-alert)] font-bold text-sm border border-[var(--kb-alert)]"
                  >
                    New
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUpdateAlert('verified')}
                    className="min-h-[48px] rounded-[6px] bg-[var(--kb-warn-bg)] text-[var(--kb-text)] font-bold text-sm border border-[var(--kb-accent)]"
                  >
                    Verified
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUpdateAlert('resolved')}
                    className="min-h-[48px] rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] font-bold text-sm inline-flex items-center justify-center gap-1"
                  >
                    <Send className="w-4 h-4" />
                    <span>Resolve</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Alerts ledger table */}
        <div className="kb-card overflow-x-auto">
          <table className="w-full text-left text-base min-w-[860px]">
            <thead className="bg-[var(--kb-surface-alt)] border-b border-[var(--kb-border)] text-sm font-bold text-[var(--kb-text-muted)]">
              <tr>
                <th className="p-3">Farmer</th>
                <th className="p-3">Phone</th>
                <th className="p-3">Village / Pin</th>
                <th className="p-3">Crop</th>
                <th className="p-3">Score</th>
                <th className="p-3">Factors (L/R/C/S)</th>
                <th className="p-3">Status</th>
                <th className="p-3">Ack</th>
                <th className="p-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--kb-border)]">
              {visibleAlerts.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => {
                    setSelected(a);
                    setNoteInput(a.officerNote || '');
                  }}
                  className={`cursor-pointer transition-colors hover:bg-[var(--kb-surface-alt)]/60 ${
                    selected?.id === a.id ? 'bg-[var(--kb-info-bg)]' : ''
                  }`}
                >
                  <td className="p-3 font-bold">
                    {a.farmerName}
                    {a.isDemo ? ' · Demo' : ''}
                  </td>
                  <td className="p-3 tabular-nums">{a.farmerPhone}</td>
                  <td className="p-3">{a.village} ({a.pincode})</td>
                  <td className="p-3 capitalize">{a.crop}</td>
                  <td className="p-3 font-bold tabular-nums">{a.score}</td>
                  <td className="p-3 text-sm tabular-nums">
                    {a.breakdown.L} / {a.breakdown.R} / {a.breakdown.C} / {a.breakdown.S}
                  </td>
                  <td className="p-3 capitalize font-semibold">{a.status}</td>
                  <td className="p-3 text-sm">{a.acknowledgedByOfficer ? 'Yes' : 'No'}</td>
                  <td className="p-3 text-sm tabular-nums">{a.createdAt.slice(0, 16).replace('T', ' ')}</td>
                </tr>
              ))}
              {visibleAlerts.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-[var(--kb-text-muted)]">
                    No alerts match this filter. Click &ldquo;Load demo data&rdquo; above to demonstrate a village outbreak cluster.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        </>
        )}
      </div>
    </div>
  );
}
