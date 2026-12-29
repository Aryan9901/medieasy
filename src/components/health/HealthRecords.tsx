import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText, Upload, Trash2, Eye, Download, Search, Filter,
  RefreshCw, ChevronDown, AlertCircle, CheckCircle, X,
  FileImage, FilePlus, Stethoscope, FlaskConical, Pill,
  Syringe, Loader2, Shield, Link, ExternalLink, Info,
  Calendar, User, Activity, Heart,
} from 'lucide-react';
import { healthRecordsAPI, abhaAPI } from '../../lib/supabase';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

// ─── Types ────────────────────────────────────────────────────────────────
interface HealthRecord {
  id: string;
  type: string;
  title: string;
  description: string;
  data: Record<string, any>;
  attachments: string[];
  consultation_id?: string;
  doctor_name?: string;
  consultation_date?: string;
  created_at: string;
}

interface ExtractedInfo {
  summary: string;
  conditions: string[];
  medications: string[];
  vitals: Record<string, string>;
  followUp: string | null;
  severity: 'low' | 'medium' | 'high';
  keyFindings: string[];
}

interface AbhaProfile {
  abhaNumber: string | null;
  abhaAddress: string | null;
  name: string | null;
  gender: string | null;
  dob: string | null;
  mobile: string | null;
  state: string | null;
  district: string | null;
}

interface AbhaConsent {
  id: string;
  status: string;
  date_range_from: string;
  date_range_to: string;
  created_at: string;
  purpose: string;
}

// ─── Constants ────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
const STATIC_BASE = API_BASE.replace('/api', '');

const RECORD_TYPES = [
  { value: 'consultation',       label: 'Consultation',       icon: Stethoscope, color: 'blue' },
  { value: 'lab_report',         label: 'Lab Report',         icon: FlaskConical, color: 'green' },
  { value: 'prescription',       label: 'Prescription',       icon: Pill,         color: 'purple' },
  { value: 'symptom_check',      label: 'Symptom Check',      icon: Activity,     color: 'orange' },
  { value: 'vaccination',        label: 'Vaccination',        icon: Syringe,      color: 'teal' },
  { value: 'imaging',            label: 'Imaging / Scan',     icon: FileImage,    color: 'pink' },
  { value: 'discharge_summary',  label: 'Discharge Summary',  icon: FileText,     color: 'red' },
  { value: 'other',              label: 'Other',              icon: FilePlus,     color: 'gray' },
];

function typeConfig(type: string) {
  return RECORD_TYPES.find((t) => t.value === type) || RECORD_TYPES[RECORD_TYPES.length - 1];
}

function severityColor(sev?: string) {
  if (sev === 'high')   return 'text-red-600 bg-red-50';
  if (sev === 'medium') return 'text-yellow-600 bg-yellow-50';
  return 'text-green-600 bg-green-50';
}

// ─── Component ────────────────────────────────────────────────────────────
const HealthRecords: React.FC = () => {
  // Records state
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [loading, setLoading]   = useState(false);
  const [search, setSearch]     = useState('');
  const [filterType, setFilterType] = useState('');
  const [total, setTotal]       = useState(0);

  // Upload modal
  const [showUpload, setShowUpload]   = useState(false);
  const [uploading, setUploading]     = useState(false);
  const [uploadForm, setUploadForm]   = useState({
    type: 'consultation',
    title: '',
    description: '',
    data: '',
  });
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // View / extract modal
  const [viewRecord, setViewRecord]     = useState<HealthRecord | null>(null);
  const [extracting, setExtracting]     = useState(false);
  const [extraction, setExtraction]     = useState<ExtractedInfo | null>(null);

  // Edit modal
  const [editRecord, setEditRecord]     = useState<HealthRecord | null>(null);
  const [editForm, setEditForm]         = useState({ title: '', description: '' });
  const [saving, setSaving]             = useState(false);

  // Delete confirm
  const [deleteId, setDeleteId]         = useState<string | null>(null);
  const [deleting, setDeleting]         = useState(false);

  // Toast
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // ABHA state
  const [showAbha, setShowAbha]           = useState(false);
  const [abhaTab, setAbhaTab]             = useState<'create' | 'link' | 'records' | 'consents'>('create');
  const [abhaProfile, setAbhaProfile]     = useState<any | null>(null);
  const [abhaConsents, setAbhaConsents]   = useState<AbhaConsent[]>([]);
  const [abhaRecords, setAbhaRecords]     = useState<any[]>([]);
  const [abhaLoading, setAbhaLoading]     = useState(false);
  const [syncing, setSyncing]             = useState(false);
  // OTP flow
  const [otpStep, setOtpStep]             = useState<'mobile' | 'otp' | 'done'>('mobile');
  const [otpTxnId, setOtpTxnId]           = useState('');
  const [otpForm, setOtpForm]             = useState({ mobile: '', otp: '', name: '', gender: '', dob: '', state: '', district: '' });
  // Link flow
  const [linkForm, setLinkForm]           = useState({ abhaNumber: '', abhaAddress: '', name: '', mobile: '' });

  // ── Fetch records ─────────────────────────────────────────────────────
  const fetchRecords = async () => {
    setLoading(true);
    try {
      const res = await healthRecordsAPI.getAll({
        type: filterType || undefined,
        search: search || undefined,
        limit: 50,
        offset: 0,
      });
      if (res.error) {
        showToast(res.error, 'error');
      } else {
        // apiClient strips the outer wrapper: res.data is either
        // the records array directly OR { data: [], pagination: {} }
        const payload = (res.data as any);
        const records = Array.isArray(payload) ? payload : (payload?.data || []);
        const total   = Array.isArray(payload) ? payload.length : (payload?.pagination?.total || records.length);
        setRecords(records);
        setTotal(total);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRecords(); }, [filterType]);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(fetchRecords, 350);
    return () => clearTimeout(t);
  }, [search]);

  // ── Toast helper ──────────────────────────────────────────────────────
  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ── Upload ────────────────────────────────────────────────────────────
  const handleUpload = async () => {
    if (!uploadForm.title.trim()) {
      showToast('Title is required', 'error');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('type', uploadForm.type);
      fd.append('title', uploadForm.title);
      fd.append('description', uploadForm.description);
      if (uploadForm.data) fd.append('data', uploadForm.data);
      uploadFiles.forEach((f) => fd.append('attachments', f));

      const res = await healthRecordsAPI.create(fd);
      if (res.error) {
        showToast(res.error, 'error');
      } else {
        showToast('Health record saved successfully', 'success');
        setShowUpload(false);
        setUploadForm({ type: 'consultation', title: '', description: '', data: '' });
        setUploadFiles([]);
        fetchRecords();
      }
    } finally {
      setUploading(false);
    }
  };

  // ── Extract AI info ───────────────────────────────────────────────────
  const handleExtract = async (record: HealthRecord) => {
    setViewRecord(record);
    setExtraction(null);
    setExtracting(true);
    try {
      const res = await healthRecordsAPI.extractInfo(record.id);
      if (res.error) {
        showToast(res.error, 'error');
      } else {
        setExtraction((res.data as any)?.extraction || null);
      }
    } finally {
      setExtracting(false);
    }
  };

  // ── Edit ──────────────────────────────────────────────────────────────
  const openEdit = (record: HealthRecord) => {
    setEditRecord(record);
    setEditForm({ title: record.title, description: record.description });
  };

  const handleSaveEdit = async () => {
    if (!editRecord) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', editForm.title);
      fd.append('description', editForm.description);
      const res = await healthRecordsAPI.update(editRecord.id, fd);
      if (res.error) {
        showToast(res.error, 'error');
      } else {
        showToast('Record updated', 'success');
        setEditRecord(null);
        fetchRecords();
      }
    } finally {
      setSaving(false);
    }
  };

  // ── Delete ────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await healthRecordsAPI.delete(deleteId);
      if (res.error) {
        showToast(res.error, 'error');
      } else {
        showToast('Record deleted', 'success');
        setDeleteId(null);
        fetchRecords();
      }
    } finally {
      setDeleting(false);
    }
  };

  // ── ABHA helpers ──────────────────────────────────────────────────────
  const loadAbhaData = async () => {
    setAbhaLoading(true);
    try {
      const [profileRes, consentsRes, recordsRes] = await Promise.all([
        abhaAPI.getProfile(),
        abhaAPI.getConsents(),
        abhaAPI.getRecords(),
      ]);
      if (!profileRes.error) {
        const p = (profileRes.data as any)?.data;
        if (p) setAbhaProfile(p);
      }
      if (!consentsRes.error) setAbhaConsents((consentsRes.data as any)?.data || []);
      if (!recordsRes.error)  setAbhaRecords((recordsRes.data as any)?.data || []);
    } finally {
      setAbhaLoading(false);
    }
  };

  // Send OTP
  const handleSendOtp = async () => {
    if (!otpForm.mobile || otpForm.mobile.length < 10) {
      showToast('Enter a valid 10-digit mobile number', 'error'); return;
    }
    setSyncing(true);
    try {
      const res = await abhaAPI.sendOtp(otpForm.mobile);
      if (res.error) { showToast(res.error, 'error'); return; }
      setOtpTxnId((res.data as any)?.txnId || '');
      setOtpStep('otp');
      showToast('OTP sent! Check the backend console for the OTP (dev mode)', 'success');
    } finally { setSyncing(false); }
  };

  // Verify OTP → create ABHA
  const handleVerifyOtp = async () => {
    if (!otpForm.otp || otpForm.otp.length !== 6) {
      showToast('Enter the 6-digit OTP', 'error'); return;
    }
    setSyncing(true);
    try {
      const res = await abhaAPI.verifyOtp(otpTxnId, otpForm.otp, {
        name: otpForm.name || undefined,
        gender: otpForm.gender || undefined,
        dob: otpForm.dob || undefined,
        mobile: otpForm.mobile,
        state: otpForm.state || undefined,
        district: otpForm.district || undefined,
      });
      if (res.error) { showToast(res.error, 'error'); return; }
      const profile = (res.data as any)?.profile;
      setAbhaProfile(profile);
      setOtpStep('done');
      showToast('ABHA created! Consent auto-approving in a few seconds…', 'success');
      // Poll for consent approval and records (queue processes in ~3-4s)
      setTimeout(async () => {
        await loadAbhaData();
        setAbhaTab('consents');
      }, 1500);
      setTimeout(loadAbhaData, 5000);
      setTimeout(() => { loadAbhaData(); setAbhaTab('records'); }, 9000);
    } finally { setSyncing(false); }
  };

  // Link existing ABHA
  const handleLink = async () => {
    if (!linkForm.abhaNumber && !linkForm.abhaAddress) {
      showToast('Enter ABHA Number or ABHA Address', 'error'); return;
    }
    setSyncing(true);
    try {
      const res = await abhaAPI.link(linkForm);
      if (res.error) { showToast(res.error, 'error'); return; }
      const profile = (res.data as any)?.profile;
      setAbhaProfile(profile);
      showToast('ABHA linked! Consent auto-approving…', 'success');
      setAbhaTab('consents');
      setTimeout(loadAbhaData, 1500);
      setTimeout(loadAbhaData, 5000);
      setTimeout(() => { loadAbhaData(); setAbhaTab('records'); }, 9000);
    } finally { setSyncing(false); }
  };

  const handleFetchConsent = async (consentId: string) => {
    const res = await abhaAPI.fetchHealthInfo(consentId);
    if (res.error) { showToast(res.error, 'error'); return; }
    showToast('Records sync triggered', 'success');
    setTimeout(() => loadAbhaData(), 4000); // wait for queue to process
  };

  // ── Render helpers ────────────────────────────────────────────────────
  const fileURL = (att: string) =>
    att.startsWith('http') ? att : `${STATIC_BASE}/${att}`;

  const colorMap: Record<string, string> = {
    blue:   'bg-blue-100 text-blue-700',
    green:  'bg-green-100 text-green-700',
    purple: 'bg-purple-100 text-purple-700',
    orange: 'bg-orange-100 text-orange-700',
    teal:   'bg-teal-100 text-teal-700',
    pink:   'bg-pink-100 text-pink-700',
    red:    'bg-red-100 text-red-700',
    gray:   'bg-gray-100 text-gray-600',
  };

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-4 right-4 z-50 flex items-center space-x-2 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
              toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Health Records</h2>
          <p className="text-sm text-gray-500 mt-0.5">{total} record{total !== 1 ? 's' : ''} stored</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setShowAbha(true);
              loadAbhaData();
              // If already has profile, go straight to records tab
            }}
            className="border border-blue-200 text-blue-700 hover:bg-blue-50"
          >
            <Shield size={15} className="mr-1.5" />
            ABHA Sync
          </Button>
          <Button size="sm" onClick={() => setShowUpload(true)}>
            <Upload size={15} className="mr-1.5" />
            Upload Record
          </Button>
        </div>
      </div>

      {/* Search & filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search records…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="relative">
          <Filter size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="pl-9 pr-8 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white appearance-none"
          >
            <option value="">All types</option>
            {RECORD_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        </div>
        <button
          onClick={fetchRecords}
          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-600"
          title="Refresh"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Records list */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-gray-400">
          <Loader2 size={28} className="animate-spin mr-3" />
          <span className="text-sm">Loading records…</span>
        </div>
      ) : records.length === 0 ? (
        <Card className="p-12 text-center">
          <FileText className="mx-auto text-gray-300 mb-4" size={56} />
          <p className="text-gray-500 font-medium mb-1">No health records yet</p>
          <p className="text-gray-400 text-sm mb-6">
            Upload lab reports, prescriptions, consultation notes, and more.
          </p>
          <Button onClick={() => setShowUpload(true)}>
            <Upload size={15} className="mr-2" />
            Upload Your First Record
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4">
          {records.map((record) => {
            const cfg = typeConfig(record.type);
            const Icon = cfg.icon;
            return (
              <motion.div
                key={record.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`p-2.5 rounded-lg flex-shrink-0 ${colorMap[cfg.color]}`}>
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-gray-900 text-sm">{record.title}</h3>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colorMap[cfg.color]}`}>
                          {cfg.label}
                        </span>
                      </div>
                      {record.description && (
                        <p className="text-sm text-gray-500 mt-0.5 line-clamp-2">{record.description}</p>
                      )}
                      <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-gray-400">
                        <span className="flex items-center gap-1">
                          <Calendar size={11} />
                          {new Date(record.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric', month: 'short', year: 'numeric',
                          })}
                        </span>
                        {record.doctor_name && (
                          <span className="flex items-center gap-1">
                            <User size={11} />
                            {record.doctor_name}
                          </span>
                        )}
                        {record.attachments?.length > 0 && (
                          <span className="flex items-center gap-1">
                            <FileImage size={11} />
                            {record.attachments.length} file{record.attachments.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      onClick={() => handleExtract(record)}
                      title="View & AI Extract"
                      className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"
                    >
                      <Eye size={16} />
                    </button>
                    <button
                      onClick={() => openEdit(record)}
                      title="Edit"
                      className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
                    >
                      <FileText size={16} />
                    </button>
                    <button
                      onClick={() => setDeleteId(record.id)}
                      title="Delete"
                      className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                {/* Attachments preview */}
                {record.attachments?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3 pl-11">
                    {record.attachments.map((att, i) => {
                      const name = att.split('/').pop() || att;
                      const isImage = /\.(jpg|jpeg|png|webp|gif)$/i.test(name);
                      return (
                        <a
                          key={i}
                          href={fileURL(att)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-full transition-colors"
                        >
                          {isImage ? <FileImage size={11} /> : <FileText size={11} />}
                          {name.length > 20 ? name.slice(0, 17) + '…' : name}
                          <ExternalLink size={10} />
                        </a>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ── Upload Modal ───────────────────────────────────────────────── */}
      <Modal isOpen={showUpload} onClose={() => setShowUpload(false)} title="Upload Health Record" size="md">
        <div className="space-y-4">
          {/* Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Record Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {RECORD_TYPES.map((t) => {
                const Icon = t.icon;
                const active = uploadForm.type === t.value;
                return (
                  <button
                    key={t.value}
                    onClick={() => setUploadForm({ ...uploadForm, type: t.value })}
                    className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-medium transition-all ${
                      active
                        ? `${colorMap[t.color]} border-current`
                        : 'border-gray-200 text-gray-500 hover:border-gray-300'
                    }`}
                  >
                    <Icon size={18} />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={uploadForm.title}
              onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
              placeholder="e.g. Blood Test Report – Jan 2025"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              value={uploadForm.description}
              onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })}
              placeholder="Notes or summary of this record…"
              rows={3}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Extra structured data */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Structured Data <span className="text-xs text-gray-400">(optional JSON)</span>
            </label>
            <textarea
              value={uploadForm.data}
              onChange={(e) => setUploadForm({ ...uploadForm, data: e.target.value })}
              placeholder='{"bp": "120/80", "glucose": "95 mg/dL"}'
              rows={2}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono resize-none"
            />
          </div>

          {/* File upload */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Attachments <span className="text-xs text-gray-400">(PDF, images, Word – up to 5 files)</span>
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 hover:border-blue-400 rounded-lg p-5 text-center cursor-pointer transition-colors"
            >
              <Upload size={24} className="mx-auto text-gray-400 mb-2" />
              <p className="text-sm text-gray-500">Click to browse or drop files here</p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  setUploadFiles((prev) => [...prev, ...files].slice(0, 5));
                }}
              />
            </div>
            {uploadFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {uploadFiles.map((f, i) => (
                  <div key={i} className="flex items-center gap-1.5 bg-gray-100 rounded-full px-3 py-1 text-xs">
                    <FileText size={11} />
                    <span className="max-w-[120px] truncate">{f.name}</span>
                    <button
                      onClick={() => setUploadFiles((prev) => prev.filter((_, j) => j !== i))}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowUpload(false)}>Cancel</Button>
            <Button onClick={handleUpload} disabled={uploading}>
              {uploading ? <Loader2 size={15} className="animate-spin mr-1.5" /> : <Upload size={15} className="mr-1.5" />}
              {uploading ? 'Uploading…' : 'Save Record'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── View / Extract Modal ───────────────────────────────────────── */}
      <Modal
        isOpen={!!viewRecord}
        onClose={() => { setViewRecord(null); setExtraction(null); }}
        title={viewRecord?.title || 'Health Record'}
        size="lg"
      >
        {viewRecord && (
          <div className="space-y-5">
            {/* Meta */}
            <div className="flex flex-wrap gap-3 text-sm">
              <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium ${colorMap[typeConfig(viewRecord.type).color]}`}>
                {React.createElement(typeConfig(viewRecord.type).icon, { size: 14 })}
                {typeConfig(viewRecord.type).label}
              </span>
              <span className="flex items-center gap-1.5 text-gray-500">
                <Calendar size={14} />
                {new Date(viewRecord.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
              {viewRecord.doctor_name && (
                <span className="flex items-center gap-1.5 text-gray-500">
                  <User size={14} />
                  {viewRecord.doctor_name}
                </span>
              )}
            </div>

            {viewRecord.description && (
              <p className="text-sm text-gray-700">{viewRecord.description}</p>
            )}

            {/* Structured data */}
            {viewRecord.data && Object.keys(viewRecord.data).length > 0 && (
              <div className="bg-gray-50 rounded-lg p-4">
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Recorded Data</h4>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(viewRecord.data).map(([k, v]) => (
                    <div key={k} className="bg-white rounded-lg p-2 border border-gray-100">
                      <p className="text-xs text-gray-400 capitalize">{k.replace(/_/g, ' ')}</p>
                      <p className="text-sm font-medium text-gray-800">{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Attachments */}
            {viewRecord.attachments?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Attachments</h4>
                <div className="flex flex-wrap gap-2">
                  {viewRecord.attachments.map((att, i) => {
                    const name = att.split('/').pop() || att;
                    const isImage = /\.(jpg|jpeg|png|webp)$/i.test(name);
                    return (
                      <a
                        key={i}
                        href={fileURL(att)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors"
                      >
                        {isImage ? <FileImage size={14} /> : <Download size={14} />}
                        {name}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI Extraction */}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                  <Activity size={16} className="text-blue-600" />
                  AI Health Insights
                </h4>
                {!extraction && (
                  <Button size="sm" onClick={() => handleExtract(viewRecord)} disabled={extracting}>
                    {extracting
                      ? <><Loader2 size={13} className="animate-spin mr-1.5" />Analyzing…</>
                      : 'Extract Info'}
                  </Button>
                )}
              </div>

              {extracting && (
                <div className="flex items-center gap-3 text-sm text-gray-500 py-4">
                  <Loader2 size={18} className="animate-spin text-blue-500" />
                  Analyzing record with AI…
                </div>
              )}

              {extraction && (
                <div className="space-y-3">
                  {/* Summary */}
                  <div className="bg-blue-50 rounded-lg p-3">
                    <p className="text-sm text-blue-800">{extraction.summary}</p>
                  </div>

                  {/* Severity */}
                  <div className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${severityColor(extraction.severity)}`}>
                    <Heart size={12} />
                    Severity: {extraction.severity?.toUpperCase()}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Conditions */}
                    {extraction.conditions?.length > 0 && (
                      <div className="bg-white border border-gray-100 rounded-lg p-3">
                        <h5 className="text-xs font-semibold text-gray-500 mb-1.5">Conditions</h5>
                        <ul className="space-y-1">
                          {extraction.conditions.map((c, i) => (
                            <li key={i} className="text-sm text-gray-700 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0" />
                              {c}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Medications */}
                    {extraction.medications?.length > 0 && (
                      <div className="bg-white border border-gray-100 rounded-lg p-3">
                        <h5 className="text-xs font-semibold text-gray-500 mb-1.5">Medications</h5>
                        <ul className="space-y-1">
                          {extraction.medications.map((m, i) => (
                            <li key={i} className="text-sm text-gray-700 flex items-center gap-1.5">
                              <Pill size={12} className="text-purple-500 flex-shrink-0" />
                              {m}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Vitals */}
                  {extraction.vitals && Object.keys(extraction.vitals).length > 0 && (
                    <div className="bg-white border border-gray-100 rounded-lg p-3">
                      <h5 className="text-xs font-semibold text-gray-500 mb-2">Vitals</h5>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {Object.entries(extraction.vitals).map(([k, v]) => (
                          <div key={k} className="bg-gray-50 rounded p-2">
                            <p className="text-xs text-gray-400 capitalize">{k.replace(/_/g, ' ')}</p>
                            <p className="text-sm font-semibold text-gray-800">{String(v)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Key findings */}
                  {extraction.keyFindings?.length > 0 && (
                    <div className="bg-yellow-50 rounded-lg p-3">
                      <h5 className="text-xs font-semibold text-yellow-700 mb-1.5 flex items-center gap-1">
                        <Info size={12} /> Key Findings
                      </h5>
                      <ul className="space-y-1">
                        {extraction.keyFindings.map((f, i) => (
                          <li key={i} className="text-sm text-yellow-800">{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Follow-up */}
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

      {/* ── Edit Modal ─────────────────────────────────────────────────── */}
      <Modal isOpen={!!editRecord} onClose={() => setEditRecord(null)} title="Edit Record" size="sm">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
            <input
              type="text"
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditRecord(null)}>Cancel</Button>
            <Button onClick={handleSaveEdit} disabled={saving}>
              {saving ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
              Save Changes
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Delete Confirm Modal ───────────────────────────────────────── */}
      <Modal isOpen={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Record" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            This will permanently delete the record and all its attachments. This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleting ? <Loader2 size={14} className="animate-spin mr-1" /> : <Trash2 size={14} className="mr-1" />}
              Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── ABHA Modal ─────────────────────────────────────────────────── */}
      <Modal isOpen={showAbha} onClose={() => setShowAbha(false)} title="ABHA Health Records Sync" size="lg">
        <div className="space-y-5">

          {/* Mode badge */}
          <div className="flex items-center gap-2">
            <span className="text-xs px-2.5 py-1 rounded-full font-semibold bg-yellow-100 text-yellow-700 border border-yellow-200">
              🔧 Local Dev Mode — no ABDM credentials needed
            </span>
            {abhaProfile && (
              <span className="text-xs px-2.5 py-1 rounded-full font-semibold bg-green-100 text-green-700">
                ✓ ABHA Linked
              </span>
            )}
          </div>

          {/* Tabs */}
          <div className="flex border-b border-gray-200 overflow-x-auto">
            {(['create', 'link', 'records', 'consents'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setAbhaTab(tab)}
                className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                  abhaTab === tab
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab === 'create' ? '➕ Create ABHA' : tab === 'link' ? '🔗 Link ABHA' : tab === 'records' ? '📋 Records' : '🛡 Consents'}
              </button>
            ))}
          </div>

          {/* ── Create tab ── */}
          {abhaTab === 'create' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
                <p className="font-medium mb-1">Create a new ABHA account</p>
                <p className="text-blue-600 text-xs">
                  Enter your mobile number → get OTP in backend console → verify → your ABHA ID is generated instantly.
                  When ABDM credentials arrive, real Aadhaar OTP will be used automatically.
                </p>
              </div>

              {abhaProfile && otpStep !== 'done' && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700">
                  ✓ You already have ABHA: <strong>{abhaProfile.abhaAddress}</strong>
                </div>
              )}

              {otpStep === 'mobile' && !abhaProfile && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                    <input type="text" value={otpForm.name}
                      onChange={(e) => setOtpForm({ ...otpForm, name: e.target.value })}
                      placeholder="As on Aadhaar"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Mobile Number <span className="text-red-500">*</span></label>
                      <input type="tel" value={otpForm.mobile} maxLength={10}
                        onChange={(e) => setOtpForm({ ...otpForm, mobile: e.target.value.replace(/\D/g, '') })}
                        placeholder="10-digit mobile"
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Date of Birth</label>
                      <input type="date" value={otpForm.dob}
                        onChange={(e) => setOtpForm({ ...otpForm, dob: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
                      <select value={otpForm.gender} onChange={(e) => setOtpForm({ ...otpForm, gender: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white">
                        <option value="">Select</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                      <input type="text" value={otpForm.state}
                        onChange={(e) => setOtpForm({ ...otpForm, state: e.target.value })}
                        placeholder="e.g. Maharashtra"
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  </div>
                  <Button onClick={handleSendOtp} disabled={syncing} className="w-full">
                    {syncing ? <Loader2 size={15} className="animate-spin mr-2" /> : null}
                    Send OTP
                  </Button>
                </div>
              )}

              {otpStep === 'otp' && (
                <div className="space-y-3">
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800 flex items-start gap-2">
                    <Info size={14} className="flex-shrink-0 mt-0.5" />
                    <span>OTP printed in the <strong>backend console</strong> (dev mode). In production it goes to <strong>{otpForm.mobile}</strong>.</span>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Enter 6-digit OTP <span className="text-red-500">*</span></label>
                    <input type="text" value={otpForm.otp} maxLength={6}
                      onChange={(e) => setOtpForm({ ...otpForm, otp: e.target.value.replace(/\D/g, '') })}
                      placeholder="______"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 tracking-[0.5em] text-center text-lg font-mono" />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => setOtpStep('mobile')} className="flex-1">← Back</Button>
                    <Button onClick={handleVerifyOtp} disabled={syncing} className="flex-1">
                      {syncing ? <Loader2 size={15} className="animate-spin mr-2" /> : null}
                      Verify & Create ABHA
                    </Button>
                  </div>
                </div>
              )}

              {(otpStep === 'done' || abhaProfile) && (
                <div className="space-y-3">
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-green-700 font-semibold mb-3">
                      <CheckCircle size={18} /> ABHA Account Active
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      {abhaProfile?.abhaNumber && (
                        <div className="bg-white rounded-lg p-2 border border-green-100">
                          <p className="text-gray-400 text-xs mb-0.5">ABHA Number</p>
                          <p className="font-mono font-semibold text-gray-900 text-xs">{abhaProfile.abhaNumber}</p>
                        </div>
                      )}
                      {abhaProfile?.abhaAddress && (
                        <div className="bg-white rounded-lg p-2 border border-green-100">
                          <p className="text-gray-400 text-xs mb-0.5">ABHA Address</p>
                          <p className="font-semibold text-blue-700 text-xs">{abhaProfile.abhaAddress}</p>
                        </div>
                      )}
                      {abhaProfile?.name && (
                        <div className="bg-white rounded-lg p-2 border border-green-100">
                          <p className="text-gray-400 text-xs mb-0.5">Name</p>
                          <p className="font-medium text-gray-900">{abhaProfile.name}</p>
                        </div>
                      )}
                      {abhaProfile?.gender && (
                        <div className="bg-white rounded-lg p-2 border border-green-100">
                          <p className="text-gray-400 text-xs mb-0.5">Gender</p>
                          <p className="font-medium text-gray-900 capitalize">{abhaProfile.gender}</p>
                        </div>
                      )}
                      {abhaProfile?.mobile && (
                        <div className="bg-white rounded-lg p-2 border border-green-100">
                          <p className="text-gray-400 text-xs mb-0.5">Mobile</p>
                          <p className="font-medium text-gray-900">{abhaProfile.mobile}</p>
                        </div>
                      )}
                      {abhaProfile?.state && (
                        <div className="bg-white rounded-lg p-2 border border-green-100">
                          <p className="text-gray-400 text-xs mb-0.5">State</p>
                          <p className="font-medium text-gray-900">{abhaProfile.state}</p>
                        </div>
                      )}
                    </div>
                    <div className="mt-3 pt-3 border-t border-green-200">
                      <p className="text-xs text-green-600 flex items-center gap-1.5">
                        <Info size={12} />
                        {abhaProfile?.mode === 'local'
                          ? '🔧 Local dev mode — will upgrade to real ABDM when credentials arrive'
                          : '✓ Verified with ABDM'}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => { setAbhaTab('consents'); }} className="flex-1">
                      🛡 View Consents
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setAbhaTab('records'); }} className="flex-1">
                      📋 View Records
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Link tab ── */}
          {abhaTab === 'link' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
                Already have an ABHA number or address? Link it to your MediEasy account here.
              </div>
              {abhaProfile ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700">
                  ✓ Already linked: <strong>{abhaProfile.abhaAddress}</strong>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ABHA Number</label>
                    <input type="text" value={linkForm.abhaNumber}
                      onChange={(e) => setLinkForm({ ...linkForm, abhaNumber: e.target.value })}
                      placeholder="XXXX-XXXX-XXXX-XX"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono" />
                  </div>
                  <div className="text-center text-xs text-gray-400">— or —</div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ABHA Address</label>
                    <input type="text" value={linkForm.abhaAddress}
                      onChange={(e) => setLinkForm({ ...linkForm, abhaAddress: e.target.value })}
                      placeholder="yourname@abdm or yourname@medieasy"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Name (optional)</label>
                      <input type="text" value={linkForm.name}
                        onChange={(e) => setLinkForm({ ...linkForm, name: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Mobile (optional)</label>
                      <input type="tel" value={linkForm.mobile}
                        onChange={(e) => setLinkForm({ ...linkForm, mobile: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  </div>
                  <Button onClick={handleLink} disabled={syncing} className="w-full">
                    {syncing ? <Loader2 size={15} className="animate-spin mr-2" /> : <Link size={15} className="mr-2" />}
                    Link ABHA & Request Consent
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* ── Records tab ── */}
          {abhaTab === 'records' && (
            <div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-sm text-gray-500">{abhaRecords.length} record{abhaRecords.length !== 1 ? 's' : ''} synced</span>
                <button onClick={loadAbhaData} className="p-1.5 hover:bg-gray-100 rounded-lg">
                  <RefreshCw size={14} className={abhaLoading ? 'animate-spin' : ''} />
                </button>
              </div>
              {abhaLoading ? (
                <div className="flex items-center justify-center py-10 text-gray-400">
                  <Loader2 size={22} className="animate-spin mr-2" /><span className="text-sm">Loading…</span>
                </div>
              ) : abhaRecords.length === 0 ? (
                <div className="text-center py-10">
                  <FileText size={40} className="mx-auto text-gray-300 mb-3" />
                  <p className="text-sm text-gray-500 mb-1">No ABHA records yet.</p>
                  <p className="text-xs text-gray-400">Create/link ABHA → approve consent → records auto-sync here.</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {abhaRecords.map((rec: any) => (
                    <div key={rec.id} className="border border-gray-200 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-gray-800">{rec.record_type}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${rec.status === 'simulated' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>
                          {rec.status === 'simulated' ? '🔧 Simulated' : '✓ Live'}
                        </span>
                      </div>
                      {rec.hip_id && <p className="text-xs text-gray-400">HIP: {rec.hip_id}</p>}
                      {rec.care_context_ref && <p className="text-xs text-gray-400">Ref: {rec.care_context_ref}</p>}
                      {rec.fhir_bundle?.entry && (
                        <div className="mt-2 space-y-1">
                          {rec.fhir_bundle.entry.slice(0, 2).map((e: any, i: number) => (
                            <p key={i} className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1">
                              {e.resource?.medicationCodeableConcept?.text ||
                               e.resource?.vaccineCode?.text ||
                               e.resource?.code?.text ||
                               e.resource?.type?.text ||
                               e.resource?.resourceType}
                            </p>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-gray-400 mt-1">{new Date(rec.received_at).toLocaleString('en-IN')}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Consents tab ── */}
          {abhaTab === 'consents' && (
            <div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-sm text-gray-500">{abhaConsents.length} consent request{abhaConsents.length !== 1 ? 's' : ''}</span>
                <button onClick={loadAbhaData} className="p-1.5 hover:bg-gray-100 rounded-lg">
                  <RefreshCw size={14} className={abhaLoading ? 'animate-spin' : ''} />
                </button>
              </div>
              {abhaLoading ? (
                <div className="flex items-center justify-center py-10 text-gray-400">
                  <Loader2 size={22} className="animate-spin mr-2" /><span className="text-sm">Loading…</span>
                </div>
              ) : abhaConsents.length === 0 ? (
                <div className="text-center py-10">
                  <Shield size={40} className="mx-auto text-gray-300 mb-3" />
                  <p className="text-sm text-gray-500">No consent requests yet.</p>
                  <p className="text-xs text-gray-400 mt-1">Create or link ABHA to get started.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {abhaConsents.map((c: AbhaConsent) => (
                    <div key={c.id} className="border border-gray-200 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                          c.status === 'GRANTED' ? 'bg-green-100 text-green-700'
                          : c.status === 'DENIED' ? 'bg-red-100 text-red-700'
                          : 'bg-yellow-100 text-yellow-700'}`}>
                          {c.status === 'GRANTED' ? '✓ GRANTED' : c.status === 'DENIED' ? '✗ DENIED' : '⏳ REQUESTED'}
                        </span>
                        <span className="text-xs text-gray-400">{new Date(c.created_at).toLocaleDateString('en-IN')}</span>
                      </div>
                      <p className="text-xs text-gray-500">Period: {c.date_range_from} → {c.date_range_to}</p>
                      {c.status === 'REQUESTED' && (
                        <p className="text-xs text-yellow-600 mt-1 flex items-center gap-1">
                          <Info size={11} /> Auto-approving in dev mode (3s after creation)…
                        </p>
                      )}
                      {c.status === 'GRANTED' && (
                        <div className="mt-2 flex gap-2">
                          <Button size="sm" variant="ghost" className="text-xs" onClick={() => handleFetchConsent(c.id)}>
                            <RefreshCw size={11} className="mr-1" /> Sync Records
                          </Button>
                          <Button size="sm" variant="ghost" className="text-xs" onClick={() => { setAbhaTab('records'); loadAbhaData(); }}>
                            View Records →
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default HealthRecords;
