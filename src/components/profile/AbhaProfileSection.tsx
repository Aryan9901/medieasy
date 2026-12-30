/**
 * AbhaProfileSection — dedicated ABHA page inside Profile
 *
 * Sections (like ABHA app + Practo):
 *  1. Identity card — ABHA number, address, QR placeholder
 *  2. Linked records — FHIR bundles from ABDM network
 *  3. Consent history — all past/active consent requests
 *  4. Setup wizard — if no ABHA linked yet
 */

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, BadgeCheck, QrCode, Phone, MapPin, RefreshCw,
  Loader2, CheckCircle, AlertCircle, Info, Clock, X,
  ArrowRight, Link2, ChevronRight, Sparkles, FileText,
  Stethoscope, FlaskConical, Pill, Syringe, Heart,
} from 'lucide-react';
import { abhaAPI } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import Button from '../ui/Button';

// ─── Types ────────────────────────────────────────────────────────────────
interface AbhaProfile {
  id?: string;
  abhaNumber: string | null;
  abhaAddress: string | null;
  name: string | null;
  gender: string | null;
  dob: string | null;
  mobile: string | null;
  state: string | null;
  district: string | null;
  mode?: string;
  linkedAt?: string;
}

interface AbhaConsent {
  id: string;
  status: string;
  date_range_from: string;
  date_range_to: string;
  created_at: string;
  purpose: string;
}

const FHIR_ICONS: Record<string, React.ElementType> = {
  OPConsultation:       Stethoscope,
  DiagnosticReport:     FlaskConical,
  Prescription:         Pill,
  ImmunizationRecord:   Syringe,
  DischargeSummary:     FileText,
  HealthDocumentRecord: FileText,
};

const FHIR_LABELS: Record<string, string> = {
  OPConsultation:       'Outpatient Consultation',
  DiagnosticReport:     'Diagnostic / Lab Report',
  Prescription:         'Prescription',
  ImmunizationRecord:   'Immunisation Record',
  DischargeSummary:     'Discharge Summary',
  HealthDocumentRecord: 'Health Document',
};

type Step = 'choose' | 'mobile' | 'otp' | 'details' | 'link';

const AbhaProfileSection: React.FC = () => {
  const { user } = useAuth();

  const [profile, setProfile]     = useState<AbhaProfile | null>(null);
  const [consents, setConsents]   = useState<AbhaConsent[]>([]);
  const [records, setRecords]     = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading]     = useState(true);

  // Setup wizard
  const [step, setStep]           = useState<Step>('choose');
  const [working, setWorking]     = useState(false);
  const [txnId, setTxnId]         = useState('');
  const [createForm, setCreateForm] = useState({
    mobile: '', otp: '', name: user?.name || '',
    gender: '', dob: '', state: '', district: '',
  });
  const [linkForm, setLinkForm]   = useState({ abhaNumber: '', abhaAddress: '' });

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ── Load all ABHA data ────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pr, cr, rr] = await Promise.all([
        abhaAPI.getProfile(), abhaAPI.getConsents(), abhaAPI.getRecords(),
      ]);
      if (!pr.error) setProfile((pr.data as { data: AbhaProfile })?.data || null);
      if (!cr.error) setConsents((cr.data as { data: AbhaConsent[] })?.data || []);
      if (!rr.error) setRecords((rr.data as { data: Record<string, unknown>[] })?.data || []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── Wizard handlers ───────────────────────────────────────────────────
  const handleSendOtp = async () => {
    if (createForm.mobile.length < 10) { showToast('Enter valid 10-digit mobile', 'error'); return; }
    setWorking(true);
    try {
      const res = await abhaAPI.sendOtp(createForm.mobile);
      if (res.error) { showToast(res.error, 'error'); return; }
      setTxnId((res.data as { txnId: string })?.txnId || '');
      setStep('otp');
      showToast('OTP sent! Check backend terminal (dev mode)', 'success');
    } finally { setWorking(false); }
  };

  const handleVerifyAndCreate = async () => {
    if (createForm.otp.length !== 6) { showToast('Enter 6-digit OTP', 'error'); return; }
    setWorking(true);
    try {
      const res = await abhaAPI.verifyOtp(txnId, createForm.otp, {
        name: createForm.name || user?.name,
        gender: createForm.gender || undefined,
        dob: createForm.dob || undefined,
        mobile: createForm.mobile,
        state: createForm.state || undefined,
        district: createForm.district || undefined,
      });
      if (res.error) { showToast(res.error, 'error'); return; }
      const p = (res.data as { profile: AbhaProfile })?.profile;
      if (p) setProfile(p);
      const msg = (res.data as { message: string })?.message || '';
      showToast(msg.includes('Existing') ? 'Existing ABHA found and linked!' : 'ABHA created!', 'success');
      setTimeout(load, 1500);
      setTimeout(load, 6000);
    } finally { setWorking(false); }
  };

  const handleLink = async () => {
    if (!linkForm.abhaNumber && !linkForm.abhaAddress) {
      showToast('Enter ABHA number or address', 'error'); return;
    }
    setWorking(true);
    try {
      const res = await abhaAPI.link(linkForm);
      if (res.error) { showToast(res.error, 'error'); return; }
      const p = (res.data as { profile: AbhaProfile })?.profile;
      if (p) setProfile(p);
      showToast('ABHA linked successfully!', 'success');
      setTimeout(load, 1500);
    } finally { setWorking(false); }
  };

  const handleFetchRecords = async (consentId: string) => {
    const res = await abhaAPI.fetchHealthInfo(consentId);
    if (res.error) { showToast(res.error, 'error'); return; }
    showToast('Records sync triggered', 'success');
    setTimeout(load, 5000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 size={24} className="animate-spin text-blue-500 mr-2" />
        <span className="text-sm text-gray-500">Loading ABHA data…</span>
      </div>
    );
  }

  // ── Linked state ──────────────────────────────────────────────────────
  if (profile) {
    return (
      <div className="space-y-6">
        {/* Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${
                toast.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
              {toast.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
              {toast.msg}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── ABHA Identity Card ── */}
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-5 text-white relative overflow-hidden">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute -top-8 -right-8 w-32 h-32 rounded-full bg-white" />
          </div>
          <div className="relative">
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <BadgeCheck size={16} className="text-green-300" />
                  <span className="text-xs font-semibold text-green-300 uppercase tracking-wide">
                    {profile.mode === 'local' ? '🔧 Dev Mode' : '✓ ABDM Verified'}
                  </span>
                </div>
                <h3 className="text-lg font-bold">{profile.name || user?.name}</h3>
                {profile.gender && (
                  <p className="text-blue-200 text-xs capitalize">
                    {profile.gender}{profile.dob ? ` · DOB: ${profile.dob}` : ''}
                  </p>
                )}
              </div>
              <div className="bg-white/20 rounded-xl p-2.5">
                <QrCode size={28} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-4">
              {profile.abhaNumber && (
                <div className="bg-white/15 rounded-xl p-3 col-span-2 sm:col-span-1">
                  <p className="text-blue-200 text-xs mb-0.5">ABHA Number</p>
                  <p className="font-mono font-bold text-sm tracking-wider">{profile.abhaNumber}</p>
                </div>
              )}
              {profile.abhaAddress && (
                <div className="bg-white/15 rounded-xl p-3 col-span-2 sm:col-span-1">
                  <p className="text-blue-200 text-xs mb-0.5">ABHA Address</p>
                  <p className="font-semibold text-sm">{profile.abhaAddress}</p>
                </div>
              )}
              {profile.mobile && (
                <div className="bg-white/15 rounded-xl p-3 flex items-center gap-2">
                  <Phone size={13} className="text-blue-200" />
                  <div>
                    <p className="text-blue-200 text-xs">Mobile</p>
                    <p className="font-semibold text-sm">{profile.mobile}</p>
                  </div>
                </div>
              )}
              {profile.state && (
                <div className="bg-white/15 rounded-xl p-3 flex items-center gap-2">
                  <MapPin size={13} className="text-blue-200" />
                  <div>
                    <p className="text-blue-200 text-xs">State</p>
                    <p className="font-semibold text-sm">{profile.state}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-blue-300">
                Linked: {profile.linkedAt ? new Date(profile.linkedAt).toLocaleDateString('en-IN') : '—'}
              </span>
              <button onClick={load} className="flex items-center gap-1.5 text-xs text-blue-200 hover:text-white">
                <RefreshCw size={12} /> Refresh
              </button>
            </div>
          </div>
        </div>

        {/* ── ABDM Health Records ── */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <Sparkles size={16} className="text-indigo-500" />
              Health Records from ABDM
              <span className="text-xs font-normal text-gray-400">({records.length})</span>
            </h3>
            <button onClick={load} className="p-1.5 hover:bg-gray-100 rounded-lg">
              <RefreshCw size={14} className="text-gray-400" />
            </button>
          </div>

          {records.length === 0 ? (
            <div className="bg-gray-50 rounded-xl p-5 text-center">
              {consents.some(c => c.status === 'GRANTED') ? (
                <><FileText size={28} className="mx-auto text-gray-300 mb-2" /><p className="text-sm text-gray-500">No records received yet.</p></>
              ) : consents.some(c => c.status === 'REQUESTED') ? (
                <><Clock size={28} className="mx-auto text-yellow-400 mb-2" />
                  <p className="text-sm text-gray-600 font-medium">Consent pending approval</p>
                  <p className="text-xs text-gray-400 mt-1">Auto-approving in dev mode…</p>
                  <Button size="sm" variant="ghost" className="mt-3" onClick={load}><RefreshCw size={12} className="mr-1" />Refresh</Button>
                </>
              ) : (
                <><Shield size={28} className="mx-auto text-gray-300 mb-2" />
                  <p className="text-sm text-gray-500 mb-3">No consent raised yet.</p>
                  <Button size="sm" onClick={() => abhaAPI.requestConsent().then(load)}>Request Records Access</Button>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {records.map((rec) => {
                const Icon = FHIR_ICONS[rec.record_type as string] || FileText;
                const bundle = rec.fhir_bundle as { entry?: { resource: Record<string, unknown> }[] };
                return (
                  <div key={rec.id as string} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-indigo-50 rounded-lg flex-shrink-0">
                          <Icon size={18} className="text-indigo-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-sm text-gray-900">
                            {FHIR_LABELS[rec.record_type as string] || String(rec.record_type)}
                          </p>
                          {bundle?.entry && (
                            <div className="mt-1 space-y-0.5">
                              {bundle.entry.slice(0, 2).map((e, i) => {
                                const r = e.resource;
                                const label =
                                  (r.medicationCodeableConcept as Record<string, string>)?.text ||
                                  (r.vaccineCode as Record<string, string>)?.text ||
                                  (r.code as Record<string, string>)?.text ||
                                  (r.type as Record<string, string>)?.text || '';
                                return label ? (
                                  <p key={i} className="text-xs text-gray-500 truncate max-w-[200px]">{label}</p>
                                ) : null;
                              })}
                            </div>
                          )}
                          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            {Boolean(rec.hip_id) && (
                              <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">
                                HIP: {String(rec.hip_id)}
                              </span>
                            )}
                            {rec.status === 'simulated' && (
                              <span className="text-xs text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded-full">🔧 Simulated</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-gray-400 flex-shrink-0">
                        {new Date(rec.received_at as string).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Consent History ── */}
        <div>
          <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Shield size={16} className="text-gray-500" />
            Consent History
            <span className="text-xs font-normal text-gray-400">({consents.length})</span>
          </h3>
          {consents.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">No consent requests yet.</p>
          ) : (
            <div className="space-y-2">
              {consents.map(c => (
                <div key={c.id} className="bg-white border border-gray-100 rounded-xl p-3.5 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        c.status === 'GRANTED' ? 'bg-green-100 text-green-700' :
                        c.status === 'DENIED'  ? 'bg-red-100 text-red-700' :
                        'bg-yellow-100 text-yellow-700'}`}>
                        {c.status === 'GRANTED' ? '✓ Granted' : c.status === 'DENIED' ? '✗ Denied' : '⏳ Pending'}
                      </span>
                      <span className="text-xs text-gray-400">{c.purpose}</span>
                    </div>
                    <p className="text-xs text-gray-500">
                      {c.date_range_from} → {c.date_range_to}
                    </p>
                  </div>
                  {c.status === 'GRANTED' && (
                    <Button size="sm" variant="ghost" className="text-xs" onClick={() => handleFetchRecords(c.id)}>
                      <RefreshCw size={11} className="mr-1" /> Sync
                    </Button>
                  )}
                  {c.status === 'REQUESTED' && (
                    <span className="text-xs text-yellow-600 flex items-center gap-1">
                      <Loader2 size={11} className="animate-spin" /> Auto-approving…
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Disclaimer ── */}
        <div className="bg-blue-50 rounded-xl p-4 flex items-start gap-3">
          <Info size={16} className="text-blue-500 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-blue-700">
            <p className="font-semibold mb-1">About ABHA</p>
            <p>ABHA (Ayushman Bharat Health Account) is India's national health ID under ABDM. 
            Your records stay with the providers — ABHA only provides identity and consent-based access.
            {profile.mode === 'local' && ' Currently running in local dev mode — switch to ABDM_MODE=live for real integration.'}</p>
          </div>
        </div>
      </div>
    );
  }

  // ── Not linked — show setup wizard ───────────────────────────────────
  return (
    <div className="space-y-5">
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${
              toast.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {toast.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
            {toast.msg}
            <button onClick={() => setToast(null)} className="ml-auto"><X size={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Info banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-4 border border-blue-100">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center flex-shrink-0">
            <Shield size={24} className="text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Setup ABHA Health ID</h3>
            <p className="text-xs text-gray-500">India's national digital health identity — free & instant</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { icon: Heart,     label: 'Unified health records' },
            { icon: Shield,    label: 'Consent-based privacy' },
            { icon: BadgeCheck,label: 'Govt. verified identity' },
            { icon: Sparkles,  label: 'AI health insights' },
          ].map(f => {
            const Icon = f.icon;
            return (
              <div key={f.label} className="flex items-center gap-2 text-xs text-gray-600">
                <Icon size={12} className="text-blue-500 flex-shrink-0" /> {f.label}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-start gap-2 text-xs text-yellow-700">
        <Info size={13} className="flex-shrink-0 mt-0.5" />
        Dev mode: OTP printed in backend terminal. No real SMS sent.
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>

          {/* Step: Choose */}
          {step === 'choose' && (
            <div className="space-y-3">
              <button onClick={() => setStep('mobile')}
                className="w-full flex items-center justify-between p-4 border-2 border-blue-200 hover:border-blue-400 rounded-xl bg-blue-50 hover:bg-blue-100 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
                    <Shield size={20} className="text-white" />
                  </div>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-gray-900">Create new ABHA</p>
                    <p className="text-xs text-gray-500">Register with your mobile number</p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-blue-400 group-hover:text-blue-600" />
              </button>
              <button onClick={() => setStep('link')}
                className="w-full flex items-center justify-between p-4 border-2 border-gray-200 hover:border-gray-400 rounded-xl hover:bg-gray-50 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gray-700 rounded-xl flex items-center justify-center">
                    <Link2 size={20} className="text-white" />
                  </div>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-gray-900">Link existing ABHA</p>
                    <p className="text-xs text-gray-500">Already have an ABHA number or @abdm address?</p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-gray-400 group-hover:text-gray-600" />
              </button>
            </div>
          )}

          {/* Step: Mobile */}
          {step === 'mobile' && (
            <div className="space-y-4">
              <button onClick={() => setStep('choose')} className="text-sm text-blue-600 flex items-center gap-1">← Back</button>
              <div className="bg-blue-50 rounded-lg p-3 text-xs text-blue-800">
                <p className="font-semibold mb-1">📱 Mobile is your ABHA anchor</p>
                If this mobile already has an ABHA, it will be found and linked automatically — no duplicate created.
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Full Name</label>
                <input type="text" value={createForm.name}
                  onChange={e => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="As on Aadhaar"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Mobile Number <span className="text-red-500">*</span></label>
                <div className="flex gap-2">
                  <span className="flex items-center px-3 bg-gray-50 border border-gray-300 rounded-lg text-sm text-gray-500">+91</span>
                  <input type="tel" value={createForm.mobile} maxLength={10}
                    onChange={e => setCreateForm({ ...createForm, mobile: e.target.value.replace(/\D/g, '') })}
                    placeholder="10-digit mobile"
                    className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Gender</label>
                  <select value={createForm.gender} onChange={e => setCreateForm({ ...createForm, gender: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white">
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Date of Birth</label>
                  <input type="date" value={createForm.dob}
                    onChange={e => setCreateForm({ ...createForm, dob: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">State</label>
                  <input type="text" value={createForm.state} placeholder="e.g. Maharashtra"
                    onChange={e => setCreateForm({ ...createForm, state: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">District</label>
                  <input type="text" value={createForm.district} placeholder="e.g. Pune"
                    onChange={e => setCreateForm({ ...createForm, district: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              <Button onClick={handleSendOtp} disabled={working || createForm.mobile.length < 10} className="w-full">
                {working ? <Loader2 size={14} className="animate-spin mr-2" /> : <Phone size={14} className="mr-2" />}
                {working ? 'Sending…' : 'Send OTP'}
              </Button>
            </div>
          )}

          {/* Step: OTP */}
          {step === 'otp' && (
            <div className="space-y-4">
              <button onClick={() => setStep('mobile')} className="text-sm text-blue-600 flex items-center gap-1">← Back</button>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-xs text-yellow-800 flex items-start gap-2">
                <Info size={13} className="flex-shrink-0 mt-0.5" />
                OTP printed in <strong className="ml-1">backend terminal</strong>. In production it goes to +91 {createForm.mobile}.
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Enter 6-digit OTP</label>
                <input type="text" value={createForm.otp} maxLength={6}
                  onChange={e => setCreateForm({ ...createForm, otp: e.target.value.replace(/\D/g, '') })}
                  placeholder="● ● ● ● ● ●"
                  className="w-full px-3 py-3 text-center text-xl font-mono tracking-[1em] border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <Button onClick={handleVerifyAndCreate} disabled={working || createForm.otp.length !== 6} className="w-full">
                {working ? <Loader2 size={14} className="animate-spin mr-2" /> : <ArrowRight size={14} className="mr-2" />}
                {working ? 'Verifying…' : 'Verify & Create ABHA'}
              </Button>
              <button onClick={handleSendOtp} className="w-full text-xs text-blue-600 hover:underline text-center">Resend OTP</button>
            </div>
          )}

          {/* Step: Link */}
          {step === 'link' && (
            <div className="space-y-4">
              <button onClick={() => setStep('choose')} className="text-sm text-blue-600 flex items-center gap-1">← Back</button>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ABHA Number</label>
                <input type="text" value={linkForm.abhaNumber}
                  onChange={e => setLinkForm({ ...linkForm, abhaNumber: e.target.value })}
                  placeholder="XXXX-XXXX-XXXX-XX"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono" />
              </div>
              <div className="text-center text-xs text-gray-400">— or —</div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ABHA Address</label>
                <input type="text" value={linkForm.abhaAddress}
                  onChange={e => setLinkForm({ ...linkForm, abhaAddress: e.target.value })}
                  placeholder="yourname@abdm or yourname@medieasy"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <Button onClick={handleLink} disabled={working || (!linkForm.abhaNumber && !linkForm.abhaAddress)} className="w-full">
                {working ? <Loader2 size={14} className="animate-spin mr-2" /> : <Link2 size={14} className="mr-2" />}
                {working ? 'Linking…' : 'Link ABHA'}
              </Button>
            </div>
          )}

        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default AbhaProfileSection;
