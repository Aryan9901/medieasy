import React, { useState, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { Users, Star, Video, Clock, Phone, AlertCircle, RefreshCw, Search } from "lucide-react";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { Doctor } from "../../types";
import { doctorsAPI, appointmentsAPI } from "../../lib/supabase";
import { buildDirectJitsiUrl } from "../../lib/utils";
import { useAuth } from "../../contexts/AuthContext";
import toast from "react-hot-toast";

const DoctorList: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "available">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [specializationFilter, setSpecializationFilter] = useState("");
  const [bookingDoctorId, setBookingDoctorId] = useState<string | null>(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [symptoms, setSymptoms] = useState("");

  useEffect(() => {
    fetchDoctors();
  }, []);

  const isDoctorAvailable = (doctor: Doctor) =>
    doctor.available !== undefined ? Boolean(doctor.available) : Boolean(doctor.availability);

  const fetchDoctors = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await doctorsAPI.getAll();
      if (response.error) {
        setError(response.error);
      } else {
        const inner = (response.data as { data?: unknown })?.data;
        const list = Array.isArray(response.data)
          ? response.data
          : Array.isArray(inner)
            ? inner
            : [];
        setDoctors(list as Doctor[]);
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
    setBookingSubmitting(true);
    try {
      const response = await appointmentsAPI.create({
        doctor_id: doctor.id,
        scheduled_at: new Date(scheduledAt).toISOString(),
        symptoms: symptoms ? symptoms.split(",").map((s) => s.trim()).filter(Boolean) : [],
      });
      if (response.error) {
        toast.error(`Booking failed: ${response.error}`);
        return;
      }
      const apt = ((response.data as { data?: { meeting_link?: string } })?.data ||
        response.data) as { meeting_link?: string };
      toast.success(`Appointment booked with ${doctor.name}!`);
      if (apt?.meeting_link) {
        const opened = window.open(buildDirectJitsiUrl(apt.meeting_link), "_blank", "noopener,noreferrer");
        if (!opened) {
          toast("Popup blocked — open the call from Appointments.", { icon: "📹" });
        }
      }
      setBookingDoctorId(null);
      setScheduledAt("");
      setSymptoms("");
    } catch {
      toast.error("Failed to book appointment. Please try again.");
    } finally {
      setBookingSubmitting(false);
    }
  };

  const specializations = useMemo(
    () => Array.from(new Set(doctors.map((d) => d.specialization).filter(Boolean))).sort(),
    [doctors]
  );

  const filteredDoctors = doctors.filter((doctor) => {
    if (filter === "available" && !isDoctorAvailable(doctor)) return false;
    if (specializationFilter && doctor.specialization !== specializationFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = doctor.name.toLowerCase().includes(q);
      const matchSpec = doctor.specialization?.toLowerCase().includes(q);
      const matchLoc = doctor.location?.toLowerCase().includes(q);
      if (!matchName && !matchSpec && !matchLoc) return false;
    }
    return true;
  });

  const getInitials = (name: string) =>
    name.replace(/^Dr\.\s*/i, "").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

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
    <div className="space-y-6">
      <div className="text-center mb-6">
        <div className="bg-blue-600 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
          <Users className="text-white" size={32} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {t("available_doctors")}
        </h1>
        <p className="text-gray-600">Connect with qualified doctors for consultations</p>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by doctor name, specialization, or city..."
            className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          />
        </div>

        <select
          value={specializationFilter}
          onChange={(e) => setSpecializationFilter(e.target.value)}
          className="px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          <option value="">All Specializations</option>
          {specializations.map((spec) => (
            <option key={spec} value={spec}>{spec}</option>
          ))}
        </select>

        <div className="bg-gray-100 p-1 rounded-lg flex justify-center">
          {(["all", "available"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${filter === f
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
            {filter === "available" ? "No doctors available right now." : "No doctors match your search."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDoctors.map((doctor, index) => {
            const avail = isDoctorAvailable(doctor);
            return (
              <motion.div
                key={doctor.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card className="p-6 h-full flex flex-col" hover>
                  <div className="text-center flex-1">
                    <div className="relative mb-4 inline-block">
                      {doctor.avatar_url ? (
                        <img
                          src={doctor.avatar_url}
                          alt={doctor.name}
                          className="w-20 h-20 rounded-full mx-auto object-cover"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-full mx-auto bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-xl font-bold flex items-center justify-center shadow-md">
                          {getInitials(doctor.name)}
                        </div>
                      )}
                      {avail && (
                        <div className="absolute bottom-0 right-0 w-5 h-5 bg-green-500 rounded-full border-2 border-white" title="Available" />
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

                    <p className="text-lg font-bold text-blue-600 mb-0.5">
                      {doctor.consultation_fee ? `₹${doctor.consultation_fee}` : "Free"}
                    </p>
                    <p className="text-xs text-gray-400 mb-3">per consultation</p>

                    <div className="text-xs text-gray-500 mb-3">
                      Languages: {Array.isArray(doctor.languages) ? doctor.languages.join(", ") : "English"}
                    </div>

                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-xs font-medium mb-4 ${avail
                          ? "bg-green-100 text-green-700"
                          : "bg-red-100 text-red-700"
                        }`}
                    >
                      {avail ? "Available" : "Unavailable"}
                    </span>
                  </div>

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
                        <Button
                          size="sm"
                          className="flex-1"
                          loading={bookingSubmitting}
                          onClick={() => handleBookAppointment(doctor)}
                        >
                          Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="flex-1"
                          onClick={() => setBookingDoctorId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex space-x-2 pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        disabled={!avail}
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
                        disabled={!avail}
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
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DoctorList;
