import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Calendar,
  Users,
  Video,
  MessageCircle,
  TrendingUp,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  Copy,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { formatDate, buildDirectJitsiUrl } from "../../lib/utils";
import { Consultation } from "../../types";
import { appointmentsAPI } from "../../lib/supabase";
import toast from "react-hot-toast";

interface DoctorDashboardProps {
  defaultTab?: string;
  onNavigate?: (tab: string) => void;
}

const DoctorDashboard: React.FC<DoctorDashboardProps> = ({ defaultTab = "overview", onNavigate }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "week" | "month">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [appointments, setAppointments] = useState<Consultation[]>([]);
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [appointmentsError, setAppointmentsError] = useState<string | null>(
    null
  );
  const [completingApt, setCompletingApt] = useState<Consultation | null>(null);
  const [completionForm, setCompletionForm] = useState({
    diagnosis: "",
    prescription: "",
    notes: "",
  });

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  // Fetch appointments from API on component mount
  useEffect(() => {
    if (user) {
      fetchAppointments();
    }
  }, [user]);

  const fetchAppointments = async () => {
    setLoadingAppointments(true);
    setAppointmentsError(null);
    try {
      const response = await appointmentsAPI.getAll();
      if (response.error) {
        setAppointmentsError(response.error);
        console.error("Error fetching appointments:", response.error);
      } else if (response.data) {
        const inner = (response.data as { data?: unknown }).data;
        const appointmentsData = Array.isArray(response.data)
          ? response.data
          : Array.isArray(inner)
            ? inner
            : [];
        setAppointments(appointmentsData as Consultation[]);
      } else {
        setAppointments([]);
      }
    } catch (error) {
      console.error("Error fetching appointments:", error);
      setAppointmentsError("Failed to load appointments");
      setAppointments([]);
    } finally {
      setLoadingAppointments(false);
    }
  };

  const doctorDisplayName = user?.name?.startsWith("Dr.")
    ? user.name
    : `Dr. ${user?.name || "Doctor"}`;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ongoing": return "bg-emerald-100 text-emerald-800";
      case "completed": return "bg-green-100 text-green-800";
      case "cancelled": return "bg-red-100 text-red-700";
      default: return "bg-blue-100 text-blue-800";
    }
  };

  // Filter today's appointments
  const todayAppointments = appointments.filter((apt) => {
    const aptDate = new Date(apt.scheduled_at);
    const today = new Date();
    return aptDate.toDateString() === today.toDateString();
  });

  const filteredAppointments = appointments.filter((apt) => {
    if (dateFilter === "all") return true;
    const aptDate = new Date(apt.scheduled_at);
    const now = new Date();
    if (dateFilter === "today") return aptDate.toDateString() === now.toDateString();
    const diffDays = Math.abs(aptDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (dateFilter === "week") return diffDays <= 7;
    return diffDays <= 30;
  });

  // Get upcoming appointments (including today and future)
  const upcomingAppointments = appointments.filter(
    (apt) => apt.status !== "cancelled"
  );

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    toast.success("Meeting link copied");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleUpdateStatus = async (
    id: string,
    status: Consultation["status"],
    extra?: { diagnosis?: string; prescription?: string; notes?: string }
  ) => {
    setUpdatingId(id);
    try {
      const response = await appointmentsAPI.update(id, { status, ...extra });
      if (response.error) {
        toast.error(`Failed to update: ${response.error}`);
      } else {
        setAppointments((prev) =>
          prev.map((apt) =>
            apt.id === id ? { ...apt, status, ...(extra || {}) } : apt
          )
        );
        toast.success(`Appointment marked as ${status}`);
      }
    } catch {
      toast.error("Failed to update appointment");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveCompletion = async () => {
    if (!completingApt) return;
    await handleUpdateStatus(completingApt.id, "completed", completionForm);
    setCompletingApt(null);
    setCompletionForm({ diagnosis: "", prescription: "", notes: "" });
  };

  // Calculate completed consultations
  const completedConsultations = appointments.filter(
    (apt) => apt.status === "completed"
  );

  // Get unique patients
  const uniquePatients = new Set(appointments.map((apt) => apt.customer_id));

  const stats = [
    {
      label: "Today's Appointments",
      value: todayAppointments.length.toString(),
      icon: Calendar,
      color: "text-blue-600",
    },
    {
      label: "Total Appointments",
      value: appointments.length.toString(),
      icon: Users,
      color: "text-green-600",
    },
    {
      label: "Completed",
      value: completedConsultations.length.toString(),
      icon: CheckCircle,
      color: "text-yellow-600",
    },
    {
      label: "Unique Patients",
      value: uniquePatients.size.toString(),
      icon: Users,
      color: "text-purple-600",
    },
  ];

  const renderOverview = () => (
    <div className="space-y-6">
      {/* Welcome Section */}
      <Card className="p-6 bg-gradient-to-r from-green-50 to-emerald-50">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Good day, {doctorDisplayName}!
            </h2>
            <p className="text-gray-600">
              {loadingAppointments
                ? "Loading appointments..."
                : todayAppointments.length === 0
                  ? "No appointments scheduled for today."
                  : `You have ${todayAppointments.length} appointment${todayAppointments.length !== 1 ? "s" : ""
                  } scheduled for today.`}
            </p>
          </div>
          <div className="bg-green-600 p-4 rounded-full">
            <Users className="text-white" size={32} />
          </div>
        </div>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card key={index} className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">
                    {stat.label}
                  </p>
                  <p className="text-2xl font-bold text-gray-900">
                    {stat.value}
                  </p>
                </div>
                <Icon className={stat.color} size={24} />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Upcoming Appointments */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Upcoming Appointments
          </h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveTab("appointments")}
          >
            View All
          </Button>
        </div>
        {loadingAppointments ? (
          <div className="text-center py-8">
            <p className="text-gray-500">Loading appointments...</p>
          </div>
        ) : appointmentsError ? (
          <div className="text-center py-8">
            <AlertCircle className="mx-auto text-red-400 mb-4" size={48} />
            <p className="text-red-600 mb-2">{appointmentsError}</p>
            <Button size="sm" onClick={fetchAppointments}>
              Retry
            </Button>
          </div>
        ) : upcomingAppointments.length === 0 ? (
          <div className="text-center py-8">
            <Calendar className="mx-auto text-gray-400 mb-4" size={48} />
            <p className="text-gray-500">No upcoming appointments.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {upcomingAppointments.slice(0, 5).map((appointment) => (
              <div
                key={appointment.id}
                className="border border-gray-200 rounded-lg p-4 bg-white"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-4">
                    <div
                      className={`p-2 rounded-full ${appointment.status === "ongoing"
                          ? "bg-green-100"
                          : "bg-blue-100"
                        }`}
                    >
                      <Video
                        className={
                          appointment.status === "ongoing"
                            ? "text-green-600"
                            : "text-blue-600"
                        }
                        size={20}
                      />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {appointment.customer_name ||
                          appointment.patient ||
                          "Patient"}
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
                      {appointment.notes && (
                        <p className="text-sm text-gray-500">
                          Notes: {appointment.notes}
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
                        Join Meeting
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
                  {appointment.status === "scheduled" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={updatingId === appointment.id}
                      onClick={() => handleUpdateStatus(appointment.id, "ongoing")}
                    >
                      ▶ Start
                    </Button>
                  )}
                  {appointment.status !== "completed" && appointment.status !== "cancelled" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={updatingId === appointment.id}
                      onClick={() => {
                        setCompletingApt(appointment);
                        setCompletionForm({
                          diagnosis: appointment.diagnosis || "",
                          prescription: appointment.prescription || "",
                          notes: appointment.notes || "",
                        });
                      }}
                    >
                      ✓ Complete
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-6 cursor-pointer" hover onClick={() => setActiveTab("appointments")}>
          <div className="flex items-center space-x-4">
            <div className="bg-blue-100 p-3 rounded-full">
              <Calendar className="text-blue-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Manage Schedule</h3>
              <p className="text-sm text-gray-600">View all appointments</p>
            </div>
          </div>
        </Card>

        <Card className="p-6 cursor-pointer" hover onClick={() => setActiveTab("patients")}>
          <div className="flex items-center space-x-4">
            <div className="bg-green-100 p-3 rounded-full">
              <MessageCircle className="text-green-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Patient History</h3>
              <p className="text-sm text-gray-600">{completedConsultations.length} completed</p>
            </div>
          </div>
        </Card>

        <Card className="p-6 cursor-pointer" hover onClick={() => onNavigate?.("profile")}>
          <div className="flex items-center space-x-4">
            <div className="bg-purple-100 p-3 rounded-full">
              <TrendingUp className="text-purple-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Doctor Profile</h3>
              <p className="text-sm text-gray-600">Update your details</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );

  const renderAppointments = () => (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            All Appointments ({filteredAppointments.length})
          </h3>
          <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-lg">
            {([
              { id: "all", label: "All" },
              { id: "today", label: "Today" },
              { id: "week", label: "This Week" },
              { id: "month", label: "This Month" },
            ] as const).map((f) => (
              <button
                key={f.id}
                onClick={() => setDateFilter(f.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${dateFilter === f.id
                  ? "bg-white text-blue-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
                  }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {loadingAppointments ? (
          <div className="text-center py-8">
            <p className="text-gray-500">Loading appointments...</p>
          </div>
        ) : appointmentsError ? (
          <div className="text-center py-8">
            <AlertCircle className="mx-auto text-red-400 mb-4" size={48} />
            <p className="text-red-600 mb-2">{appointmentsError}</p>
            <Button size="sm" onClick={fetchAppointments}>
              Retry
            </Button>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="text-center py-8">
            <Calendar className="mx-auto text-gray-400 mb-4" size={48} />
            <p className="text-gray-500">No appointments found for this filter.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredAppointments.map((appointment) => (
              <div
                key={appointment.id}
                className="border border-gray-200 rounded-lg p-4 bg-white"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                      <Video size={20} className="text-blue-600" />
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900">
                        {appointment.customer_name ||
                          appointment.patient ||
                          "Patient"}
                      </h4>
                      <p className="text-sm text-gray-600">
                        {formatDate(appointment.scheduled_at)}
                      </p>
                      {appointment.symptoms &&
                        appointment.symptoms.length > 0 && (
                          <p className="text-sm text-gray-500">
                            Symptoms: {appointment.symptoms.join(", ")}
                          </p>
                        )}
                      {appointment.notes && (
                        <p className="text-sm text-gray-500">
                          Notes: {appointment.notes}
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
                        Join Video Meeting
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
                  {appointment.status === "scheduled" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={updatingId === appointment.id}
                      onClick={() => handleUpdateStatus(appointment.id, "ongoing")}
                    >
                      ▶ Start
                    </Button>
                  )}
                  {appointment.status !== "completed" && appointment.status !== "cancelled" && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={updatingId === appointment.id}
                        onClick={() => {
                          setCompletingApt(appointment);
                          setCompletionForm({
                            diagnosis: appointment.diagnosis || "",
                            prescription: appointment.prescription || "",
                            notes: appointment.notes || "",
                          });
                        }}
                      >
                        ✓ Complete
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={updatingId === appointment.id}
                        onClick={() => handleUpdateStatus(appointment.id, "cancelled")}
                      >
                        Cancel
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );

  const renderPatients = () => (
    <div className="space-y-6">
      <Card className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Completed Consultations
        </h3>
        {loadingAppointments ? (
          <div className="text-center py-8">
            <p className="text-gray-500">Loading consultations...</p>
          </div>
        ) : completedConsultations.length === 0 ? (
          <div className="text-center py-8">
            <Users className="mx-auto text-gray-400 mb-4" size={48} />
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
                    {consultation.customer_name ||
                      consultation.patient ||
                      "Patient"}
                  </h4>
                  <span className="text-sm text-gray-500">
                    {formatDate(consultation.scheduled_at)}
                  </span>
                </div>
                {consultation.symptoms && consultation.symptoms.length > 0 && (
                  <p className="text-gray-600 mb-2">
                    Symptoms: {consultation.symptoms.join(", ")}
                  </p>
                )}
                {consultation.notes && (
                  <p className="text-gray-600 mb-2">
                    Notes: {consultation.notes}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-500">
                    Duration: {consultation.duration} min
                  </span>
                  <span className="inline-flex px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                    {consultation.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">{/* Container provided by App.tsx */}
      {/* Complete Appointment Modal */}
      <Modal
        isOpen={!!completingApt}
        onClose={() => setCompletingApt(null)}
        title="Complete Consultation"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Patient: <strong>{completingApt?.customer_name || "Patient"}</strong>
          </p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Diagnosis</label>
            <input
              type="text"
              value={completionForm.diagnosis}
              onChange={(e) => setCompletionForm({ ...completionForm, diagnosis: e.target.value })}
              placeholder="e.g. Viral fever"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Prescription</label>
            <textarea
              value={completionForm.prescription}
              onChange={(e) => setCompletionForm({ ...completionForm, prescription: e.target.value })}
              placeholder="e.g. Paracetamol 500mg twice daily for 5 days"
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={completionForm.notes}
              onChange={(e) => setCompletionForm({ ...completionForm, notes: e.target.value })}
              placeholder="Follow-up instructions..."
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCompletingApt(null)}>Cancel</Button>
            <Button
              onClick={handleSaveCompletion}
              disabled={updatingId === completingApt?.id}
            >
              Save & Complete
            </Button>
          </div>
        </div>
      </Modal>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Doctor Dashboard
        </h1>
        <p className="text-gray-600">Manage your practice and patients</p>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: "overview", label: "Overview", icon: TrendingUp },
            { id: "appointments", label: "Appointments", icon: Calendar },
            { id: "patients", label: "Patients", icon: Users },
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
        {activeTab === "patients" && renderPatients()}
      </motion.div>
    </div>
  );
};

export default DoctorDashboard;
