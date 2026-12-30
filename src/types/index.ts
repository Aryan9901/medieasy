export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  age?: number;
  gender?: "male" | "female" | "other";
  language?: string;
  location?: string;
  role: "customer" | "doctor" | "manager";
  avatar_url?: string;
  created_at: string;
  updated_at?: string;
  doctor_profile?: Record<string, unknown>;
}

export interface Doctor extends User {
  role: "doctor";
  specialization: string;
  experience: number | string;
  languages: string[];
  availability?: boolean;
  available?: boolean;
  rating: number;
  consultation_fee: number;
  license_number?: string;
  verified: boolean;
  bio?: string;
  education?: string[];
  certifications?: string[];
  working_hours?: {
    start: string;
    end: string;
    days: string[];
  };
  alternateContact?: {
    name: string;
    phone: string;
    relationship: string;
    available: boolean;
  };
}

export interface Customer extends User {
  role: "customer";
  medical_history?: string[];
  allergies?: string[];
  current_medications?: string[];
  emergency_contact?: {
    name: string;
    phone: string;
    relationship: string;
  };
}

export interface Manager extends User {
  role: "manager";
  permissions: string[];
  department: string;
}

export interface Consultation {
  id: string;
  customer_id: string;
  doctor_id: string;
  type: "video" | "audio" | "chat";
  status: "scheduled" | "ongoing" | "completed" | "cancelled";
  scheduled_at: string;
  duration: number;
  symptoms: string[];
  diagnosis?: string;
  prescription?: string;
  notes?: string;
  rating?: number;
  feedback?: string;
  meeting_link?: string;
  created_at: string;
  // Optional display properties from API joins
  patient?: string;
  doctor?: string;
  customer_name?: string;
  doctor_name?: string;
  time?: string;
}

export interface HealthRecord {
  id: string;
  customer_id: string;
  consultation_id?: string;
  type:
    | 'consultation'
    | 'symptom_check'
    | 'prescription'
    | 'lab_report'
    | 'vaccination'
    | 'imaging'
    | 'discharge_summary'
    | 'other';
  title: string;
  description: string;
  data: Record<string, unknown>;
  attachments?: string[];
  doctor_name?: string;
  consultation_date?: string;
  created_at: string;
}

export interface Message {
  id: string;
  consultation_id: string;
  sender_id: string;
  sender_type: "customer" | "doctor" | "ai";
  content: string;
  type: "text" | "image" | "file";
  timestamp: Date;
}

export interface EmergencyContact {
  name: string;
  phone: string;
  type: "ambulance" | "hospital" | "doctor" | "family";
  location?: string;
  alternateContact?: {
    name: string;
    phone: string;
    available: boolean;
  };
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  read: boolean;
  created_at: string;
}
