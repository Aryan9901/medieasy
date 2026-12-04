import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { Users, Star, Video, Clock, Phone, AlertCircle, RefreshCw } from "lucide-react";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { Doctor } from "../../types";
import { doctorsAPI, appointmentsAPI } from "../../lib/supabase";
import { useAuth } from "../../contexts/AuthContext";
import toast from "react-hot-toast";

const DoctorList: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [bookingDoctorId, setBookingDoctorId] = useState<string | null>(null);
  const [scheduledAt, setScheduledAt] = useState("");
  const [symptoms, setSymptoms] = useState("");

  useEffect(() => {
    fetchDoctors();
  }, []);

  const fetchDoctors = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await doctorsAPI.getAll();
      if (response.error) {
        setError(response.error);
      } else {
        setDoctors(Array.isArray(response.data) ? response.data : []);
      }
    } catch {
      setError("Failed to load doctors. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleBookAppointment = async (doctor: Doctor) => {
    if (!scheduledAt) {
      toast.error("Please select a date and time");
      return;
    }
    try {
      const response = await appointmentsAPI.create({
        doctor_id: doctor.id,
        scheduled_at: new Date(scheduledAt).toISOString(),
        symptoms: symptoms ? symptoms.split(",").map((s) => s.trim()) : [],
      });
      if (response.error) {
        toast.error(`Booking failed: ${response.error}`);
        return;
      }
      const apt = response.data as any;
      toast.success(`Appointment booked with ${doctor.name}!`);
      // Open meeting link immediately
      if (apt?.meeting_link) {
        window.open(buildJitsiUrl(apt.meeting_link), "_blank");
      }
      setBookingDoctorId(null);
      setScheduledAt("");
      setSymptoms("");
    } catch {
      toast.error("Failed to book appointment. Please try again.");
    }
  };

  // Append Jitsi config params so both sides join directly without moderator gate
  const buildJitsiUrl = (baseUrl: string) => {
    return `${baseUrl}#config.prejoinPageEnabled=false&config.requireDisplayName=false&config.startWithAudioMuted=false&config.startWithVideoMuted=false`;
  };

  const filteredDoctors = doctors.filter((doctor) => {
    if (filter === "available") return doctor.availability;
    return true;
  });

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto text-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-500">Loading doctors...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-6xl mx-auto text-center py-20">
        <AlertCircle className="mx-auto text-red-400 mb-4" size={48} />
        <p className="text-red-600 mb-4">{error}</p>
        <Button onClick={fetchDoctors}>
          <RefreshCw size={16} className="mr-2" /> Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="text-center mb-8">
        <div className="bg-blue-600 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
          <Users className="text-white" size={32} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {t("available_doctors")}
        </h1>
        <p className="text-gray-600">Connect with qualified doctors for consultations</p>
      </div>

      <div className="flex justify-center mb-6">
        <div className="bg-gray-100 p-1 rounded-lg">
          {["all", "available"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                filter === f
                  ? "bg-white text-blue-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {f === "all" ? "All Doctors" : "Available Now"}
            </button>
          ))}
        </div>
      </div>

      {filteredDoctors.length === 0 ? (
        <div className="text-center py-16">
          <Users className="mx-auto text-gray-300 mb-4" size={56} />
          <p className="text-gray-500">
            {filter === "available" ? "No doctors available right now." : "No doctors registered yet."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDoctors.map((doctor, index) => (
            <motion.div
              key={doctor.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.08 }}
            >
              <Card className="p-6" hover>
                <div className="text-center">
                  <div className="relative mb-4 inline-block">
                    <img
                      src={
                        doctor.avatar_url ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(doctor.name)}&background=3b82f6&color=fff&size=80`
                      }
                      alt={doctor.name}
                      className="w-20 h-20 rounded-full mx-auto object-cover"
                    />
                    {doctor.availability && (
                      <div className="absolute top-0 right-0 w-5 h-5 bg-green-500 rounded-full border-2 border-white" />
                    )}
                  </div>

                  <h3 className="text-lg font-semibold text-gray-900 mb-1">{doctor.name}</h3>
                  <p className="text-sm text-blue-600 font-medium mb-1">{doctor.specialization}</p>
                  {doctor.bio && (
                    <p className="text-xs text-gray-500 mb-3 line-clamp-2">{doctor.bio}</p>
                  )}

                  <div className="flex items-center justify-center space-x-4 text-sm text-gray-500 mb-3">
                    <div className="flex items-center">
                      <Star className="text-yellow-400 mr-1" size={14} />
                      <span>{doctor.rating || "New"}</span>
                    </div>
                    <div className="flex items-center">
                      <Clock className="mr-1" size={14} />
                      <span>{doctor.experience}</span>
                    </div>
                  </div>

                  <p className="text-lg font-bold text-blue-600 mb-1">
                    ₹{doctor.consultation_fee || "Free"}
                  </p>
                  <p className="text-xs text-gray-400 mb-3">per consultation</p>

                  <div className="text-xs text-gray-500 mb-4">
                    Languages: {Array.isArray(doctor.languages) ? doctor.languages.join(", ") : "English"}
                  </div>

                  <span
                    className={`inline-block px-2 py-1 rounded-full text-xs font-medium mb-4 ${
                      doctor.availability
                        ? "bg-green-100 text-green-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {doctor.availability ? "Available" : "Unavailable"}
                  </span>

                  {/* Booking form inline */}
                  {bookingDoctorId === doctor.id ? (
                    <div className="text-left space-y-3 border-t pt-4 mt-2">
                      <div>
                        <label className="text-xs font-medium text-gray-600 block mb-1">
                          Date & Time
                        </label>
                        <input
                          type="datetime-local"
                          value={scheduledAt}
                          onChange={(e) => setScheduledAt(e.target.value)}
                          min={new Date().toISOString().slice(0, 16)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-600 block mb-1">
                          Symptoms (comma-separated)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. fever, cough"
                          value={symptoms}
                          onChange={(e) => setSymptoms(e.target.value)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="flex space-x-2">
                        <Button size="sm" className="flex-1" onClick={() => handleBookAppointment(doctor)}>
                          Confirm Booking
                        </Button>
                        <Button size="sm" variant="ghost" className="flex-1" onClick={() => setBookingDoctorId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex space-x-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        disabled={!doctor.availability}
                        onClick={() => {
                          if (!user) { toast.error("Please sign in to book"); return; }
                          setBookingDoctorId(doctor.id);
                        }}
                      >
                        <Phone size={14} className="mr-1" />
                        Book
                      </Button>
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={!doctor.availability}
                        onClick={() => {
                          if (!user) { toast.error("Please sign in"); return; }
                          setBookingDoctorId(doctor.id);
                        }}
                      >
                        <Video size={14} className="mr-1" />
                        Video
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DoctorList;
