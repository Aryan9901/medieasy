/**
 * ProfilePage — Apollo 247 / Practo inspired patient profile
 *
 * Tabs:
 *  - Overview   : stats card + quick links
 *  - Personal   : editable info form
 *  - ABHA       : dedicated ABHA section (AbhaProfileSection)
 *  - Records    : ABHA-linked records only (not manual uploads)
 *  - Security   : password / sessions
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User, Phone, MapPin, Calendar, Shield, Lock,
  Edit3, Save, X, Mail, CheckCircle, Heart,
  BadgeCheck, ChevronRight, FileText, Activity,
  Stethoscope, Award, Clock,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { authAPI, abhaAPI, healthRecordsAPI } from '../../lib/supabase';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import AbhaProfileSection from './AbhaProfileSection';
import HealthRecords from '../health/HealthRecords';

type Tab = 'overview' | 'personal' | 'abha' | 'records' | 'security';

interface ProfilePageProps {
  defaultTab?: Tab;
  onNavigate?: (tab: string) => void;
}

const ProfilePage: React.FC<ProfilePageProps> = ({ defaultTab = 'overview', onNavigate }) => {
  const { user, updateProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>(defaultTab);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [abhaLinked, setAbhaLinked] = useState(false);
  const [recordsCount, setRecordsCount] = useState(0);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [changingPw, setChangingPw] = useState(false);
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    location: user?.location || '',
    age: user?.age ? String(user.age) : '',
    gender: user?.gender || '',
    language: user?.language || 'en',
  });
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    setForm({
      name: user?.name || '',
      phone: user?.phone || '',
      location: user?.location || '',
      age: user?.age ? String(user.age) : '',
      gender: user?.gender || '',
      language: user?.language || 'en',
    });
  }, [user]);

  useEffect(() => {
    let active = true;
    abhaAPI.getProfile().then((res) => {
      if (active) setAbhaLinked(!res.error && Boolean((res.data as { data?: unknown })?.data));
    });
    healthRecordsAPI.getAll({ limit: 1 }).then((res) => {
      if (!active || res.error) return;
      const total = (res.data as { pagination?: { total?: number } })?.pagination?.total;
      if (typeof total === 'number') setRecordsCount(total);
    });
    return () => {
      active = false;
    };
  }, [activeTab]);

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { error } = await updateProfile({
        name: form.name,
        phone: form.phone || undefined,
        location: form.location || undefined,
        age: form.age ? Number(form.age) : undefined,
        gender: (form.gender || undefined) as 'male' | 'female' | 'other' | undefined,
        language: form.language,
      });
      if (error) { showToast(String(error), 'error'); return; }
      showToast('Profile updated', 'success');
      setEditing(false);
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => {
    setForm({
      name: user?.name || '',
      phone: user?.phone || '',
      location: user?.location || '',
      age: user?.age ? String(user.age) : '',
      gender: user?.gender || '',
      language: user?.language || 'en',
    });
    setEditing(false);
  };

  const handleChangePassword = async () => {
    if (!pwForm.currentPassword || pwForm.newPassword.length < 6) {
      showToast('New password must be at least 6 characters', 'error');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('New passwords do not match', 'error');
      return;
    }
    setChangingPw(true);
    try {
      const res = await authAPI.changePassword(pwForm.currentPassword, pwForm.newPassword);
      if (res.error) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Password changed successfully', 'success');
      setShowPasswordModal(false);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } finally {
      setChangingPw(false);
    }
  };

  const completionItems = [
    { label: 'Name', done: !!user?.name },
    { label: 'Mobile', done: !!user?.phone },
    { label: 'Location', done: !!user?.location },
    { label: 'Age', done: !!user?.age },
    { label: 'Gender', done: !!user?.gender },
    { label: 'ABHA ID', done: abhaLinked },
  ];
  const completionPct = Math.round(
    (completionItems.filter((i) => i.done).length / completionItems.length) * 100
  );

  const initials = (user?.name || 'U').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

  const roleColor = {
    customer: 'bg-blue-100 text-blue-700',
    doctor: 'bg-green-100 text-green-700',
    manager: 'bg-purple-100 text-purple-700',
  }[user?.role || 'customer'];

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'personal', label: 'Personal', icon: User },
    { id: 'abha', label: 'ABHA ID', icon: Shield },
    { id: 'records', label: 'ABHA Records', icon: FileText },
    { id: 'security', label: 'Security', icon: Lock },
  ];

  return (
    <div className="space-y-6">{/* Removed max-w, container provides consistent width */}

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
            <CheckCircle size={15} /> {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Profile Hero ─────────────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 rounded-3xl p-8 text-white relative overflow-hidden shadow-xl">
        {/* Decorative circles */}
        <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-36 h-36 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex items-start gap-5">
          {/* Avatar */}
          <div className="w-24 h-24 rounded-3xl bg-white/20 backdrop-blur-sm border-2 border-white/40 flex items-center justify-center text-3xl font-bold flex-shrink-0 shadow-lg">
            {initials}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h1 className="text-2xl font-bold leading-tight mb-1">{user?.name}</h1>
                <span className={`text-xs px-2.5 py-1 rounded-full font-semibold capitalize inline-block ${roleColor}`}>
                  {user?.role}
                </span>
              </div>
              <button onClick={() => setActiveTab('abha')}
                className="bg-white/20 hover:bg-white/30 rounded-2xl p-3 transition-all flex-shrink-0 backdrop-blur-sm border border-white/30"
                title="ABHA">
                <BadgeCheck size={22} />
              </button>
            </div>
            <p className="text-blue-100 text-sm mt-2 truncate flex items-center gap-2">
              <Mail size={14} className="flex-shrink-0" />
              {user?.email}
            </p>
            <div className="flex flex-wrap gap-4 mt-3 text-sm text-blue-100">
              {user?.phone && <span className="flex items-center gap-1.5"><Phone size={13} />{user.phone}</span>}
              {user?.location && <span className="flex items-center gap-1.5"><MapPin size={13} />{user.location}</span>}
              {user?.age && <span className="flex items-center gap-1.5"><Calendar size={13} />{user.age} yrs</span>}
            </div>
          </div>
        </div>

        {/* Stats row */}
        <div className="relative mt-6 grid grid-cols-3 gap-3">
          {[
            { label: 'Role', value: (user?.role || '').replace(/^./, c => c.toUpperCase()) },
            { label: 'Language', value: user?.language === 'hi' ? 'हिंदी' : 'English' },
            { label: 'Gender', value: (user?.gender || '—').replace(/^./, c => c.toUpperCase()) },
          ].map(s => (
            <div key={s.label} className="bg-white/15 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/20">
              <p className="text-blue-200 text-xs font-medium">{s.label}</p>
              <p className="font-bold text-base mt-1">{s.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Tabs ──────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-3xl shadow-lg border border-gray-100 overflow-hidden">

        {/* Tab bar */}
        <div className="flex overflow-x-auto border-b border-gray-100 scrollbar-hide bg-gray-50/50">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-4 text-sm font-semibold whitespace-nowrap transition-all flex-shrink-0 border-b-2 -mb-px ${activeTab === tab.id
                  ? 'text-blue-600 border-blue-600 bg-white'
                  : 'text-gray-500 border-transparent hover:text-gray-800 hover:bg-white/50'}`}>
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab content */}
        <div className="p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div key={activeTab}
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>

              {/* ── Overview ── */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  <h2 className="font-semibold text-gray-900">Account Overview</h2>

                  {/* Quick action cards */}
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { icon: Shield, label: 'ABHA Health ID', desc: 'Manage your national health identity', action: () => setActiveTab('abha'), bg: 'bg-blue-50 border-blue-100', iconColor: 'text-blue-600' },
                      { icon: FileText, label: 'Health Records', desc: `${recordsCount} record${recordsCount === 1 ? '' : 's'} uploaded`, action: () => onNavigate ? onNavigate('records') : setActiveTab('records'), bg: 'bg-green-50 border-green-100', iconColor: 'text-green-600' },
                      { icon: Stethoscope, label: 'Consultations', desc: 'Your appointment history', action: () => onNavigate?.('appointments'), bg: 'bg-purple-50 border-purple-100', iconColor: 'text-purple-600' },
                      { icon: Award, label: 'Find Doctors', desc: 'Book video consultations', action: () => onNavigate?.('doctors'), bg: 'bg-orange-50 border-orange-100', iconColor: 'text-orange-500' },
                    ].map(item => {
                      const Icon = item.icon;
                      return (
                        <button key={item.label} onClick={item.action}
                          className={`${item.bg} rounded-xl p-4 text-left hover:scale-[1.02] active:scale-100 transition-transform border`}>
                          <Icon size={22} className={`${item.iconColor} mb-2`} />
                          <p className="font-semibold text-sm text-gray-900">{item.label}</p>
                          <p className="text-xs text-gray-500 mt-0.5 leading-tight">{item.desc}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Profile completion */}
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-4 border border-blue-100">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-semibold text-sm text-gray-900">Profile Completion</p>
                      <span className="text-sm font-bold text-blue-600">
                        {completionPct}%
                      </span>
                    </div>
                    <div className="w-full bg-blue-100 rounded-full h-2 mb-3">
                      <div
                        className="bg-blue-600 h-2 rounded-full transition-all"
                        style={{ width: `${completionPct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {completionItems.map(item => (
                        <div key={item.label} className="flex items-center gap-1.5 text-xs">
                          <div className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${item.done ? 'bg-green-500' : 'bg-gray-200'}`}>
                            {item.done && <CheckCircle size={10} className="text-white" />}
                          </div>
                          <span className={item.done ? 'text-gray-700' : 'text-gray-400'}>{item.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recent activity */}
                  <div>
                    <h3 className="font-semibold text-sm text-gray-700 mb-3 flex items-center gap-2">
                      <Clock size={15} className="text-gray-400" /> Recent Activity
                    </h3>
                    <div className="space-y-2">
                      {[
                        { icon: User, label: 'Account created', time: user?.created_at ? new Date(user.created_at).toLocaleDateString('en-IN') : '—', color: 'bg-blue-100 text-blue-600', onClick: undefined },
                        { icon: Shield, label: abhaLinked ? 'ABHA Health ID linked' : 'ABHA not linked yet', time: abhaLinked ? 'Active' : 'Set up now →', color: abhaLinked ? 'bg-green-100 text-green-600' : 'bg-yellow-100 text-yellow-600', onClick: () => setActiveTab('abha') },
                        { icon: FileText, label: recordsCount > 0 ? `${recordsCount} health record${recordsCount === 1 ? '' : 's'} saved` : 'No records uploaded yet', time: recordsCount > 0 ? 'View →' : 'Upload →', color: 'bg-green-100 text-green-600', onClick: () => onNavigate ? onNavigate('records') : setActiveTab('records') },
                      ].map(item => {
                        const Icon = item.icon;
                        return (
                          <button key={item.label} onClick={item.onClick} disabled={!item.onClick} className="w-full flex items-center gap-3 p-3 bg-gray-50 hover:bg-gray-100 rounded-xl text-left transition-colors disabled:hover:bg-gray-50">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.color}`}>
                              <Icon size={15} />
                            </div>
                            <div className="flex-1">
                              <p className="text-sm text-gray-800">{item.label}</p>
                            </div>
                            <span className="text-xs text-gray-400">{item.time}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Nav to other tabs */}
                  <div className="space-y-2">
                    {[
                      { label: 'Edit personal information', tab: 'personal', icon: Edit3 },
                      { label: 'Setup / view ABHA Health ID', tab: 'abha', icon: Shield },
                    ].map(item => {
                      const Icon = item.icon;
                      return (
                        <button key={item.tab} onClick={() => setActiveTab(item.tab as Tab)}
                          className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors">
                          <div className="flex items-center gap-3">
                            <Icon size={16} className="text-gray-500" />
                            <span className="text-sm font-medium text-gray-700">{item.label}</span>
                          </div>
                          <ChevronRight size={16} className="text-gray-400" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ── Personal Info ── */}
              {activeTab === 'personal' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-bold text-lg text-gray-900">Personal Information</h2>
                    {!editing ? (
                      <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                        <Edit3 size={14} className="mr-1.5" /> Edit
                      </Button>
                    ) : (
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={handleCancelEdit}>
                          <X size={14} className="mr-1" /> Cancel
                        </Button>
                        <Button size="sm" onClick={handleSave} disabled={saving}>
                          <Save size={14} className="mr-1" />{saving ? 'Saving…' : 'Save'}
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {[
                      { label: 'Full Name', key: 'name', type: 'text', icon: User, placeholder: 'Your full name' },
                      { label: 'Mobile', key: 'phone', type: 'tel', icon: Phone, placeholder: '10-digit mobile' },
                      { label: 'Location', key: 'location', type: 'text', icon: MapPin, placeholder: 'City, State' },
                      { label: 'Age', key: 'age', type: 'number', icon: Calendar, placeholder: 'Your age' },
                    ].map(field => {
                      const Icon = field.icon;
                      return (
                        <div key={field.key}>
                          <label className="block text-sm font-semibold text-gray-700 mb-2">{field.label}</label>
                          {editing ? (
                            <div className="relative">
                              <Icon size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                              <input type={field.type}
                                value={form[field.key as keyof typeof form]}
                                onChange={e => setForm({ ...form, [field.key]: e.target.value })}
                                placeholder={field.placeholder}
                                className="w-full pl-11 pr-4 py-3 text-sm border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all" />
                            </div>
                          ) : (
                            <div className="flex items-center gap-3 py-3 px-4 bg-gray-50 rounded-xl border border-gray-100">
                              <Icon size={16} className="text-gray-400 flex-shrink-0" />
                              <span className="text-sm text-gray-800 font-medium">
                                {form[field.key as keyof typeof form] || <span className="text-gray-400 italic font-normal">Not set</span>}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div>
                      <label className="block text-xs font-medium text-gray-500 mb-1.5">Gender</label>
                      {editing ? (
                        <select value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })}
                          className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white">
                          <option value="">Select gender</option>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      ) : (
                        <div className="flex items-center gap-2.5 py-2.5 px-3 bg-gray-50 rounded-xl border border-gray-100">
                          <Heart size={14} className="text-gray-400" />
                          <span className="text-sm text-gray-800 capitalize">
                            {form.gender || <span className="text-gray-400 italic text-xs">Not set</span>}
                          </span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-500 mb-1.5">Language</label>
                      {editing ? (
                        <select value={form.language} onChange={e => setForm({ ...form, language: e.target.value })}
                          className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white">
                          <option value="en">English</option>
                          <option value="hi">हिंदी</option>
                        </select>
                      ) : (
                        <div className="flex items-center gap-2.5 py-2.5 px-3 bg-gray-50 rounded-xl border border-gray-100">
                          <span className="text-sm text-gray-800">{form.language === 'hi' ? 'हिंदी' : 'English'}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Email — read only */}
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1.5">Email Address</label>
                    <div className="flex items-center gap-2.5 py-2.5 px-3 bg-gray-50 rounded-xl border border-gray-100">
                      <Mail size={14} className="text-gray-400" />
                      <span className="text-sm text-gray-800 flex-1">{user?.email}</span>
                      <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <CheckCircle size={10} /> Verified
                      </span>
                    </div>
                  </div>

                  {/* Quick nav to ABHA */}
                  <button onClick={() => setActiveTab('abha')}
                    className="w-full flex items-center justify-between p-5 bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 rounded-2xl border-2 border-blue-200 transition-all group shadow-sm hover:shadow-md">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg">
                        <Shield size={22} className="text-white" />
                      </div>
                      <div className="text-left">
                        <p className="font-bold text-base text-gray-900">Setup ABHA Health ID</p>
                        <p className="text-sm text-gray-500 mt-0.5">India's national health identity — link or create</p>
                      </div>
                    </div>
                    <ChevronRight size={20} className="text-blue-500 group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              )}

              {/* ── ABHA Tab ── */}
              {activeTab === 'abha' && <AbhaProfileSection />}

              {/* ── ABHA Records Tab ── */}
              {activeTab === 'records' && (
                <div className="space-y-4">
                  <div className="bg-indigo-50 rounded-xl p-4 border border-indigo-100 flex items-start gap-3">
                    <Shield size={18} className="text-indigo-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-sm text-gray-900">ABHA-Linked Health Records</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        These records come from India's ABDM network — hospitals, labs and clinics you visited.
                        They are shared only with your consent.
                      </p>
                    </div>
                  </div>
                  {/* Reuse HealthRecords but only show ABHA section */}
                  <HealthRecords abhaOnly />
                </div>
              )}

              {/* ── Security Tab ── */}
              {activeTab === 'security' && (
                <div className="space-y-4">
                  <h2 className="font-semibold text-gray-900">Security Settings</h2>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100 hover:bg-gray-100 transition-colors">
                      <div>
                        <p className="font-medium text-sm text-gray-900">Password</p>
                        <p className="text-xs text-gray-500">Change your login password</p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => setShowPasswordModal(true)}>Change</Button>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <div>
                        <p className="font-medium text-sm text-gray-900">Active Session</p>
                        <p className="text-xs text-gray-500">Authenticated with JWT session token</p>
                      </div>
                      <span className="text-xs font-medium text-green-700 bg-green-100 px-2.5 py-1 rounded-full">Active</span>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <div>
                        <p className="font-medium text-sm text-gray-900">ABHA Data Consent</p>
                        <p className="text-xs text-gray-500">Records are shared only with your approval</p>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => setActiveTab('abha')}>Manage</Button>
                    </div>
                  </div>
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Change Password Modal */}
      <Modal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        title="Change Password"
        size="sm"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Current Password</label>
            <input
              type="password"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
            <input
              type="password"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              placeholder="Minimum 6 characters"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowPasswordModal(false)}>Cancel</Button>
            <Button onClick={handleChangePassword} loading={changingPw}>Update Password</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default ProfilePage;
