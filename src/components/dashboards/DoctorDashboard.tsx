import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Calendar,
  Users,
  Clock,
  DollarSign,
  Video,
  Phone,
  MessageCircle,
  Star,
  TrendingUp,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  Copy,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import Card from "../ui/Card";
import Button from "../ui/Button";
import { formatDate, formatTime } from "../../lib/utils";
import { Consultation } from "../../types";
import { appointmentsAPI } from "../../lib/supabase";
import toast from "react-hot-toast";
import Modal from "../ui/Modal";
import VideoCall from "../doctors/VideoCall";

const DoctorDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<{ meetingLink: string; patientName: string } | null>(null);
  const [appointments, setAppointments] = useState<Consultation[]>([]);
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [appointmentsError, setAppointmentsError] = useState<string | null>(
    null
  );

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
      const response: any = await appointmentsAPI.getAll();
      if (response.error) {
        setAppointmentsError(response.error);
        console.error("Error fetching appointments:", response.error);
      } else if (response.data) {
        const appointmentsData = Array.isArray(response.data) ? response.data : [];
        setAppointments(appointmentsData);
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

  // Filter today's appointments
  const todayAppointments = appointments.filter((apt) => {
    const aptDate = new Date(apt.scheduled_at);
    const today = new Date();
    return aptDate.toDateString() === today.toDateString();
  });

  // Get upcoming appointments (including today and future)
  const upcomingAppointments = appointments;

  console.log("Upcoming Appointments:", upcomingAppointments);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleUpdateStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    try {
      const response = await appointmentsAPI.update(id, { status });
      if (response.error) {
        toast.error(`Failed to update: ${response.error}`);
      } else {
        setAppointments((prev) =>
          prev.map((apt) => (apt.id === id ? { ...apt, status: status as any } : apt))
        );
        toast.success(`Appointment marked as ${status}`);
      }
    } catch {
      toast.error("Failed to update appointment");
    } finally {
      setUpdatingId(null);
    }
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
              Good morning, Dr. {user?.name}!
            </h2>
            <p className="text-gray-600">
              {loadingAppointments
                ? "Loading appointments..."
                : todayAppointments.length === 0
                ? "No appointments scheduled for today."
                : `You have ${todayAppointments.length} appointment${
                    todayAppointments.length !== 1 ? "s" : ""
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
                      className={`p-2 rounded-full ${
                        appointment.status === "ongoing"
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
                    className={`px-3 py-1 rounded-full text-xs font-medium ${
                      appointment.status === "ongoing"
                        ? "bg-green-100 text-green-800"
                        : "bg-blue-100 text-blue-800"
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

                    <div className="flex space-x-2 flex-wrap gap-1">
                      <Button
                        size="sm"
                        onClick={() =>
                          setActiveCall({
                            meetingLink: appointment.meeting_link!,
                            patientName: appointment.customer_name || appointment.patient || "Patient",
                          })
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
                      {appointment.status !== "completed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={updatingId === appointment.id}
                          onClick={() => handleUpdateStatus(appointment.id, "completed")}
                        >
                          ✓ Complete
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-6 cursor-pointer" hover>
          <div className="flex items-center space-x-4">
            <div className="bg-blue-100 p-3 rounded-full">
              <Calendar className="text-blue-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Manage Schedule</h3>
              <p className="text-sm text-gray-600">Update availability</p>
            </div>
          </div>
        </Card>

        <Card className="p-6 cursor-pointer" hover>
          <div className="flex items-center space-x-4">
            <div className="bg-green-100 p-3 rounded-full">
              <MessageCircle className="text-green-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Patient Messages</h3>
              <p className="text-sm text-gray-600">3 unread messages</p>
            </div>
          </div>
        </Card>

        <Card className="p-6 cursor-pointer" hover>
          <div className="flex items-center space-x-4">
            <div className="bg-purple-100 p-3 rounded-full">
              <TrendingUp className="text-purple-600" size={24} />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Analytics</h3>
              <p className="text-sm text-gray-600">View performance</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );

  const renderAppointments = () => (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            All Appointments
          </h3>
          <div className="flex space-x-2">
            <Button variant="ghost" size="sm">
              Today
            </Button>
            <Button variant="ghost" size="sm">
              This Week
            </Button>
            <Button variant="ghost" size="sm">
              This Month
            </Button>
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
        ) : appointments.length === 0 ? (
          <div className="text-center py-8">
            <Calendar className="mx-auto text-gray-400 mb-4" size={48} />
            <p className="text-gray-500">No appointments found.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {appointments.map((appointment) => (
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
                    className={`px-3 py-1 rounded-full text-xs font-medium ${
                      appointment.status === "ongoing"
                        ? "bg-green-100 text-green-800"
                        : "bg-blue-100 text-blue-800"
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

                    <div className="flex space-x-2 flex-wrap gap-1">
                      <Button
                        size="sm"
                        onClick={() =>
                          setActiveCall({
                            meetingLink: appointment.meeting_link!,
                            patientName: appointment.customer_name || appointment.patient || "Patient",
                          })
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
                      {appointment.status !== "completed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={updatingId === appointment.id}
                          onClick={() => handleUpdateStatus(appointment.id, "completed")}
                        >
                          ✓ Complete
                        </Button>
                      )}
                      {appointment.status === "scheduled" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={updatingId === appointment.id}
                          onClick={() => handleUpdateStatus(appointment.id, "ongoing")}
                        >
                          ▶ Start
                        </Button>
                      )}
                    </div>
                  </>
                )}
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
    <div className="max-w-7xl mx-auto p-6">
      {/* Video Call Modal */}
      {activeCall && (
        <Modal
          isOpen={!!activeCall}
          onClose={() => setActiveCall(null)}
          title={`Video Call — ${activeCall.patientName}`}
          size="xl"
        >
          <VideoCall
            meetingLink={activeCall.meetingLink}
            displayName={user?.name || "Doctor"}
            onEndCall={() => setActiveCall(null)}
          />
        </Modal>
      )}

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
        {activeTab === "patients" && renderPatients()}
      </motion.div>
    </div>
  );
};

export default DoctorDashboard;
