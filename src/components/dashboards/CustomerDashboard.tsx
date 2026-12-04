import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";import {
  Calendar,
  FileText,
  Heart,
  Activity,
  Clock,
  User,
  Phone,
  MessageCircle,
  AlertTriangle,
  TrendingUp,
  Video,
  ExternalLink,
  Copy,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import VideoCall from "../doctors/VideoCall";
import Input from "../ui/Input";
import {
  generateMeetingId,
  createJitsiLink,
  formatDate,
  formatTime,
} from "../../lib/utils";
import { Consultation } from "../../types";
import { doctorsAPI, appointmentsAPI } from "../../lib/supabase";

interface AppointmentForm {
  doctorId: string;
  doctorName: string;
  specialization: string;
  scheduledAt: string;
  symptoms: string;
}

const CustomerDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [activeCall, setActiveCall] = useState<{ meetingLink: string; doctorName: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [availableDoctors, setAvailableDoctors] = useState<any[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const navigate = useNavigate();
  const [appointmentForm, setAppointmentForm] = useState<AppointmentForm>({
    doctorId: "",
    doctorName: "",
    specialization: "",
    scheduledAt: "",
    symptoms: "",
  });

  // Fetch doctors and appointments from API on component mount
  useEffect(() => {
    fetchDoctors();
    fetchAppointments();
  }, []);

  const fetchDoctors = async () => {
    setLoadingDoctors(true);
    try {
      const response = await doctorsAPI.getAll();
      if (response.error) {
        console.error("Error fetching doctors:", response.error);
        setAvailableDoctors([]);
      } else {
        setAvailableDoctors(Array.isArray(response.data) ? response.data : []);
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
        setAppointments(Array.isArray(response.data) ? response.data : []);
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

  const recentConsultations = [
    {
      id: "1",
      doctor: "Dr. Sunita Patel",
      date: "2024-01-10",
      diagnosis: "Common Cold",
      status: "completed",
      rating: 5,
    },
    {
      id: "2",
      doctor: "Dr. Arun Singh",
      date: "2024-01-05",
      diagnosis: "Skin Allergy",
      status: "completed",
      rating: 4,
    },
  ];

  const healthMetrics = [
    { label: "Blood Pressure", value: "120/80", status: "normal", icon: Heart },
    { label: "Heart Rate", value: "72 bpm", status: "normal", icon: Activity },
    { label: "Weight", value: "65 kg", status: "normal", icon: TrendingUp },
    {
      label: "Last Checkup",
      value: "10 days ago",
      status: "due",
      icon: Calendar,
    },
  ];

  const handleBookAppointment = async () => {
    if (!appointmentForm.doctorId || !appointmentForm.scheduledAt) {
      alert("Please select a doctor and appointment date/time");
      return;
    }

    try {
      // Prepare appointment data
      const appointmentData = {
        doctor_id: appointmentForm.doctorId,
        scheduled_at: new Date(appointmentForm.scheduledAt).toISOString(),
        notes: "",
        symptoms: appointmentForm.symptoms
          ? appointmentForm.symptoms.split(",").map((s) => s.trim())
          : [],
      };

      console.log(appointmentData);

      // Call API to create appointment
      const response = await appointmentsAPI.create(appointmentData);

      if (response.error) {
        alert(`Failed to book appointment: ${response.error}`);
        return;
      }

      // Add the new appointment to local state
      const newAppointment: Consultation = {
        ...(response.data as any),
        doctor: appointmentForm.doctorName,
      };

      setAppointments([newAppointment, ...appointments]);
      setIsBookingModalOpen(false);
      setAppointmentForm({
        doctorId: "",
        doctorName: "",
        specialization: "",
        scheduledAt: "",
        symptoms: "",
      });

      const meetingLink = (response.data as any)?.meeting_link;
      alert(
        `Appointment booked successfully with ${appointmentForm.doctorName}!\nMeeting Link: ${meetingLink}`
      );
    } catch (error) {
      console.error("Error booking appointment:", error);
      alert("Failed to book appointment. Please try again.");
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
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
          onClick={() => navigate("/QuickConsultant")}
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
          onClick={() => navigate("/EmergencyServices")}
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
                  className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-2 ${
                    metric.status === "normal"
                      ? "bg-green-100"
                      : "bg-yellow-100"
                  }`}
                >
                  <Icon
                    className={`${
                      metric.status === "normal"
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
                    className={`px-3 py-1 rounded-full text-xs font-medium ${
                      appointment.status === "scheduled"
                        ? "bg-blue-100 text-blue-800"
                        : "bg-green-100 text-green-800"
                    }`}
                  >
                    {appointment.status}
                  </span>
                </div>

                {appointment.meeting_link && (
                  <>
                    <div className="bg-gray-50 p-3 rounded-lg mb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Video size={16} className="text-gray-600" />
                          <span className="text-sm font-mono text-gray-700">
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
                          className="text-blue-600 hover:text-blue-700 transition-colors"
                        >
                          {copiedId === appointment.id ? (
                            <CheckCircle size={16} />
                          ) : (
                            <Copy size={16} />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex space-x-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          setActiveCall({
                            meetingLink: appointment.meeting_link!,
                            doctorName: appointment.doctor_name || appointment.doctor || "Doctor",
                          })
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
                    </div>
                  </>
                )}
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
          Recent Consultations
        </h3>
        <div className="space-y-4">
          {recentConsultations.map((consultation) => (
            <div
              key={consultation.id}
              className="border border-gray-200 rounded-lg p-4"
            >
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-medium text-gray-900">
                  {consultation.doctor}
                </h4>
                <span className="text-sm text-gray-500">
                  {consultation.date}
                </span>
              </div>
              <p className="text-gray-600 mb-2">
                Diagnosis: {consultation.diagnosis}
              </p>
              <div className="flex items-center justify-between">
                <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                  {consultation.status}
                </span>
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
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );

  const renderHealthRecords = () => (
    <div className="space-y-6">
      <Card className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Health Records
        </h3>
        <div className="text-center py-8">
          <FileText className="mx-auto text-gray-400 mb-4" size={48} />
          <p className="text-gray-500">No health records available yet.</p>
          <Button className="mt-4">Upload Records</Button>
        </div>
      </Card>
    </div>
  );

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
                    className={`px-3 py-1 rounded-full text-xs font-medium ${
                      appointment.status === "scheduled"
                        ? "bg-blue-100 text-blue-800"
                        : appointment.status === "ongoing"
                        ? "bg-green-100 text-green-800"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {appointment.status}
                  </span>
                </div>

                {appointment.meeting_link && (
                  <>
                    <div className="bg-gray-50 p-3 rounded-lg mb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Video size={16} className="text-gray-600" />
                          <span className="text-sm font-mono text-gray-700">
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
                          className="text-blue-600 hover:text-blue-700 transition-colors"
                        >
                          {copiedId === `apt-${appointment.id}` ? (
                            <CheckCircle size={16} />
                          ) : (
                            <Copy size={16} />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex space-x-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          setActiveCall({
                            meetingLink: appointment.meeting_link!,
                            doctorName: appointment.doctor_name || appointment.doctor || "Doctor",
                          })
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
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto p-6">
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
              {availableDoctors.map((doctor) => (
                <option
                  key={doctor.id}
                  value={doctor.id}
                  disabled={!doctor.available}
                >
                  {doctor.name} - {doctor.specialization} ({doctor.experience}){" "}
                  {!doctor.available ? "- Unavailable" : ""}
                </option>
              ))}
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

      {/* Video Call Modal */}
      {activeCall && (
        <Modal
          isOpen={!!activeCall}
          onClose={() => setActiveCall(null)}
          title={`Video Call — ${activeCall.doctorName}`}
          size="xl"
        >
          <VideoCall
            meetingLink={activeCall.meetingLink}
            displayName={user?.name || "Patient"}
            doctorName={activeCall.doctorName}
            onEndCall={() => setActiveCall(null)}
          />
        </Modal>
      )}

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
                className={`flex items-center space-x-2 py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab.id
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
