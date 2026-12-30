import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import HealthRecords from "../health/HealthRecords";
import {
  Calendar,
  FileText,
  Heart,
  Activity,
  User,
  MessageCircle,
  AlertTriangle,
  TrendingUp,
  Video,
  ExternalLink,
  Copy,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { formatDate, buildDirectJitsiUrl } from "../../lib/utils";
import { Consultation, Doctor } from "../../types";
import { doctorsAPI, appointmentsAPI } from "../../lib/supabase";
import toast from "react-hot-toast";

interface AppointmentForm {
  doctorId: string;
  doctorName: string;
  specialization: string;
  scheduledAt: string;
  symptoms: string;
}

const CustomerDashboard: React.FC<{ defaultTab?: string; onNavigate?: (tab: string) => void }> = ({ defaultTab = 'overview', onNavigate }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [availableDoctors, setAvailableDoctors] = useState<Doctor[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [appointmentForm, setAppointmentForm] = useState<AppointmentForm>({
    doctorId: "",
    doctorName: "",
    specialization: "",
    scheduledAt: "",
    symptoms: "",
  });

  // Sync tab when parent changes defaultTab (e.g. sidebar navigation)
  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  // Fetch doctors and appointments from API on component mount
  useEffect(() => {
    fetchDoctors();
    fetchAppointments();
  }, []);

  const unwrapList = <T,>(payload: unknown): T[] => {
    if (Array.isArray(payload)) return payload as T[];
    if (payload && typeof payload === "object" && "data" in payload) {
      const inner = (payload as { data?: unknown }).data;
      if (Array.isArray(inner)) return inner as T[];
    }
    return [];
  };

  const isDoctorAvailable = (doc: Doctor) =>
    doc.available !== undefined ? Boolean(doc.available) : Boolean(doc.availability);

  const fetchDoctors = async () => {
    setLoadingDoctors(true);
    try {
      const response = await doctorsAPI.getAll();
      if (response.error) {
        console.error("Error fetching doctors:", response.error);
        setAvailableDoctors([]);
      } else {
        setAvailableDoctors(unwrapList<Doctor>(response.data));
      }
    } catch (error) {
      console.error("Error fetching doctors:", error);
      setAvailableDoctors([]);
    } finally {
      setLoadingDoctors(false);
    }
  };

  const fetchAppointments = async () => {
    try {
      const response = await appointmentsAPI.getAll();
      if (response.error) {
        console.error("Error fetching appointments:", response.error);
        setAppointments([]);
      } else {
        setAppointments(unwrapList<Consultation>(response.data));
      }
    } catch (error) {
      console.error("Error fetching appointments:", error);
      setAppointments([]);
    }
  };

  const handleDoctorSelect = (doctorId: string) => {
    const selectedDoctor = availableDoctors.find((doc) => doc.id === doctorId);
    if (selectedDoctor) {
      setAppointmentForm({
        ...appointmentForm,
        doctorId: selectedDoctor.id,
        doctorName: selectedDoctor.name,
        specialization: selectedDoctor.specialization,
      });
    }
  };
  const [appointments, setAppointments] = useState<Consultation[]>([]);

  const completedConsultations = appointments.filter((a) => a.status === "completed");
  const upcomingCount = appointments.filter(
    (a) => a.status === "scheduled" || a.status === "ongoing"
  ).length;

  const healthMetrics = [
    { label: "Total Appointments", value: String(appointments.length), status: "normal", icon: Calendar },
    { label: "Upcoming", value: String(upcomingCount), status: upcomingCount > 0 ? "due" : "normal", icon: Activity },
    { label: "Completed", value: String(completedConsultations.length), status: "normal", icon: Heart },
    { label: "Doctors Online", value: String(availableDoctors.filter(isDoctorAvailable).length), status: "normal", icon: TrendingUp },
  ];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ongoing": return "bg-emerald-100 text-emerald-800";
      case "completed": return "bg-green-100 text-green-800";
      case "cancelled": return "bg-red-100 text-red-700";
      default: return "bg-blue-100 text-blue-800";
    }
  };

  const handleBookAppointment = async () => {
    if (!appointmentForm.doctorId || !appointmentForm.scheduledAt) {
      toast.error("Please select a doctor and appointment date/time");
      return;
    }

    try {
      const appointmentData = {
        doctor_id: appointmentForm.doctorId,
        scheduled_at: new Date(appointmentForm.scheduledAt).toISOString(),
        notes: "",
        symptoms: appointmentForm.symptoms
          ? appointmentForm.symptoms.split(",").map((s) => s.trim()).filter(Boolean)
          : [],
      };

      const response = await appointmentsAPI.create(appointmentData);

      if (response.error) {
        toast.error(`Failed to book appointment: ${response.error}`);
        return;
      }

      const created = ((response.data as { data?: Consultation })?.data ||
        response.data) as Consultation;

      const newAppointment: Consultation = {
        ...created,
        doctor_name: created.doctor_name || appointmentForm.doctorName,
        doctor: appointmentForm.doctorName,
      };

      setAppointments((prev) => [newAppointment, ...prev]);
      setIsBookingModalOpen(false);
      setAppointmentForm({
        doctorId: "",
        doctorName: "",
        specialization: "",
        scheduledAt: "",
        symptoms: "",
      });

      toast.success(`Appointment booked with ${appointmentForm.doctorName}!`);
    } catch (error) {
      console.error("Error booking appointment:", error);
      toast.error("Failed to book appointment. Please try again.");
    }
  };

  const handleCancelAppointment = async (id: string) => {
    setCancellingId(id);
    try {
      const response = await appointmentsAPI.cancel(id);
      if (response.error) {
        toast.error(`Failed to cancel: ${response.error}`);
        return;
      }
      setAppointments((prev) => prev.filter((a) => a.id !== id));
      toast.success("Appointment cancelled");
    } catch {
      toast.error("Failed to cancel appointment");
    } finally {
      setCancellingId(null);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    toast.success("Meeting link copied");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderOverview = () => (
    <div className="space-y-6">
      {/* Welcome Section */}
      <Card className="p-6 bg-gradient-to-r from-blue-50 to-indigo-50">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Welcome back, {user?.name}!
            </h2>
            <p className="text-gray-600">
              Your health is our priority. Here's your health overview.
            </p>
          </div>
          <div className="bg-blue-600 p-4 rounded-full">
            <User className="text-white" size={32} />
          </div>
        </div>
      </Card>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card
          className="p-6 cursor-pointer"
          hover
          onClick={() => onNavigate?.('symptoms')}
        >
          <div className="flex items-center space-x-4">
            <div className="bg-green-100 p-3 rounded-full">
              <MessageCircle className="text-green-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">
                Quick Consultation
              </h3>
              <p className="text-sm text-gray-600">Chat with AI assistant</p>
            </div>
          </div>
        </Card>

        <Card
          className="p-6 cursor-pointer"
          hover
          onClick={() => setIsBookingModalOpen(true)}
        >
          <div className="flex items-center space-x-4">
            <div className="bg-blue-100 p-3 rounded-full">
              <Calendar className="text-blue-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Book Appointment</h3>
              <p className="text-sm text-gray-600">Schedule with doctor</p>
            </div>
          </div>
        </Card>

        <Card
          className="p-6 cursor-pointer"
          hover
          onClick={() => onNavigate?.('emergency')}
        >
          <div className="flex items-center space-x-4">
            <div className="bg-red-100 p-3 rounded-full">
              <AlertTriangle className="text-red-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Emergency</h3>
              <p className="text-sm text-gray-600">Get immediate help</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Health Metrics */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Health Metrics
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {healthMetrics.map((metric, index) => {
            const Icon = metric.icon;
            return (
              <div key={index} className="text-center">
                <div
                  className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-2 ${metric.status === "normal"
                      ? "bg-green-100"
                      : "bg-yellow-100"
                    }`}
                >
                  <Icon
                    className={`${metric.status === "normal"
                        ? "text-green-600"
                        : "text-yellow-600"
                      }`}
                    size={20}
                  />
                </div>
                <p className="text-sm font-medium text-gray-900">
                  {metric.value}
                </p>
                <p className="text-xs text-gray-500">{metric.label}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Upcoming Appointments */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Your Appointments
          </h3>
          <Button size="sm" onClick={() => setIsBookingModalOpen(true)}>
            <Calendar size={16} className="mr-1" />
            Book New
          </Button>
        </div>
        <div className="space-y-4">
          {appointments.length === 0 ? (
            <div className="text-center py-8">
              <Calendar className="mx-auto text-gray-400 mb-4" size={48} />
              <p className="text-gray-500 mb-4">
                No appointments scheduled yet.
              </p>
              <Button onClick={() => setIsBookingModalOpen(true)}>
                Book Your First Appointment
              </Button>
            </div>
          ) : (
            appointments.map((appointment) => (
              <div
                key={appointment.id}
                className="border border-gray-200 rounded-lg p-4 bg-white"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-3">
                    <div className="bg-blue-100 p-3 rounded-full">
                      <Video className="text-blue-600" size={20} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {appointment.doctor_name || appointment.doctor
                          ? `Consultation with ${appointment.doctor_name || appointment.doctor}`
                          : "Video Consultation"}
                      </p>
                      <p className="text-sm text-gray-600">
                        {formatDate(appointment.scheduled_at)}
                      </p>
                      {appointment.symptoms &&
                        appointment.symptoms.length > 0 && (
                          <p className="text-sm text-gray-500">
                            Symptoms: {appointment.symptoms.join(", ")}
                          </p>
                        )}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${getStatusBadge(appointment.status)}`}
                  >
                    {appointment.status}
                  </span>
                </div>

                {appointment.meeting_link && appointment.status !== "cancelled" && (
                  <div className="bg-gray-50 p-3 rounded-lg mb-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 min-w-0">
                        <Video size={16} className="text-gray-600 flex-shrink-0" />
                        <span className="text-sm font-mono text-gray-700 truncate">
                          {appointment.meeting_link}
                        </span>
                      </div>
                      <button
                        onClick={() =>
                          copyToClipboard(
                            appointment.meeting_link || "",
                            appointment.id
                          )
                        }
                        className="text-blue-600 hover:text-blue-700 transition-colors flex-shrink-0"
                      >
                        {copiedId === appointment.id ? (
                          <CheckCircle size={16} />
                        ) : (
                          <Copy size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {appointment.meeting_link && appointment.status !== "cancelled" && appointment.status !== "completed" && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          window.open(buildDirectJitsiUrl(appointment.meeting_link || ""), "_blank", "noopener,noreferrer")
                        }
                      >
                        <ExternalLink size={14} className="mr-1" />
                        Join Video Call
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          copyToClipboard(
                            appointment.meeting_link || "",
                            `${appointment.id}-btn`
                          )
                        }
                      >
                        {copiedId === `${appointment.id}-btn`
                          ? "Copied!"
                          : "Copy Link"}
                      </Button>
                    </>
                  )}
                  {(appointment.status === "scheduled" || appointment.status === "ongoing") && (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={cancellingId === appointment.id}
                      onClick={() => handleCancelAppointment(appointment.id)}
                    >
                      <XCircle size={14} className="mr-1" />
                      {cancellingId === appointment.id ? "Cancelling..." : "Cancel"}
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );

  const renderConsultations = () => (
    <div className="space-y-6">
      <Card className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Completed Consultations
        </h3>
        {completedConsultations.length === 0 ? (
          <div className="text-center py-8">
            <MessageCircle className="mx-auto text-gray-300 mb-3" size={44} />
            <p className="text-gray-500">No completed consultations yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {completedConsultations.map((consultation) => (
              <div
                key={consultation.id}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-medium text-gray-900">
                    {consultation.doctor_name || consultation.doctor || "Doctor"}
                  </h4>
                  <span className="text-sm text-gray-500">
                    {formatDate(consultation.scheduled_at)}
                  </span>
                </div>
                {consultation.diagnosis && (
                  <p className="text-sm text-gray-700 mb-1">
                    <strong>Diagnosis:</strong> {consultation.diagnosis}
                  </p>
                )}
                {consultation.prescription && (
                  <p className="text-sm text-gray-700 mb-2">
                    <strong>Prescription:</strong> {consultation.prescription}
                  </p>
                )}
                {consultation.symptoms && consultation.symptoms.length > 0 && (
                  <p className="text-xs text-gray-500 mb-2">
                    Symptoms: {consultation.symptoms.join(", ")}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 capitalize">
                    {consultation.status}
                  </span>
                  {consultation.rating && (
                    <div className="flex items-center">
                      <span className="text-sm text-gray-500 mr-2">Rating:</span>
                      <div className="flex">
                        {[...Array(consultation.rating)].map((_, i) => (
                          <span key={i} className="text-yellow-400">
                            ★
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );

  const renderHealthRecords = () => <HealthRecords />;

  const renderAppointments = () => (
    <div className="space-y-6">
      <Card className="p-6 bg-gradient-to-r from-blue-50 to-purple-50">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Book an Appointment
            </h3>
            <p className="text-gray-600">
              Schedule a video consultation with a doctor
            </p>
          </div>
          <Button onClick={() => setIsBookingModalOpen(true)}>
            <Calendar size={16} className="mr-2" />
            Book Appointment
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          All Appointments
        </h3>
        <div className="space-y-4">
          {appointments.length === 0 ? (
            <div className="text-center py-8">
              <Calendar className="mx-auto text-gray-400 mb-4" size={48} />
              <p className="text-gray-500 mb-4">
                No appointments scheduled yet.
              </p>
              <Button onClick={() => setIsBookingModalOpen(true)}>
                Book Your First Appointment
              </Button>
            </div>
          ) : (
            appointments.map((appointment) => (
              <div
                key={appointment.id}
                className="border border-gray-200 rounded-lg p-4 bg-white"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-3">
                    <div className="bg-blue-100 p-3 rounded-full">
                      <Video className="text-blue-600" size={20} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {appointment.doctor_name || appointment.doctor
                          ? `Consultation with ${appointment.doctor_name || appointment.doctor}`
                          : "Video Consultation with Doctor"}
                      </p>
                      <p className="text-sm text-gray-600">
                        {formatDate(appointment.scheduled_at)}
                      </p>
                      {appointment.symptoms &&
                        appointment.symptoms.length > 0 && (
                          <p className="text-sm text-gray-500">
                            Symptoms: {appointment.symptoms.join(", ")}
                          </p>
                        )}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${getStatusBadge(appointment.status)}`}
                  >
                    {appointment.status}
                  </span>
                </div>

                {appointment.meeting_link && appointment.status !== "cancelled" && (
                  <div className="bg-gray-50 p-3 rounded-lg mb-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 min-w-0">
                        <Video size={16} className="text-gray-600 flex-shrink-0" />
                        <span className="text-sm font-mono text-gray-700 truncate">
                          {appointment.meeting_link}
                        </span>
                      </div>
                      <button
                        onClick={() =>
                          copyToClipboard(
                            appointment.meeting_link || "",
                            `apt-${appointment.id}`
                          )
                        }
                        className="text-blue-600 hover:text-blue-700 transition-colors flex-shrink-0"
                      >
                        {copiedId === `apt-${appointment.id}` ? (
                          <CheckCircle size={16} />
                        ) : (
                          <Copy size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {appointment.meeting_link && appointment.status !== "cancelled" && appointment.status !== "completed" && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          window.open(buildDirectJitsiUrl(appointment.meeting_link || ""), "_blank", "noopener,noreferrer")
                        }
                      >
                        <ExternalLink size={14} className="mr-1" />
                        Join Video Call
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          copyToClipboard(
                            appointment.meeting_link || "",
                            `apt-btn-${appointment.id}`
                          )
                        }
                      >
                        {copiedId === `apt-btn-${appointment.id}`
                          ? "Copied!"
                          : "Copy Link"}
                      </Button>
                    </>
                  )}
                  {(appointment.status === "scheduled" || appointment.status === "ongoing") && (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={cancellingId === appointment.id}
                      onClick={() => handleCancelAppointment(appointment.id)}
                    >
                      <XCircle size={14} className="mr-1" />
                      {cancellingId === appointment.id ? "Cancelling..." : "Cancel"}
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">{/* Removed duplicate container - App.tsx provides it */}
      {/* Book Appointment Modal */}
      <Modal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        title="Book an Appointment"
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Doctor <span className="text-red-500">*</span>
            </label>
            <select
              value={appointmentForm.doctorId}
              onChange={(e) => handleDoctorSelect(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              disabled={loadingDoctors}
            >
              <option value="">
                {loadingDoctors ? "Loading doctors..." : "Choose a doctor..."}
              </option>
              {availableDoctors.map((doctor) => {
                const avail = isDoctorAvailable(doctor);
                return (
                  <option
                    key={doctor.id}
                    value={doctor.id}
                    disabled={!avail}
                  >
                    {doctor.name} - {doctor.specialization} ({doctor.experience}){" "}
                    {!avail ? "- Unavailable" : ""}
                  </option>
                );
              })}
            </select>
            {availableDoctors.length === 0 && !loadingDoctors && (
              <p className="text-sm text-red-600 mt-1">
                No doctors available. Please try again later.
              </p>
            )}
          </div>

          {appointmentForm.doctorId && (
            <div className="bg-blue-50 p-4 rounded-lg">
              <div className="flex items-start space-x-3">
                <User size={20} className="text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">
                    {appointmentForm.doctorName}
                  </p>
                  <p className="text-sm text-gray-600">
                    {appointmentForm.specialization}
                  </p>
                  {availableDoctors.find(
                    (d) => d.id === appointmentForm.doctorId
                  ) && (
                      <div className="flex items-center mt-1 space-x-2">
                        <span className="text-sm text-gray-500">
                          {
                            availableDoctors.find(
                              (d) => d.id === appointmentForm.doctorId
                            )?.experience
                          }
                        </span>
                        <span className="text-sm text-gray-400">•</span>
                        <span className="text-sm text-yellow-600">
                          ⭐{" "}
                          {
                            availableDoctors.find(
                              (d) => d.id === appointmentForm.doctorId
                            )?.rating
                          }
                        </span>
                      </div>
                    )}
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Preferred Date & Time <span className="text-red-500">*</span>
            </label>
            <input
              type="datetime-local"
              value={appointmentForm.scheduledAt}
              onChange={(e) =>
                setAppointmentForm({
                  ...appointmentForm,
                  scheduledAt: e.target.value,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              min={new Date().toISOString().slice(0, 16)}
            />
            <p className="text-xs text-gray-500 mt-1">
              Select your preferred appointment date and time
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Symptoms
            </label>
            <textarea
              value={appointmentForm.symptoms}
              onChange={(e) =>
                setAppointmentForm({
                  ...appointmentForm,
                  symptoms: e.target.value,
                })
              }
              placeholder="Describe your symptoms (separate multiple with commas)"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={3}
            />
            <p className="text-xs text-gray-500 mt-1">
              Example: Fever, Headache, Cough
            </p>
          </div>

          <div className="bg-blue-50 p-3 rounded-lg">
            <div className="flex items-start space-x-2">
              <Video size={16} className="text-blue-600 mt-0.5" />
              <div className="text-sm text-blue-800">
                <p className="font-medium">Video Consultation</p>
                <p className="text-blue-600">
                  A secure Jitsi video meeting link will be generated for your
                  appointment
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button
              variant="ghost"
              onClick={() => setIsBookingModalOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleBookAppointment}>Book Appointment</Button>
          </div>
        </div>
      </Modal>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Patient Dashboard
        </h1>
        <p className="text-gray-600">Manage your health and appointments</p>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: "overview", label: "Overview", icon: Activity },
            { id: "appointments", label: "Appointments", icon: Calendar },
            {
              id: "consultations",
              label: "Consultations",
              icon: MessageCircle,
            },
            { id: "records", label: "Health Records", icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 py-2 px-1 border-b-2 font-medium text-sm ${activeTab === tab.id
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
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
        transition={{ duration: 0.3 }}
      >
        {activeTab === "overview" && renderOverview()}
        {activeTab === "appointments" && renderAppointments()}
        {activeTab === "consultations" && renderConsultations()}
        {activeTab === "records" && renderHealthRecords()}
      </motion.div>
    </div>
  );
};

export default CustomerDashboard;
