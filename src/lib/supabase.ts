import type { User } from "../types";

// API configuration for custom backend
const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5001/api";

interface ApiResponse<T = any> {
  data?: T;
  error?: string;
  message?: string;
}

interface AuthResponse {
  token: string;
  user: User;
  message?: string;
}

interface UserResponse {
  user: User;
  message?: string;
}

class ApiClient {
  private baseURL: string;
  private token: string | null = null;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
    this.token = localStorage.getItem("auth_token");
  }

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem("auth_token", token);
    } else {
      localStorage.removeItem("auth_token");
    }
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const url = `${this.baseURL}${endpoint}`;

    const config: RequestInit = {
      headers: {
        "Content-Type": "application/json",
        ...(this.token && { Authorization: `Bearer ${this.token}` }),
        ...options.headers,
      },
      ...options,
    };

    try {
      const response = await fetch(url, config);

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Request failed" }));
        return { error: errorData.error || `HTTP ${response.status}` };
      }

      const data = await response.json();
      return { data: data, message: data.message };
    } catch (error) {
      console.error("API request failed:", error);
      return { error: "Network error" };
    }
  }

  async get<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: "GET" });
  }

  async post<T>(endpoint: string, data?: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: "POST",
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async put<T>(endpoint: string, data?: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: "PUT",
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async patch<T>(endpoint: string, data?: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: "PATCH",
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: "DELETE" });
  }
}

export const apiClient = new ApiClient(API_BASE_URL);

// Auth API functions
export const authAPI = {
  signUp: async (userData: {
    email: string;
    password: string;
    name: string;
    phone?: string;
    age?: number;
    gender?: string;
    language?: string;
    location?: string;
    role?: string;
  }) => {
    const response = await apiClient.post<AuthResponse>(
      "/auth/signup",
      userData
    );
    if (response.data?.token) {
      apiClient.setToken(response.data.token);
    }
    return response;
  },

  signIn: async (email: string, password: string) => {
    const response = await apiClient.post<AuthResponse>("/auth/signin", {
      email,
      password,
    });
    if (response.data?.token) {
      apiClient.setToken(response.data.token);
    }
    return response;
  },

  signOut: async () => {
    const response = await apiClient.post("/auth/signout");
    apiClient.setToken(null);
    return response;
  },

  getCurrentUser: async () => {
    return apiClient.get<UserResponse>("/auth/me");
  },

  updateProfile: async (userData: Partial<User>) => {
    return apiClient.put<UserResponse>("/auth/profile", userData);
  },

  changePassword: async (currentPassword: string, newPassword: string) => {
    return apiClient.post<{ message: string }>("/auth/change-password", {
      currentPassword,
      newPassword,
    });
  },
};

// Appointments API functions
export const appointmentsAPI = {
  create: async (appointmentData: {
    doctor_id: string;
    scheduled_at: string;
    notes?: string;
    symptoms?: string[];
    customer_id?: string;
  }) => {
    return apiClient.post<any>("/appointments", appointmentData);
  },

  getAll: async () => {
    return apiClient.get<any>("/appointments");
  },

  getById: async (id: string) => {
    return apiClient.get<any>(`/appointments/${id}`);
  },

  update: async (
    id: string,
    data: {
      status?: string;
      notes?: string;
      diagnosis?: string;
      prescription?: string;
      rating?: number;
      feedback?: string;
    }
  ) => {
    return apiClient.patch<any>(`/appointments/${id}`, data);
  },

  cancel: async (id: string) => {
    return apiClient.delete(`/appointments/${id}`);
  },
};

// Doctors API functions
export const doctorsAPI = {
  getAll: async (params?: { available?: boolean; specialization?: string }) => {
    const queryParams = new URLSearchParams();
    if (params?.available !== undefined) {
      queryParams.append("available", String(params.available));
    }
    if (params?.specialization) {
      queryParams.append("specialization", params.specialization);
    }
    const queryString = queryParams.toString();
    return apiClient.get<any>(`/doctors${queryString ? `?${queryString}` : ""}`);
  },

  getById: async (id: string) => {
    return apiClient.get<any>(`/doctors/${id}`);
  },

  create: async (doctorData: {
    name: string;
    email?: string;
    password?: string;
    phone?: string;
    location?: string;
    specialization: string;
    experience?: string | number;
    languages?: string[];
    consultation_fee?: number;
    license_number?: string;
    bio?: string;
    available?: boolean;
  }) => {
    return apiClient.post<any>("/doctors", doctorData);
  },

  update: async (
    id: string,
    data: {
      available?: boolean;
      rating?: number;
      specialization?: string;
      experience?: string | number;
      consultation_fee?: number;
      bio?: string;
      languages?: string[];
      verified?: boolean;
    }
  ) => {
    return apiClient.patch<any>(`/doctors/${id}`, data);
  },

  delete: async (id: string) => {
    return apiClient.delete(`/doctors/${id}`);
  },
};

// Health Records API
export const healthRecordsAPI = {
  /**
   * Upload a new health record. Pass a FormData that may include
   * attachments (files) plus text fields: type, title, description, data.
   */
  create: async (formData: FormData) => {
    const url = `${API_BASE_URL}/health-records`;
    const token = localStorage.getItem('auth_token');
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          ...(token && { Authorization: `Bearer ${token}` }),
          // Do NOT set Content-Type – browser sets it with the boundary
        },
        body: formData,
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Upload failed' }));
        return { error: err.error || `HTTP ${response.status}` };
      }
      const data = await response.json();
      return { data: data, message: data.message };
    } catch {
      return { error: 'Network error' };
    }
  },

  getAll: async (params?: { type?: string; search?: string; limit?: number; offset?: number }) => {
    const qs = new URLSearchParams();
    if (params?.type)   qs.append('type', params.type);
    if (params?.search) qs.append('search', params.search);
    if (params?.limit)  qs.append('limit', String(params.limit));
    if (params?.offset) qs.append('offset', String(params.offset));
    return apiClient.get<any>(`/health-records${qs.toString() ? `?${qs}` : ''}`);
  },

  getById: async (id: string) => apiClient.get<any>(`/health-records/${id}`),

  update: async (id: string, formData: FormData) => {
    const url = `${API_BASE_URL}/health-records/${id}`;
    const token = localStorage.getItem('auth_token');
    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: { ...(token && { Authorization: `Bearer ${token}` }) },
        body: formData,
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Update failed' }));
        return { error: err.error || `HTTP ${response.status}` };
      }
      const data = await response.json();
      return { data: data, message: data.message };
    } catch {
      return { error: 'Network error' };
    }
  },

  delete: async (id: string) => apiClient.delete(`/health-records/${id}`),

  extractInfo: async (id: string) => apiClient.get<any>(`/health-records/${id}/extract`),

  fetchAttachmentBlob: async (filename: string): Promise<{ url?: string; error?: string }> => {
    const safeName = filename.replace(/\\/g, '/').split('/').pop() || filename;
    const token = localStorage.getItem('auth_token');
    try {
      const response = await fetch(`${API_BASE_URL}/health-records/file/${encodeURIComponent(safeName)}`, {
        headers: { ...(token && { Authorization: `Bearer ${token}` }) },
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'File unavailable' }));
        return { error: err.error || `HTTP ${response.status}` };
      }
      const blob = await response.blob();
      return { url: URL.createObjectURL(blob) };
    } catch {
      return { error: 'Network error' };
    }
  },
};

// ABHA API
export const abhaAPI = {
  /** Send OTP to mobile for ABHA creation */
  sendOtp: async (mobile: string, purpose = 'register') =>
    apiClient.post('/abha/send-otp', { mobile, purpose }),

  /** Verify OTP and create ABHA profile */
  verifyOtp: async (txnId: string, otp: string, profileData?: {
    name?: string; dob?: string; gender?: string;
    mobile?: string; state?: string; district?: string;
  }) => apiClient.post('/abha/verify-otp', { txnId, otp, ...profileData }),

  /** Link existing ABHA number/address */
  link: async (data: { abhaNumber?: string; abhaAddress?: string; name?: string; mobile?: string }) =>
    apiClient.post('/abha/link', data),

  /** Get stored ABHA profile */
  getProfile: async () => apiClient.get<any>('/abha/profile'),

  /** Get all consent requests */
  getConsents: async () => apiClient.get<any>('/abha/consents'),

  /** Raise a consent request */
  requestConsent: async (data?: {
    hipId?: string; dateFrom?: string; dateTo?: string; purpose?: string;
  }) => apiClient.post('/abha/consent', data || {}),

  /** Trigger data fetch for a granted consent */
  fetchHealthInfo: async (consentId: string) =>
    apiClient.post('/abha/health-info/request', { consentId }),

  /** Get synced ABHA health records */
  getRecords: async () => apiClient.get<any>('/abha/records'),

  /** Get event queue history */
  getEvents: async () => apiClient.get<any>('/abha/events'),

  // Legacy aliases kept for backward compatibility
  verify: async (data: { abhaNumber?: string; abhaAddress?: string }) =>
    apiClient.post('/abha/link', data),
  sync: async (data: { abhaNumber?: string; abhaAddress?: string }) =>
    apiClient.post('/abha/link', data),
};

// Utility functions for backward compatibility
export const getCurrentUser = async () => {
  const response: any = await authAPI.getCurrentUser();
  return response.data?.user || null;
};

export const getCurrentSession = async () => {
  const token = localStorage.getItem("auth_token");
  if (!token) return null;

  const user = await getCurrentUser();
  return user ? { user, access_token: token } : null;
};

// Initialize token from localStorage on app start
const storedToken = localStorage.getItem("auth_token");
if (storedToken) {
  apiClient.setToken(storedToken);
}
