import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Users,
  UserCheck,
  Activity,
  TrendingUp,
  CheckCircle,
  Clock,
  MapPin,
  Video,
  Calendar,
  ExternalLink,
  Copy,
  Plus,
  Trash2,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import Input from '../ui/Input';
import { formatDate, buildDirectJitsiUrl } from '../../lib/utils';
import { Consultation, Doctor } from '../../types';
import { doctorsAPI, appointmentsAPI } from '../../lib/supabase';
import toast from 'react-hot-toast';

interface ManagerDashboardProps {
  defaultTab?: 'overview' | 'doctors' | 'appointments';
}

const ManagerDashboard: React.FC<ManagerDashboardProps> = ({ defaultTab = 'overview' }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'doctors' | 'appointments'>(defaultTab);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Consultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isAddDoctorOpen, setIsAddDoctorOpen] = useState(false);
  const [savingDoctor, setSavingDoctor] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  const [appointmentForm, setAppointmentForm] = useState({
    doctorId: '',
    scheduledAt: '',
    notes: '',
  });

  const [doctorForm, setDoctorForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    location: '',
    specialization: '',
    experience: '0',
    consultation_fee: '500',
    languages: 'en, hi',
    bio: '',
  });

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const unwrapList = <T,>(payload: unknown): T[] => {
    if (Array.isArray(payload)) return payload as T[];
    if (payload && typeof payload === 'object' && 'data' in payload) {
      const inner = (payload as { data?: unknown }).data;
      if (Array.isArray(inner)) return inner as T[];
    }
    return [];
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [docRes, aptRes] = await Promise.all([
        doctorsAPI.getAll(),
        appointmentsAPI.getAll(),
      ]);
      if (!docRes.error) setDoctors(unwrapList<Doctor>(docRes.data));
      if (!aptRes.error) setAppointments(unwrapList<Consultation>(aptRes.data));
    } catch {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const isAvailable = (doc: Doctor) =>
    doc.available !== undefined ? Boolean(doc.available) : Boolean(doc.availability);

  const handleAddDoctor = async () => {
    if (!doctorForm.name.trim() || !doctorForm.specialization.trim()) {
      toast.error('Name and specialization are required');
      return;
    }
    setSavingDoctor(true);
    try {
      const res = await doctorsAPI.create({
        name: doctorForm.name.trim(),
        email: doctorForm.email.trim() || undefined,
        password: doctorForm.password || undefined,
        phone: doctorForm.phone.trim() || undefined,
        location: doctorForm.location.trim() || undefined,
        specialization: doctorForm.specialization.trim(),
        experience: parseInt(doctorForm.experience, 10) || 0,
        consultation_fee: parseInt(doctorForm.consultation_fee, 10) || 0,
        languages: doctorForm.languages.split(',').map((l) => l.trim()).filter(Boolean),
        bio: doctorForm.bio.trim() || undefined,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      const created = ((res.data as { data?: Doctor })?.data || res.data) as Doctor;
      setDoctors((prev) => [created, ...prev]);
      setIsAddDoctorOpen(false);
      setDoctorForm({
        name: '', email: '', password: '', phone: '', location: '',
        specialization: '', experience: '0', consultation_fee: '500',
        languages: 'en, hi', bio: '',
      });
      toast.success(`Added ${created.name}`);
    } finally {
      setSavingDoctor(false);
    }
  };

  const handleToggleAvailability = async (doctor: Doctor) => {
    const nextAvail = !isAvailable(doctor);
    const res = await doctorsAPI.update(doctor.id, { available: nextAvail });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setDoctors((prev) =>
      prev.map((d) => (d.id === doctor.id ? { ...d, available: nextAvail, availability: nextAvail } : d))
    );
    toast.success(`${doctor.name} marked ${nextAvail ? 'available' : 'unavailable'}`);
  };

  const handleDeleteDoctor = async (doctor: Doctor) => {
    const res = await doctorsAPI.delete(doctor.id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setDoctors((prev) => prev.filter((d) => d.id !== doctor.id));
    setAppointments((prev) => prev.filter((a) => a.doctor_id !== doctor.id));
    toast.success(`Removed ${doctor.name}`);
  };

  const handleScheduleAppointment = async () => {
    if (!appointmentForm.doctorId || !appointmentForm.scheduledAt) {
      toast.error('Please select a doctor and scheduled date/time');
      return;
    }
    setScheduling(true);
    try {
      const res = await appointmentsAPI.create({
        doctor_id: appointmentForm.doctorId,
        scheduled_at: new Date(appointmentForm.scheduledAt).toISOString(),
        notes: appointmentForm.notes,
      });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      const created = ((res.data as { data?: Consultation })?.data || res.data) as Consultation;
      setAppointments((prev) => [created, ...prev]);
      setIsScheduleModalOpen(false);
      setAppointmentForm({ doctorId: '', scheduledAt: '', notes: '' });
      toast.success('Appointment scheduled successfully!');
    } finally {
      setScheduling(false);
    }
  };

  const handleCancelAppointment = async (id: string) => {
    const res = await appointmentsAPI.cancel(id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setAppointments((prev) => prev.filter((a) => a.id !== id));
    toast.success('Appointment cancelled');
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    toast.success('Meeting link copied');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const availableDoctorsCount = doctors.filter(isAvailable).length;
  const completedCount = appointments.filter((a) => a.status === 'completed').length;
  const scheduledCount = appointments.filter((a) => a.status === 'scheduled' || a.status === 'ongoing').length;

  const platformStats = [
    { label: 'Total Doctors', value: String(doctors.length), icon: UserCheck, color: 'text-green-600' },
    { label: 'Available Now', value: String(availableDoctorsCount), icon: Users, color: 'text-blue-600' },
    { label: 'Active Appointments', value: String(scheduledCount), icon: Clock, color: 'text-purple-600' },
    { label: 'Completed Consults', value: String(completedCount), icon: Activity, color: 'text-emerald-600' },
  ];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ongoing': return 'bg-emerald-100 text-emerald-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-blue-100 text-blue-800';
    }
  };

  const renderOverview = () => (
    <div className="space-y-6">
      <Card className="p-6 bg-gradient-to-r from-purple-50 to-indigo-50">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Welcome, {user?.name}!
            </h2>
            <p className="text-gray-600">
              Live platform overview — manage doctors and monitor appointments.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={fetchData} disabled={loading}>
              <RefreshCw size={15} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <div className="bg-purple-600 p-3 rounded-full hidden sm:block">
              <BarChart3 className="text-white" size={28} />
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {platformStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-5">
              <div className="flex items-center justify-between mb-2">
                <Icon className={stat.color} size={22} />
                <TrendingUp className="text-gray-300" size={16} />
              </div>
              <p className="text-2xl font-bold text-gray-900">{loading ? '—' : stat.value}</p>
              <p className="text-xs sm:text-sm text-gray-600">{stat.label}</p>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Recent Doctors</h3>
            <Button size="sm" variant="ghost" onClick={() => setActiveTab('doctors')}>
              Manage All
            </Button>
          </div>
          {doctors.length === 0 ? (
            <p className="text-sm text-gray-500">No doctors registered yet.</p>
          ) : (
            <div className="space-y-3">
              {doctors.slice(0, 4).map((doc) => (
                <div key={doc.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{doc.name}</p>
                    <p className="text-xs text-gray-500">{doc.specialization}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${isAvailable(doc) ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {isAvailable(doc) ? 'Available' : 'Unavailable'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Recent Appointments</h3>
            <Button size="sm" variant="ghost" onClick={() => setActiveTab('appointments')}>
              View All
            </Button>
          </div>
          {appointments.length === 0 ? (
            <p className="text-sm text-gray-500">No appointments yet.</p>
          ) : (
            <div className="space-y-3">
              {appointments.slice(0, 4).map((apt) => (
                <div key={apt.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {apt.customer_name || 'Patient'} → {apt.doctor_name || 'Doctor'}
                    </p>
                    <p className="text-xs text-gray-500">{formatDate(apt.scheduled_at)}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${getStatusBadge(apt.status)}`}>
                    {apt.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );

  const renderDoctorManagement = () => (
    <div className="space-y-6">
      <Card className="p-6 bg-gradient-to-r from-blue-50 to-purple-50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">Doctor Directory Management</h3>
            <p className="text-sm text-gray-600">Add new doctors, toggle availability, or remove accounts.</p>
          </div>
          <Button onClick={() => setIsAddDoctorOpen(true)}>
            <Plus size={16} className="mr-1.5" />
            Add Doctor
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Registered Doctors ({doctors.length})</h3>
        {doctors.length === 0 ? (
          <div className="text-center py-8">
            <Users className="mx-auto text-gray-300 mb-3" size={44} />
            <p className="text-gray-500 mb-3">No doctors registered yet.</p>
            <Button size="sm" onClick={() => setIsAddDoctorOpen(true)}>
              <Plus size={14} className="mr-1" /> Add First Doctor
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {doctors.map((doctor) => {
              const avail = isAvailable(doctor);
              return (
                <div key={doctor.id} className="border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-semibold text-gray-900">{doctor.name}</h4>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${avail ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {avail ? 'Available' : 'Unavailable'}
                      </span>
                    </div>
                    <p className="text-sm text-blue-600">{doctor.specialization}</p>
                    <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-500">
                      <span>{doctor.experience}</span>
                      <span>₹{doctor.consultation_fee}</span>
                      {doctor.location && (
                        <span className="flex items-center gap-1">
                          <MapPin size={12} /> {doctor.location}
                        </span>
                      )}
                      {doctor.email && <span>{doctor.email}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleToggleAvailability(doctor)}
                    >
                      {avail ? <ToggleRight size={16} className="mr-1 text-green-600" /> : <ToggleLeft size={16} className="mr-1 text-gray-400" />}
                      {avail ? 'Set Unavailable' : 'Set Available'}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDeleteDoctor(doctor)}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );

  const renderAppointments = () => (
    <div className="space-y-6">
      <Card className="p-6 bg-gradient-to-r from-blue-50 to-purple-50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-1">Platform Appointments</h3>
            <p className="text-sm text-gray-600">Schedule a consultation or manage active appointments.</p>
          </div>
          <Button onClick={() => setIsScheduleModalOpen(true)}>
            <Calendar size={16} className="mr-1.5" />
            New Appointment
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        {appointments.length === 0 ? (
          <div className="text-center py-8">
            <Calendar className="mx-auto text-gray-300 mb-3" size={44} />
            <p className="text-gray-500">No appointments scheduled yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {appointments.map((apt) => (
              <div key={apt.id} className="border border-gray-200 rounded-xl p-4 bg-white">
                <div className="flex items-center justify-between mb-3 gap-2">
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-100 p-2.5 rounded-full">
                      <Video className="text-blue-600" size={18} />
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900">
                        {apt.customer_name || 'Patient'} with {apt.doctor_name || 'Doctor'}
                      </h4>
                      <p className="text-sm text-gray-500">{formatDate(apt.scheduled_at)}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${getStatusBadge(apt.status)}`}>
                    {apt.status}
                  </span>
                </div>
                {apt.notes && <p className="text-sm text-gray-600 mb-3">Notes: {apt.notes}</p>}
                {apt.meeting_link && (
                  <div className="bg-gray-50 p-2.5 rounded-lg mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-gray-700 truncate">{apt.meeting_link}</span>
                    <button
                      onClick={() => copyToClipboard(apt.meeting_link || '', apt.id)}
                      className="text-blue-600 hover:text-blue-700 flex-shrink-0"
                    >
                      {copiedId === apt.id ? <CheckCircle size={15} /> : <Copy size={15} />}
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {apt.meeting_link && apt.status !== 'cancelled' && (
                    <Button
                      size="sm"
                      onClick={() => window.open(buildDirectJitsiUrl(apt.meeting_link || ''), '_blank', 'noopener,noreferrer')}
                    >
                      <ExternalLink size={14} className="mr-1" /> Join Meeting
                    </Button>
                  )}
                  <Button size="sm" variant="danger" onClick={() => handleCancelAppointment(apt.id)}>
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Add Doctor Modal */}
      <Modal
        isOpen={isAddDoctorOpen}
        onClose={() => setIsAddDoctorOpen(false)}
        title="Add New Doctor"
        size="md"
      >
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name <span className="text-red-500">*</span></label>
            <Input
              value={doctorForm.name}
              onChange={(value) => setDoctorForm({ ...doctorForm, name: value })}
              placeholder="Dr. Kavita Sharma"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Specialization <span className="text-red-500">*</span></label>
              <Input
                value={doctorForm.specialization}
                onChange={(value) => setDoctorForm({ ...doctorForm, specialization: value })}
                placeholder="General Physician"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
              <Input
                value={doctorForm.location}
                onChange={(value) => setDoctorForm({ ...doctorForm, location: value })}
                placeholder="Jaipur"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email (optional)</label>
              <Input
                type="email"
                value={doctorForm.email}
                onChange={(value) => setDoctorForm({ ...doctorForm, email: value })}
                placeholder="dr.kavita@medieasy.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone (optional)</label>
              <Input
                type="tel"
                value={doctorForm.phone}
                onChange={(value) => setDoctorForm({ ...doctorForm, phone: value })}
                placeholder="9876543210"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Experience (yrs)</label>
              <Input
                type="number"
                value={doctorForm.experience}
                onChange={(value) => setDoctorForm({ ...doctorForm, experience: value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fee (₹)</label>
              <Input
                type="number"
                value={doctorForm.consultation_fee}
                onChange={(value) => setDoctorForm({ ...doctorForm, consultation_fee: value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Languages</label>
              <Input
                value={doctorForm.languages}
                onChange={(value) => setDoctorForm({ ...doctorForm, languages: value })}
                placeholder="en, hi"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Bio (optional)</label>
            <textarea
              value={doctorForm.bio}
              onChange={(e) => setDoctorForm({ ...doctorForm, bio: e.target.value })}
              rows={2}
              placeholder="Short profile bio..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" onClick={() => setIsAddDoctorOpen(false)}>Cancel</Button>
            <Button onClick={handleAddDoctor} loading={savingDoctor}>Add Doctor</Button>
          </div>
        </div>
      </Modal>

      {/* Schedule Appointment Modal */}
      <Modal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        title="Schedule Doctor Appointment"
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Doctor <span className="text-red-500">*</span>
            </label>
            <select
              value={appointmentForm.doctorId}
              onChange={(e) => setAppointmentForm({ ...appointmentForm, doctorId: e.target.value })}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">Choose a doctor...</option>
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} — {doc.specialization} {!isAvailable(doc) ? '(Unavailable)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Scheduled Date & Time <span className="text-red-500">*</span>
            </label>
            <Input
              type="datetime-local"
              value={appointmentForm.scheduledAt}
              onChange={(value) => setAppointmentForm({ ...appointmentForm, scheduledAt: value })}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={appointmentForm.notes}
              onChange={(e) => setAppointmentForm({ ...appointmentForm, notes: e.target.value })}
              placeholder="Add any notes for the appointment"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setIsScheduleModalOpen(false)}>Cancel</Button>
            <Button onClick={handleScheduleAppointment} loading={scheduling}>
              Schedule Appointment
            </Button>
          </div>
        </div>
      </Modal>

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Manager Dashboard</h1>
        <p className="text-gray-600">Platform management and live operations</p>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {([
            { id: 'overview', label: 'Overview', icon: BarChart3 },
            { id: 'doctors', label: 'Doctor Management', icon: UserCheck },
            { id: 'appointments', label: 'Appointments', icon: Calendar },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 py-2 px-1 border-b-2 font-medium text-sm ${activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Content */}
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        {activeTab === 'overview' && renderOverview()}
        {activeTab === 'doctors' && renderDoctorManagement()}
        {activeTab === 'appointments' && renderAppointments()}
      </motion.div>
    </div>
  );
};

export default ManagerDashboard;
