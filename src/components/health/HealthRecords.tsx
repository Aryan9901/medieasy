/**
 * HealthRecords — unified health records + ABHA management
 *
 * Industry-standard layout (similar to ABHA app / Practo / Apollo 247):
 *
 *  ┌─────────────────────────────────────────────────────┐
 *  │  ABHA Identity Card  (always visible at top)        │
 *  │  Shows ABHA number, address, status badge           │
 *  │  "Setup ABHA" CTA if not linked yet                 │
 *  ├─────────────────────────────────────────────────────┤
 *  │  ABHA Records  (from ABDM network, if consented)    │
 *  │  OPConsultation | DiagnosticReport | Prescription … │
 *  ├─────────────────────────────────────────────────────┤
 *  │  My Records  (manually uploaded)                    │
 *  │  Upload | Search | Filter | AI Extract              │
 *  └─────────────────────────────────────────────────────┘
 *
 * ABHA setup modal — step-by-step wizard:
 *   Step 1: Choose — Create new | Link existing
 *   Step 2 (create): Enter mobile → OTP → profile details
 *   Step 2 (link):   Enter ABHA number or @address
 *   Step 3: Done — shows ABHA card, consent auto-requested
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText, Upload, Trash2, Eye, Download, Search, Filter,
  RefreshCw, ChevronDown, AlertCircle, CheckCircle, X,
  FileImage, FilePlus, Stethoscope, FlaskConical, Pill,
  Syringe, Loader2, Shield, Link2, ExternalLink, Info,
  Calendar, User, Activity, Heart, Phone, MapPin,
  Sparkles, ArrowRight, QrCode, BadgeCheck, Clock,
} from 'lucide-react';
import { healthRecordsAPI, abhaAPI } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

// ─── Types ────────────────────────────────────────────────────────────────
interface HealthRecord {
  id: string; type: string; title: string; description: string;
  data: Record<string, unknown>; attachments: string[];
  consultation_id?: string; doctor_name?: string;
  consultation_date?: string; created_at: string;
}

interface ExtractedInfo {
  summary: string; conditions: string[]; medications: string[];
  vitals: Record<string, string>; followUp: string | null;
  severity: 'low' | 'medium' | 'high'; keyFindings: string[];
}

interface AbhaProfile {
  id?: string; abhaNumber: string | null; abhaAddress: string | null;
  name: string | null; gender: string | null; dob: string | null;
  mobile: string | null; state: string | null; district: string | null;
  mode?: string; linkedAt?: string;
}

interface AbhaConsent {
  id: string; status: string; date_range_from: string;
  date_range_to: string; created_at: string; purpose: string;
}

// ─── Constants ────────────────────────────────────────────────────────────
const RECORD_TYPES = [
  { value: 'consultation', label: 'Consultation', icon: Stethoscope, color: 'blue' },
  { value: 'lab_report', label: 'Lab Report', icon: FlaskConical, color: 'green' },
  { value: 'prescription', label: 'Prescription', icon: Pill, color: 'purple' },
  { value: 'symptom_check', label: 'Symptom Check', icon: Activity, color: 'orange' },
  { value: 'vaccination', label: 'Vaccination', icon: Syringe, color: 'teal' },
  { value: 'imaging', label: 'Imaging / Scan', icon: FileImage, color: 'pink' },
  { value: 'discharge_summary', label: 'Discharge Summary', icon: FileText, color: 'red' },
  { value: 'other', label: 'Other', icon: FilePlus, color: 'gray' },
];

const FHIR_TYPE_LABELS: Record<string, string> = {
  OPConsultation: 'Outpatient Consultation',
  DiagnosticReport: 'Diagnostic / Lab Report',
  Prescription: 'Prescription',
  ImmunizationRecord: 'Immunisation Record',
  DischargeSummary: 'Discharge Summary',
  HealthDocumentRecord: 'Health Document',
};

const colorMap: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-700', green: 'bg-green-100 text-green-700',
  purple: 'bg-purple-100 text-purple-700', orange: 'bg-orange-100 text-orange-700',
  teal: 'bg-teal-100 text-teal-700', pink: 'bg-pink-100 text-pink-700',
  red: 'bg-red-100 text-red-700', gray: 'bg-gray-100 text-gray-600',
};

function typeCfg(type: string) {
  return RECORD_TYPES.find(t => t.value === type) || RECORD_TYPES[RECORD_TYPES.length - 1];
}
function severityColor(s?: string) {
  if (s === 'high') return 'text-red-600 bg-red-50';
  if (s === 'medium') return 'text-yellow-600 bg-yellow-50';
  return 'text-green-600 bg-green-50';
}
function formatAttachmentName(att: string) {
  return att.replace(/\\/g, '/').split('/').pop() || att;
}

// ─── Component ────────────────────────────────────────────────────────────
const HealthRecords: React.FC<{ abhaOnly?: boolean }> = ({ abhaOnly = false }) => {
  const { user } = useAuth();

  // ── Records state ────────────────────────────────────────────────────
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [total, setTotal] = useState(0);

  // ── Upload modal ─────────────────────────────────────────────────────
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadForm, setUploadForm] = useState({ type: 'consultation', title: '', description: '', data: '' });
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── View / AI extract modal ───────────────────────────────────────────
  const [viewRecord, setViewRecord] = useState<HealthRecord | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extraction, setExtraction] = useState<ExtractedInfo | null>(null);

  // ── Edit / Delete ────────────────────────────────────────────────────
  const [editRecord, setEditRecord] = useState<HealthRecord | null>(null);
  const [editForm, setEditForm] = useState({ title: '', description: '' });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ── Toast ─────────────────────────────────────────────────────────────
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // ── ABHA state ───────────────────────────────────────────────────────
  const [abhaProfile, setAbhaProfile] = useState<AbhaProfile | null>(null);
  const [abhaConsents, setAbhaConsents] = useState<AbhaConsent[]>([]);
  const [abhaRecords, setAbhaRecords] = useState<unknown[]>([]);
  const [abhaLoading, setAbhaLoading] = useState(false);

  // ABHA setup wizard
  const [showAbhaSetup, setShowAbhaSetup] = useState(false);
  const [abhaStep, setAbhaStep] = useState<'choose' | 'create_mobile' | 'create_otp' | 'create_details' | 'link' | 'done'>('choose');
  const [otpTxnId, setOtpTxnId] = useState('');
  const [abhaWorking, setAbhaWorking] = useState(false);
  const [createForm, setCreateForm] = useState({ mobile: '', otp: '', name: user?.name || '', gender: '', dob: '', state: '', district: '' });
  const [linkForm, setLinkForm] = useState({ abhaNumber: '', abhaAddress: '', name: '', mobile: '' });

  // ── Load ABHA data ────────────────────────────────────────────────────
  const loadAbha = useCallback(async () => {
    setAbhaLoading(true);
    try {
      const [pr, cr, rr] = await Promise.all([
        abhaAPI.getProfile(), abhaAPI.getConsents(), abhaAPI.getRecords(),
      ]);
      if (!pr.error) setAbhaProfile((pr.data as { data: AbhaProfile })?.data || null);
      if (!cr.error) setAbhaConsents((cr.data as { data: AbhaConsent[] })?.data || []);
      if (!rr.error) setAbhaRecords((rr.data as { data: unknown[] })?.data || []);
    } finally { setAbhaLoading(false); }
  }, []);

  // ── Load records ──────────────────────────────────────────────────────
  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await healthRecordsAPI.getAll({
        type: filterType || undefined, search: search || undefined, limit: 50,
      });
      if (res.error) { showToast(res.error, 'error'); return; }
      const p = res.data as { data: HealthRecord[]; pagination: { total: number } };
      setRecords(Array.isArray(p) ? p : (p?.data || []));
      setTotal(Array.isArray(p) ? p.length : (p?.pagination?.total || 0));
    } finally { setLoading(false); }
  }, [filterType, search]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);
  useEffect(() => { loadAbha(); }, [loadAbha]);

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ── Upload ────────────────────────────────────────────────────────────
  const handleUpload = async () => {
    if (!uploadForm.title.trim()) { showToast('Title is required', 'error'); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('type', uploadForm.type);
      fd.append('title', uploadForm.title);
      fd.append('description', uploadForm.description);
      if (uploadForm.data) fd.append('data', uploadForm.data);
      uploadFiles.forEach(f => fd.append('attachments', f));
      const res = await healthRecordsAPI.create(fd);
      if (res.error) { showToast(res.error, 'error'); return; }
      showToast('Record saved successfully', 'success');
      setShowUpload(false);
      setUploadForm({ type: 'consultation', title: '', description: '', data: '' });
      setUploadFiles([]);
      fetchRecords();
    } finally { setUploading(false); }
  };

  // ── AI Extract ────────────────────────────────────────────────────────
  const handleExtract = async (record: HealthRecord) => {
    setViewRecord(record); setExtraction(null); setExtracting(true);
    try {
      const res = await healthRecordsAPI.extractInfo(record.id);
      if (!res.error) {
        const payload = res.data as {
          data?: { extraction?: ExtractedInfo };
          extraction?: ExtractedInfo;
        };
        setExtraction(payload?.data?.extraction || payload?.extraction || null);
      } else {
        showToast(res.error, 'error');
      }
    } finally { setExtracting(false); }
  };

  // ── Open attachment via authenticated blob fetch ──────────────────────
  const handleOpenAttachment = async (att: string) => {
    const res = await healthRecordsAPI.fetchAttachmentBlob(att);
    if (res.error || !res.url) {
      showToast(res.error || 'Could not open attachment', 'error');
      return;
    }
    window.open(res.url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(res.url!), 60_000);
  };

  // ── Edit ──────────────────────────────────────────────────────────────
  const handleSaveEdit = async () => {
    if (!editRecord) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', editForm.title);
      fd.append('description', editForm.description);
      const res = await healthRecordsAPI.update(editRecord.id, fd);
      if (res.error) { showToast(res.error, 'error'); return; }
      showToast('Record updated', 'success');
      setEditRecord(null); fetchRecords();
    } finally { setSaving(false); }
  };

  // ── Delete ────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await healthRecordsAPI.delete(deleteId);
      if (res.error) { showToast(res.error, 'error'); return; }
      showToast('Record deleted', 'success');
      setDeleteId(null); fetchRecords();
    } finally { setDeleting(false); }
  };

  // ── ABHA wizard handlers ──────────────────────────────────────────────
  const handleSendOtp = async () => {
    if (createForm.mobile.length < 10) { showToast('Enter a valid 10-digit mobile number', 'error'); return; }
    setAbhaWorking(true);
    try {
      const res = await abhaAPI.sendOtp(createForm.mobile);
      if (res.error) { showToast(res.error, 'error'); return; }
      setOtpTxnId((res.data as { txnId: string })?.txnId || '');
      setAbhaStep('create_otp');
      showToast('OTP sent! Check backend console (dev mode)', 'success');
    } finally { setAbhaWorking(false); }
  };

  const handleVerifyOtp = async () => {
    if (createForm.otp.length !== 6) { showToast('Enter the 6-digit OTP', 'error'); return; }
    // If we have extra details, skip to verify; otherwise show details form
    setAbhaStep('create_details');
  };

  const handleCreateAbha = async () => {
    setAbhaWorking(true);
    try {
      const res = await abhaAPI.verifyOtp(otpTxnId, createForm.otp, {
        name: createForm.name || user?.name,
        gender: createForm.gender || undefined,
        dob: createForm.dob || undefined,
        mobile: createForm.mobile,
        state: createForm.state || undefined,
        district: createForm.district || undefined,
      });
      if (res.error) { showToast(res.error, 'error'); return; }
      const profile = (res.data as { profile: AbhaProfile })?.profile;
      if (profile) setAbhaProfile(profile);
      setAbhaStep('done');
      showToast(
        (res.data as { message: string })?.message?.includes('Existing')
          ? 'Existing ABHA found and linked to your account!'
          : 'ABHA created successfully!',
        'success'
      );
      setTimeout(loadAbha, 1500);
      setTimeout(loadAbha, 6000);
    } finally { setAbhaWorking(false); }
  };

  const handleLinkAbha = async () => {
    if (!linkForm.abhaNumber && !linkForm.abhaAddress) {
      showToast('Enter ABHA number or ABHA address', 'error'); return;
    }
    setAbhaWorking(true);
    try {
      const res = await abhaAPI.link(linkForm);
      if (res.error) { showToast(res.error, 'error'); return; }
      const profile = (res.data as { profile: AbhaProfile })?.profile;
      if (profile) setAbhaProfile(profile);
      setAbhaStep('done');
      showToast('ABHA linked successfully!', 'success');
      setTimeout(loadAbha, 1500);
      setTimeout(loadAbha, 6000);
    } finally { setAbhaWorking(false); }
  };

  const handleFetchConsent = async (consentId: string) => {
    const res = await abhaAPI.fetchHealthInfo(consentId);
    if (res.error) { showToast(res.error, 'error'); return; }
    showToast('Records sync triggered', 'success');
    setTimeout(loadAbha, 5000);
  };

  // ── Render ────────────────────────────────────────────────────────────
  // abhaOnly mode — used by ProfilePage Records tab
  if (abhaOnly) {
    return (
      <div className="space-y-5">
        {/* Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
              className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
              {toast.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
              {toast.msg}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ABHA card compact */}
        {abhaProfile ? (
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-xl p-4 text-white">
            <div className="flex items-center gap-3">
              <BadgeCheck size={20} className="text-green-300" />
              <div>
                <p className="font-bold text-sm">{abhaProfile.abhaAddress}</p>
                {abhaProfile.abhaNumber && <p className="text-blue-200 text-xs font-mono">{abhaProfile.abhaNumber}</p>}
              </div>
              <button onClick={loadAbha} className="ml-auto p-1.5 bg-white/10 rounded-lg hover:bg-white/20">
                <RefreshCw size={14} className={abhaLoading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-blue-50 rounded-xl p-4 text-center border border-blue-200">
            <Shield size={28} className="mx-auto text-blue-400 mb-2" />
            <p className="text-sm text-gray-600 font-medium">No ABHA linked</p>
            <p className="text-xs text-gray-400 mt-1">Go to Profile → ABHA ID to set up</p>
          </div>
        )}

        {/* ABHA Records */}
        {abhaProfile && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-gray-800 flex items-center gap-2">
                <Sparkles size={15} className="text-indigo-500" />
                Records ({abhaRecords.length})
              </h3>
              <button onClick={loadAbha} className="p-1.5 hover:bg-gray-100 rounded-lg">
                <RefreshCw size={14} className={abhaLoading ? 'animate-spin text-blue-500' : 'text-gray-400'} />
              </button>
            </div>

            {abhaLoading ? (
              <div className="flex items-center justify-center py-8"><Loader2 size={20} className="animate-spin text-blue-500" /></div>
            ) : abhaRecords.length === 0 ? (
              <div className="bg-gray-50 rounded-xl p-5 text-center">
                {abhaConsents.some(c => c.status === 'GRANTED') ? (
                  <p className="text-sm text-gray-500">No records received yet.</p>
                ) : (
                  <>
                    <Clock size={24} className="mx-auto text-yellow-400 mb-2" />
                    <p className="text-sm text-gray-600">Consent pending — auto-approving…</p>
                    <Button size="sm" variant="ghost" className="mt-2" onClick={loadAbha}>
                      <RefreshCw size={12} className="mr-1" /> Refresh
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {(abhaRecords as Record<string, unknown>[]).map(rec => (
                  <div key={rec.id as string} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-semibold text-indigo-700">
                        {FHIR_TYPE_LABELS[rec.record_type as string] || String(rec.record_type)}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${rec.status === 'simulated' ? 'bg-yellow-50 text-yellow-600' : 'bg-green-50 text-green-600'}`}>
                        {rec.status as string}
                      </span>
                    </div>
                    {Boolean(rec.hip_id) && <p className="text-xs text-gray-400">HIP: {String(rec.hip_id)}</p>}
                    <p className="text-xs text-gray-400 mt-1">
                      {new Date(rec.received_at as string).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Consents */}
            {abhaConsents.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Consents</h4>
                <div className="space-y-2">
                  {abhaConsents.map(c => (
                    <div key={c.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl text-xs">
                      <span className={`font-semibold px-2 py-0.5 rounded-full ${c.status === 'GRANTED' ? 'bg-green-100 text-green-700' :
                          c.status === 'DENIED' ? 'bg-red-100 text-red-700' :
                            'bg-yellow-100 text-yellow-700'}`}>
                        {c.status}
                      </span>
                      <span className="text-gray-400">{c.date_range_from} → {c.date_range_to}</span>
                      {c.status === 'GRANTED' && (
                        <Button size="sm" variant="ghost" className="text-xs py-0.5 h-auto"
                          onClick={() => handleFetchConsent(c.id)}>
                          <RefreshCw size={11} className="mr-1" /> Sync
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">{/* Container provided by App.tsx */}

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
            className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}
          >
            {toast.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── ABHA Identity Section ─────────────────────────────────────── */}
      <div>
        <h2 className="text-base font-semibold text-gray-700 mb-3 flex items-center gap-2">
          <Shield size={16} className="text-blue-600" /> ABHA Health Identity
        </h2>

        {abhaProfile ? (
          /* ── Linked ABHA Card ── */
          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-5 text-white relative overflow-hidden">
            {/* Background pattern */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute top-0 right-0 w-40 h-40 rounded-full bg-white -translate-y-10 translate-x-10" />
              <div className="absolute bottom-0 left-0 w-32 h-32 rounded-full bg-white translate-y-10 -translate-x-10" />
            </div>

            <div className="relative">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <BadgeCheck size={18} className="text-green-300" />
                    <span className="text-green-300 text-xs font-semibold uppercase tracking-wide">
                      {abhaProfile.mode === 'local' ? 'Dev Mode' : 'ABDM Verified'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold">{abhaProfile.name || user?.name}</h3>
                  {abhaProfile.gender && (
                    <p className="text-blue-200 text-xs capitalize">{abhaProfile.gender}{abhaProfile.dob ? ` · ${abhaProfile.dob}` : ''}</p>
                  )}
                </div>
                <div className="bg-white/20 rounded-xl p-2.5">
                  <QrCode size={28} className="text-white" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {abhaProfile.abhaNumber && (
                  <div className="bg-white/15 rounded-xl p-3">
                    <p className="text-blue-200 text-xs mb-0.5">ABHA Number</p>
                    <p className="font-mono font-bold text-sm tracking-wider">{abhaProfile.abhaNumber}</p>
                  </div>
                )}
                {abhaProfile.abhaAddress && (
                  <div className="bg-white/15 rounded-xl p-3">
                    <p className="text-blue-200 text-xs mb-0.5">ABHA Address</p>
                    <p className="font-semibold text-sm">{abhaProfile.abhaAddress}</p>
                  </div>
                )}
                {abhaProfile.mobile && (
                  <div className="bg-white/15 rounded-xl p-3 flex items-center gap-2">
                    <Phone size={13} className="text-blue-200" />
                    <div>
                      <p className="text-blue-200 text-xs">Mobile</p>
                      <p className="font-semibold text-sm">{abhaProfile.mobile}</p>
                    </div>
                  </div>
                )}
                {abhaProfile.state && (
                  <div className="bg-white/15 rounded-xl p-3 flex items-center gap-2">
                    <MapPin size={13} className="text-blue-200" />
                    <div>
                      <p className="text-blue-200 text-xs">State</p>
                      <p className="font-semibold text-sm">{abhaProfile.state}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Consent summary */}
              <div className="mt-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {abhaConsents.some(c => c.status === 'GRANTED') ? (
                    <span className="flex items-center gap-1.5 text-xs bg-green-500/30 text-green-200 px-2.5 py-1 rounded-full">
                      <CheckCircle size={11} /> Records access granted
                    </span>
                  ) : abhaConsents.length > 0 ? (
                    <span className="flex items-center gap-1.5 text-xs bg-yellow-500/30 text-yellow-200 px-2.5 py-1 rounded-full">
                      <Clock size={11} /> Consent pending
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs bg-white/20 text-blue-200 px-2.5 py-1 rounded-full">
                      <Info size={11} /> No consent yet
                    </span>
                  )}
                </div>
                <button
                  onClick={() => { setShowAbhaSetup(true); setAbhaStep('done'); }}
                  className="text-xs text-blue-200 hover:text-white underline"
                >
                  Manage →
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ── Setup ABHA CTA ── */
          <div className="border-2 border-dashed border-blue-200 rounded-2xl p-6 text-center bg-blue-50/50">
            <div className="w-14 h-14 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-3">
              <Shield size={28} className="text-blue-600" />
            </div>
            <h3 className="font-semibold text-gray-900 mb-1">Setup your ABHA Health ID</h3>
            <p className="text-sm text-gray-500 mb-4 max-w-sm mx-auto">
              ABHA (Ayushman Bharat Health Account) is India's national health ID.
              Link it to access your complete medical history from any hospital.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mb-4">
              {['Linked to mobile', 'All records in one place', 'Share with any doctor', 'Govt. verified'].map(f => (
                <span key={f} className="text-xs bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full flex items-center gap-1">
                  <CheckCircle size={10} /> {f}
                </span>
              ))}
            </div>
            <Button onClick={() => { setShowAbhaSetup(true); setAbhaStep('choose'); }}>
              <Shield size={15} className="mr-2" /> Setup ABHA
            </Button>
          </div>
        )}
      </div>

      {/* ── ABHA Records (from ABDM network) ──────────────────────────── */}
      {abhaProfile && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-gray-700 flex items-center gap-2">
              <Sparkles size={16} className="text-indigo-500" />
              Records from ABDM Network
              <span className="text-xs font-normal text-gray-400">({abhaRecords.length})</span>
            </h2>
            <button onClick={loadAbha} className="p-1.5 hover:bg-gray-100 rounded-lg">
              <RefreshCw size={14} className={abhaLoading ? 'animate-spin text-blue-500' : 'text-gray-400'} />
            </button>
          </div>

          {abhaLoading ? (
            <div className="flex items-center justify-center py-8 text-gray-400">
              <Loader2 size={20} className="animate-spin mr-2" /><span className="text-sm">Loading…</span>
            </div>
          ) : abhaRecords.length === 0 ? (
            <div className="bg-gray-50 rounded-xl p-5 text-center">
              {abhaConsents.some(c => c.status === 'GRANTED') ? (
                <>
                  <FileText size={28} className="mx-auto text-gray-300 mb-2" />
                  <p className="text-sm text-gray-500">No records received yet.</p>
                  <p className="text-xs text-gray-400 mt-1">Records sync after consent is approved.</p>
                </>
              ) : abhaConsents.some(c => c.status === 'REQUESTED') ? (
                <>
                  <Clock size={28} className="mx-auto text-yellow-400 mb-2" />
                  <p className="text-sm text-gray-600 font-medium">Waiting for consent approval</p>
                  <p className="text-xs text-gray-400 mt-1">Auto-approving in dev mode… (3 seconds after creation)</p>
                  <Button size="sm" variant="ghost" className="mt-3" onClick={loadAbha}>
                    <RefreshCw size={13} className="mr-1" /> Refresh
                  </Button>
                </>
              ) : (
                <>
                  <Shield size={28} className="mx-auto text-gray-300 mb-2" />
                  <p className="text-sm text-gray-500">No consent requested yet.</p>
                  <Button size="sm" className="mt-3" onClick={() => abhaAPI.requestConsent().then(loadAbha)}>
                    Request Records Access
                  </Button>
                </>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(abhaRecords as Record<string, unknown>[]).map((rec) => (
                <div key={rec.id as string} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                        {FHIR_TYPE_LABELS[rec.record_type as string] || rec.record_type as string}
                      </span>
                      {rec.status === 'simulated' && (
                        <span className="ml-1.5 text-xs text-yellow-600 bg-yellow-50 px-2 py-0.5 rounded-full">🔧 Simulated</span>
                      )}
                    </div>
                    <span className="text-xs text-gray-400">{rec.hip_id as string}</span>
                  </div>

                  {/* Show key data from FHIR bundle */}
                  {(() => {
                    const bundle = rec.fhir_bundle as { entry?: { resource: Record<string, unknown> }[] } | undefined;
                    if (!bundle?.entry?.length) return null;
                    return (
                      <div className="space-y-1 mt-2">
                        {bundle.entry.slice(0, 2).map((e, i) => {
                          const r = e.resource;
                          const label = (r.medicationCodeableConcept as Record<string, string>)?.text ||
                            (r.vaccineCode as Record<string, string>)?.text ||
                            (r.code as Record<string, string>)?.text ||
                            (r.type as Record<string, string>)?.text ||
                            r.resourceType as string;
                          return label ? (
                            <p key={i} className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1 truncate">{String(label)}</p>
                          ) : null;
                        })}
                      </div>
                    );
                  })()}
                  <p className="text-xs text-gray-400 mt-2">
                    {new Date(rec.received_at as string).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── My Records ────────────────────────────────────────────────── */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-gray-700 flex items-center gap-2">
            <FileText size={16} className="text-gray-500" />
            My Records
            <span className="text-xs font-normal text-gray-400">({total})</span>
          </h2>
          <Button size="sm" onClick={() => setShowUpload(true)}>
            <Upload size={14} className="mr-1.5" /> Upload Record
          </Button>
        </div>

        {/* Search & filter */}
        <div className="flex flex-col sm:flex-row gap-2 mb-4">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input type="text" placeholder="Search records…" value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div className="relative">
            <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <select value={filterType} onChange={e => setFilterType(e.target.value)}
              className="pl-8 pr-7 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white appearance-none">
              <option value="">All types</option>
              {RECORD_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
          <button onClick={fetchRecords} className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-500">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Records list */}
        {loading ? (
          <div className="flex items-center justify-center py-12 text-gray-400">
            <Loader2 size={24} className="animate-spin mr-2" /><span className="text-sm">Loading…</span>
          </div>
        ) : records.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-xl">
            <FileText size={40} className="mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500 font-medium mb-1">No records yet</p>
            <p className="text-gray-400 text-sm mb-4">Upload lab reports, prescriptions, consultation notes and more.</p>
            <Button size="sm" onClick={() => setShowUpload(true)}>
              <Upload size={14} className="mr-1.5" /> Upload First Record
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {records.map(record => {
              const cfg = typeCfg(record.type);
              const Icon = cfg.icon;
              return (
                <motion.div key={record.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  className="bg-white border border-gray-100 rounded-xl p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={`p-2.5 rounded-lg flex-shrink-0 ${colorMap[cfg.color]}`}>
                        <Icon size={17} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-gray-900 text-sm">{record.title}</h3>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colorMap[cfg.color]}`}>{cfg.label}</span>
                        </div>
                        {record.description && (
                          <p className="text-sm text-gray-500 mt-0.5 line-clamp-1">{record.description}</p>
                        )}
                        <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-400">
                          <span className="flex items-center gap-1"><Calendar size={11} />
                            {new Date(record.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                          {record.doctor_name && <span className="flex items-center gap-1"><User size={11} />{record.doctor_name}</span>}
                          {record.attachments?.length > 0 && (
                            <span className="flex items-center gap-1"><FileImage size={11} />{record.attachments.length} file{record.attachments.length > 1 ? 's' : ''}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => handleExtract(record)} title="View & AI Insights"
                        className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-500 transition-colors">
                        <Eye size={15} />
                      </button>
                      <button onClick={() => { setEditRecord(record); setEditForm({ title: record.title, description: record.description || '' }); }}
                        title="Edit" className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors">
                        <FileText size={15} />
                      </button>
                      <button onClick={() => setDeleteId(record.id)} title="Delete"
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 transition-colors">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Attachments */}
                  {record.attachments?.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3 pl-11">
                      {record.attachments.map((att, i) => {
                        const name = formatAttachmentName(att);
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handleOpenAttachment(att)}
                            className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-full transition-colors"
                          >
                            <FileImage size={11} />
                            {name.length > 20 ? name.slice(0, 17) + '…' : name}
                            <ExternalLink size={10} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* ════════ MODALS ═════════════════════════════════════════════════ */}

      {/* ── Upload Modal ─────────────────────────────────────────────── */}
      <Modal isOpen={showUpload} onClose={() => setShowUpload(false)} title="Upload Health Record" size="md">
        <div className="space-y-4">
          {/* Type picker */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Record Type</label>
            <div className="grid grid-cols-4 gap-2">
              {RECORD_TYPES.map(t => {
                const Icon = t.icon;
                return (
                  <button key={t.value} onClick={() => setUploadForm({ ...uploadForm, type: t.value })}
                    className={`flex flex-col items-center gap-1 p-2 rounded-lg border text-xs font-medium transition-all ${uploadForm.type === t.value ? `${colorMap[t.color]} border-current` : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}>
                    <Icon size={17} />{t.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title <span className="text-red-500">*</span></label>
            <input type="text" value={uploadForm.title} onChange={e => setUploadForm({ ...uploadForm, title: e.target.value })}
              placeholder="e.g. Blood Test Report – Jan 2025"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea value={uploadForm.description} onChange={e => setUploadForm({ ...uploadForm, description: e.target.value })}
              rows={2} placeholder="Notes or summary…"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Structured Data <span className="text-xs text-gray-400">(optional JSON)</span>
            </label>
            <textarea value={uploadForm.data} onChange={e => setUploadForm({ ...uploadForm, data: e.target.value })}
              rows={2} placeholder='{"bp": "120/80", "glucose": "95 mg/dL"}'
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono resize-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Attachments <span className="text-xs text-gray-400">(PDF, images – up to 5)</span>
            </label>
            <div onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-200 hover:border-blue-400 rounded-lg p-4 text-center cursor-pointer transition-colors">
              <Upload size={20} className="mx-auto text-gray-300 mb-1" />
              <p className="text-xs text-gray-400">Click to browse or drop files</p>
              <input ref={fileInputRef} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.txt"
                className="hidden"
                onChange={e => setUploadFiles(prev => [...prev, ...Array.from(e.target.files || [])].slice(0, 5))} />
            </div>
            {uploadFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {uploadFiles.map((f, i) => (
                  <div key={i} className="flex items-center gap-1 bg-gray-100 rounded-full px-2.5 py-1 text-xs">
                    <FileText size={10} /><span className="max-w-[100px] truncate">{f.name}</span>
                    <button onClick={() => setUploadFiles(prev => prev.filter((_, j) => j !== i))} className="text-gray-400 hover:text-red-500 ml-0.5">
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setShowUpload(false)}>Cancel</Button>
            <Button onClick={handleUpload} disabled={uploading}>
              {uploading ? <Loader2 size={14} className="animate-spin mr-1.5" /> : <Upload size={14} className="mr-1.5" />}
              {uploading ? 'Saving…' : 'Save Record'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── View + AI Extract Modal ───────────────────────────────────── */}
      <Modal isOpen={!!viewRecord} onClose={() => { setViewRecord(null); setExtraction(null); }} title={viewRecord?.title || ''} size="lg">
        {viewRecord && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-sm">
              <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium ${colorMap[typeCfg(viewRecord.type).color]}`}>
                {React.createElement(typeCfg(viewRecord.type).icon, { size: 13 })}
                {typeCfg(viewRecord.type).label}
              </span>
              <span className="flex items-center gap-1 text-gray-500 text-xs">
                <Calendar size={12} />
                {new Date(viewRecord.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
              {viewRecord.doctor_name && (
                <span className="flex items-center gap-1 text-gray-500 text-xs"><User size={12} />{viewRecord.doctor_name}</span>
              )}
            </div>

            {viewRecord.description && <p className="text-sm text-gray-700">{viewRecord.description}</p>}

            {viewRecord.data && Object.keys(viewRecord.data).length > 0 && (
              <div className="bg-gray-50 rounded-lg p-3">
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Recorded Values</h4>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(viewRecord.data).map(([k, v]) => (
                    <div key={k} className="bg-white rounded-lg p-2 border border-gray-100">
                      <p className="text-xs text-gray-400 capitalize">{k.replace(/_/g, ' ')}</p>
                      <p className="text-sm font-semibold text-gray-800">{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {viewRecord.attachments?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Attachments</h4>
                <div className="flex flex-wrap gap-2">
                  {viewRecord.attachments.map((att, i) => {
                    const name = formatAttachmentName(att);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleOpenAttachment(att)}
                        className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg"
                      >
                        <Download size={13} />{name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI Insights */}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                  <Sparkles size={15} className="text-indigo-500" /> AI Health Insights
                </h4>
                {!extraction && !extracting && (
                  <Button size="sm" onClick={() => handleExtract(viewRecord)}>Analyze with AI</Button>
                )}
              </div>
              {extracting && (
                <div className="flex items-center gap-2 text-sm text-gray-500 py-3">
                  <Loader2 size={16} className="animate-spin text-indigo-500" /> Analyzing…
                </div>
              )}
              {extraction && (
                <div className="space-y-3">
                  <div className="bg-indigo-50 rounded-lg p-3 text-sm text-indigo-800">{extraction.summary}</div>
                  <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${severityColor(extraction.severity)}`}>
                    <Heart size={11} /> Severity: {extraction.severity?.toUpperCase()}
                  </span>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {extraction.conditions?.length > 0 && (
                      <div className="bg-white border border-gray-100 rounded-lg p-3">
                        <h5 className="text-xs font-semibold text-gray-500 mb-1.5">Conditions</h5>
                        {extraction.conditions.map((c, i) => (
                          <p key={i} className="text-sm text-gray-700 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0" />{c}
                          </p>
                        ))}
                      </div>
                    )}
                    {extraction.medications?.length > 0 && (
                      <div className="bg-white border border-gray-100 rounded-lg p-3">
                        <h5 className="text-xs font-semibold text-gray-500 mb-1.5">Medications</h5>
                        {extraction.medications.map((m, i) => (
                          <p key={i} className="text-sm text-gray-700 flex items-center gap-1.5">
                            <Pill size={11} className="text-purple-400 flex-shrink-0" />{m}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                  {extraction.vitals && Object.keys(extraction.vitals).length > 0 && (
                    <div className="bg-white border border-gray-100 rounded-lg p-3">
                      <h5 className="text-xs font-semibold text-gray-500 mb-2">Vitals</h5>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {Object.entries(extraction.vitals).map(([k, v]) => (
                          <div key={k} className="bg-gray-50 rounded p-2">
                            <p className="text-xs text-gray-400 capitalize">{k.replace(/_/g, ' ')}</p>
                            <p className="text-sm font-semibold">{String(v)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {extraction.followUp && (
                    <div className="bg-green-50 rounded-lg p-3">
                      <h5 className="text-xs font-semibold text-green-700 mb-1">Follow-up</h5>
                      <p className="text-sm text-green-800">{extraction.followUp}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ── Edit Modal ───────────────────────────────────────────────── */}
      <Modal isOpen={!!editRecord} onClose={() => setEditRecord(null)} title="Edit Record" size="sm">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
            <input type="text" value={editForm.title} onChange={e => setEditForm({ ...editForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })}
              rows={3} className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditRecord(null)}>Cancel</Button>
            <Button onClick={handleSaveEdit} disabled={saving}>
              {saving ? <Loader2 size={13} className="animate-spin mr-1" /> : null}Save
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Delete Confirm ───────────────────────────────────────────── */}
      <Modal isOpen={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Record" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">This will permanently delete the record and all attachments.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button onClick={handleDelete} disabled={deleting} className="bg-red-600 hover:bg-red-700 text-white">
              {deleting ? <Loader2 size={13} className="animate-spin mr-1" /> : <Trash2 size={13} className="mr-1" />}Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── ABHA Setup Wizard ─────────────────────────────────────────── */}
      <Modal isOpen={showAbhaSetup} onClose={() => setShowAbhaSetup(false)} title="ABHA Health ID Setup" size="md">
        <div className="space-y-5">
          {/* Dev mode badge */}
          <div className="flex items-center gap-2 p-2.5 bg-yellow-50 rounded-lg border border-yellow-200 text-xs text-yellow-700">
            <Info size={13} />
            <span>Local dev mode — OTP printed in backend terminal. No real SMS sent.</span>
          </div>

          {/* Step: Choose */}
          {abhaStep === 'choose' && (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">How would you like to set up your ABHA?</p>
              <button onClick={() => setAbhaStep('create_mobile')}
                className="w-full flex items-center justify-between p-4 border-2 border-blue-200 hover:border-blue-400 rounded-xl bg-blue-50 hover:bg-blue-100 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
                    <Shield size={20} className="text-white" />
                  </div>
                  <div className="text-left">
                    <p className="font-semibold text-gray-900 text-sm">Create new ABHA</p>
                    <p className="text-xs text-gray-500">Don't have an ABHA yet? Create one with your mobile number.</p>
                  </div>
                </div>
                <ArrowRight size={18} className="text-blue-400 group-hover:text-blue-600" />
              </button>

              <button onClick={() => setAbhaStep('link')}
                className="w-full flex items-center justify-between p-4 border-2 border-gray-200 hover:border-gray-400 rounded-xl hover:bg-gray-50 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gray-700 rounded-full flex items-center justify-center">
                    <Link2 size={20} className="text-white" />
                  </div>
                  <div className="text-left">
                    <p className="font-semibold text-gray-900 text-sm">Link existing ABHA</p>
                    <p className="text-xs text-gray-500">Already have an ABHA number or @abdm address? Link it here.</p>
                  </div>
                </div>
                <ArrowRight size={18} className="text-gray-400 group-hover:text-gray-600" />
              </button>
            </div>
          )}

          {/* Step: Enter mobile */}
          {abhaStep === 'create_mobile' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-blue-600 cursor-pointer" onClick={() => setAbhaStep('choose')}>
                ← Back to options
              </div>
              <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-800">
                <p className="font-medium mb-1">📱 Mobile number is your ABHA anchor</p>
                <p className="text-blue-600 text-xs">Your ABHA will be uniquely tied to this mobile number. If you've created an ABHA with this number before, it will be found and linked automatically.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                <input type="text" value={createForm.name} onChange={e => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="As on Aadhaar" defaultValue={user?.name}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mobile Number <span className="text-red-500">*</span></label>
                <div className="flex gap-2">
                  <span className="flex items-center px-3 bg-gray-50 border border-gray-300 rounded-lg text-sm text-gray-600">+91</span>
                  <input type="tel" value={createForm.mobile} maxLength={10}
                    onChange={e => setCreateForm({ ...createForm, mobile: e.target.value.replace(/\D/g, '') })}
                    placeholder="10-digit mobile"
                    className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              <Button onClick={handleSendOtp} disabled={abhaWorking || createForm.mobile.length < 10} className="w-full">
                {abhaWorking ? <Loader2 size={14} className="animate-spin mr-2" /> : <Phone size={14} className="mr-2" />}
                {abhaWorking ? 'Sending OTP…' : 'Send OTP'}
              </Button>
            </div>
          )}

          {/* Step: Enter OTP */}
          {abhaStep === 'create_otp' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-blue-600 cursor-pointer" onClick={() => setAbhaStep('create_mobile')}>
                ← Back
              </div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800 flex items-start gap-2">
                <Info size={14} className="flex-shrink-0 mt-0.5" />
                <span>OTP printed in <strong>backend terminal</strong> (dev mode). In production it goes to <strong>+91 {createForm.mobile}</strong>.</span>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Enter 6-digit OTP</label>
                <input type="text" value={createForm.otp} maxLength={6}
                  onChange={e => setCreateForm({ ...createForm, otp: e.target.value.replace(/\D/g, '') })}
                  placeholder="● ● ● ● ● ●"
                  className="w-full px-3 py-3 text-center text-xl font-mono tracking-[1em] border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <Button onClick={handleVerifyOtp} disabled={createForm.otp.length !== 6} className="w-full">
                Continue →
              </Button>
              <button onClick={handleSendOtp} className="w-full text-xs text-blue-600 hover:underline text-center">
                Resend OTP
              </button>
            </div>
          )}

          {/* Step: Profile details */}
          {abhaStep === 'create_details' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">Optional — add details to your ABHA profile:</p>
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
              <div className="flex gap-2">
                <Button variant="ghost" onClick={handleCreateAbha} disabled={abhaWorking} className="flex-1">
                  Skip & Create
                </Button>
                <Button onClick={handleCreateAbha} disabled={abhaWorking} className="flex-1">
                  {abhaWorking ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
                  {abhaWorking ? 'Creating…' : 'Create ABHA'}
                </Button>
              </div>
            </div>
          )}

          {/* Step: Link */}
          {abhaStep === 'link' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-blue-600 cursor-pointer" onClick={() => setAbhaStep('choose')}>
                ← Back
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ABHA Number</label>
                <input type="text" value={linkForm.abhaNumber}
                  onChange={e => setLinkForm({ ...linkForm, abhaNumber: e.target.value })}
                  placeholder="XXXX-XXXX-XXXX-XX"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono" />
              </div>
              <div className="text-center text-xs text-gray-400">— or —</div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ABHA Address</label>
                <input type="text" value={linkForm.abhaAddress}
                  onChange={e => setLinkForm({ ...linkForm, abhaAddress: e.target.value })}
                  placeholder="yourname@abdm or yourname@medieasy"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <Button onClick={handleLinkAbha} disabled={abhaWorking || (!linkForm.abhaNumber && !linkForm.abhaAddress)} className="w-full">
                {abhaWorking ? <Loader2 size={14} className="animate-spin mr-2" /> : <Link2 size={14} className="mr-2" />}
                {abhaWorking ? 'Linking…' : 'Link ABHA'}
              </Button>
            </div>
          )}

          {/* Step: Done */}
          {abhaStep === 'done' && abhaProfile && (
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <div className="flex items-center gap-2 text-green-700 font-semibold mb-3">
                  <BadgeCheck size={20} /> ABHA Account Active
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {abhaProfile.abhaNumber && (
                    <div className="bg-white rounded-lg p-2 border border-green-100">
                      <p className="text-gray-400 text-xs">ABHA Number</p>
                      <p className="font-mono font-bold text-xs">{abhaProfile.abhaNumber}</p>
                    </div>
                  )}
                  {abhaProfile.abhaAddress && (
                    <div className="bg-white rounded-lg p-2 border border-green-100">
                      <p className="text-gray-400 text-xs">ABHA Address</p>
                      <p className="font-semibold text-xs text-blue-700">{abhaProfile.abhaAddress}</p>
                    </div>
                  )}
                  {abhaProfile.name && (
                    <div className="bg-white rounded-lg p-2 border border-green-100">
                      <p className="text-gray-400 text-xs">Name</p>
                      <p className="font-semibold text-xs">{abhaProfile.name}</p>
                    </div>
                  )}
                  {abhaProfile.mobile && (
                    <div className="bg-white rounded-lg p-2 border border-green-100">
                      <p className="text-gray-400 text-xs">Mobile</p>
                      <p className="font-semibold text-xs">{abhaProfile.mobile}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Consent status */}
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-gray-700">Consent Status</h4>
                {abhaConsents.length === 0 ? (
                  <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-500 flex items-center gap-2">
                    <Loader2 size={12} className="animate-spin" /> Loading consent status…
                  </div>
                ) : abhaConsents.map(c => (
                  <div key={c.id} className="bg-gray-50 rounded-lg p-3 flex items-center justify-between">
                    <div>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${c.status === 'GRANTED' ? 'bg-green-100 text-green-700' :
                          c.status === 'DENIED' ? 'bg-red-100 text-red-700' :
                            'bg-yellow-100 text-yellow-700'}`}>
                        {c.status === 'GRANTED' ? '✓ Granted' : c.status === 'DENIED' ? '✗ Denied' : '⏳ Pending'}
                      </span>
                      {c.status === 'REQUESTED' && (
                        <p className="text-xs text-gray-400 mt-1">Auto-approving in dev mode…</p>
                      )}
                    </div>
                    {c.status === 'GRANTED' && (
                      <Button size="sm" variant="ghost" onClick={() => handleFetchConsent(c.id)} className="text-xs">
                        <RefreshCw size={11} className="mr-1" /> Sync Records
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <Button className="w-full" onClick={() => setShowAbhaSetup(false)}>
                <CheckCircle size={15} className="mr-2" /> Done
              </Button>
            </div>
          )}

          {abhaStep === 'done' && !abhaProfile && (
            <div className="text-center py-6">
              <Loader2 size={24} className="animate-spin text-blue-500 mx-auto mb-2" />
              <p className="text-sm text-gray-500">Loading your ABHA profile…</p>
            </div>
          )}
        </div>
      </Modal>

    </div>
  );
};

export default HealthRecords;
