import {
  Property,
  SearchFilters,
  User,
  Inquiry,
  VisitRequest,
  Notification,
  Amenity,
  State,
  District,
  Subdistrict,
  Village,
  Locality,
  LocationSearchResult,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const FALLBACK_PROPERTY_IMAGE =
  'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800';

export function resolveImageUrl(url?: string | null): string {
  if (!url) return FALLBACK_PROPERTY_IMAGE;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const backendOrigin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
}

interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data: T;
}

class ApiError extends Error {
  status: number;
  data?: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
    this.name = 'ApiError';
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  // Cross-domain token fallback when third-party cookies are restricted
  const token = localStorage.getItem('hf_token');
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include', // Always send and receive HTTP-only cookies
    });

    if (
      attempt < maxAttempts &&
      [502, 503, 504].includes(response.status) &&
      !options.signal?.aborted
    ) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }

    const text = await response.text();
    let json: any = {};
    const looksLikeHtml =
      text.trimStart().startsWith('<!DOCTYPE') || text.trimStart().startsWith('<html');

    if (text && !looksLikeHtml) {
      try {
        json = JSON.parse(text);
      } catch (e) {
        json = { message: text };
      }
    }

    if (!response.ok) {
      const errorMsg = looksLikeHtml
        ? `Server is waking up or temporarily unavailable (HTTP ${response.status}). Please retry in a few seconds.`
        : json.message || json.errors?.[0]?.message || `Request failed with status ${response.status}`;
      throw new ApiError(errorMsg, response.status, json);
    }

    return json.data !== undefined ? json.data : json;
  }

  throw new ApiError('Request failed after retry', 503);
}

// Authentication Service
export const authApi = {
  register: async (data: any) => {
    const res = await request<{ user: User; token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res?.token) {
      localStorage.setItem('hf_token', res.token);
    }
    return res;
  },
  login: async (data: any) => {
    const res = await request<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res?.token) {
      localStorage.setItem('hf_token', res.token);
    }
    return res;
  },
  logout: async () => {
    localStorage.removeItem('hf_token');
    return request<{ success: boolean }>('/auth/logout', { method: 'POST' });
  },
  getMe: () => request<{ user: User; unreadNotifications: number; favoritePropertyIds: string[] }>('/auth/me'),
  forgotPassword: (email: string) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (data: any) => request('/auth/reset-password', { method: 'POST', body: JSON.stringify(data) }),
  changePassword: async (data: any) => {
    const res = await request<{ token?: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res?.token) {
      localStorage.setItem('hf_token', res.token);
    }
    return res;
  },
  updateProfile: (data: any) => request<{ user: User }>('/auth/profile', { method: 'PATCH', body: JSON.stringify(data) }),
};

// Properties Service
export const propertyApi = {
  getProperties: (filters: SearchFilters = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        params.append(key, String(val));
      }
    });
    return request<{ properties: Property[]; pagination: { total: number; page: number; limit: number; totalPages: number } }>(
      `/properties?${params.toString()}`,
      signal ? { signal } : {}
    );
  },
  getPropertyById: (id: string) => request<{ property: Property; similarProperties: Property[] }>(`/properties/${id}`),
  getPropertiesOnMap: (params: { neLat: number; neLng: number; swLat: number; swLng: number; minRent?: number; maxRent?: number }) => {
    const q = new URLSearchParams({
      neLat: String(params.neLat),
      neLng: String(params.neLng),
      swLat: String(params.swLat),
      swLng: String(params.swLng),
    });
    if (params.minRent) q.append('minRent', String(params.minRent));
    if (params.maxRent) q.append('maxRent', String(params.maxRent));
    return request<{ properties: any[] }>(`/properties/map?${q.toString()}`);
  },
  getOwnerProperties: () => request<{ properties: Property[] }>('/properties/owner/me'),
  createProperty: (data: any) => request<{ property: Property }>('/properties', { method: 'POST', body: JSON.stringify(data) }),
  updateProperty: (id: string, data: any) => request<{ property: Property }>(`/properties/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  updatePropertyStatus: (id: string, status: string, rejectionReason?: string) =>
    request<{ property: Property }>(`/properties/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, rejectionReason }),
    }),
  deleteProperty: (id: string) => request(`/properties/${id}`, { method: 'DELETE' }),
  uploadImages: async (files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    return request<{ images: { url: string; publicId?: string }[] }>('/properties/upload-images', {
      method: 'POST',
      body: formData,
    });
  },
  uploadEnergyBill: async (file: File) => {
    const formData = new FormData();
    formData.append('energyBill', file);
    return request<{ energyBillUrl: string }>('/properties/upload-energy-bill', {
      method: 'POST',
      body: formData,
    });
  },
  getEnergyBill: (id: string) => request<{ energyBillUrl: string }>(`/properties/${id}/energy-bill`),
};

// Favorites Service
export const favoriteApi = {
  getFavorites: () => request<{ favorites: Property[] }>('/favorites'),
  addFavorite: (propertyId: string) => request(`/favorites/${propertyId}`, { method: 'POST' }),
  removeFavorite: (propertyId: string) => request(`/favorites/${propertyId}`, { method: 'DELETE' }),
};

// Inquiries Service
export const inquiryApi = {
  createInquiry: (propertyId: string, message: string) =>
    request<{ inquiry: Inquiry }>(`/properties/${propertyId}/inquiries`, { method: 'POST', body: JSON.stringify({ message }) }),
  getTenantInquiries: () => request<{ inquiries: Inquiry[] }>('/tenant/inquiries'),
  getOwnerInquiries: () => request<{ inquiries: Inquiry[] }>('/owner/inquiries'),
  replyInquiry: (id: string, ownerReply: string) =>
    request<{ inquiry: Inquiry }>(`/inquiries/${id}/reply`, { method: 'PATCH', body: JSON.stringify({ ownerReply }) }),
};

// Visit Requests Service
export const visitApi = {
  createVisit: (propertyId: string, data: { visitDate: string; timeSlot: string; notes?: string }) =>
    request<{ visit: VisitRequest }>(`/properties/${propertyId}/visits`, { method: 'POST', body: JSON.stringify(data) }),
  getTenantVisits: () => request<{ visits: VisitRequest[] }>('/tenant/visits'),
  getOwnerVisits: () => request<{ visits: VisitRequest[] }>('/owner/visits'),
  updateVisitStatus: (id: string, status: 'ACCEPTED' | 'REJECTED' | 'COMPLETED', ownerNotes?: string) =>
    request<{ visit: VisitRequest }>(`/owner/visits/${id}`, { method: 'PATCH', body: JSON.stringify({ status, ownerNotes }) }),
  cancelVisit: (id: string) => request<{ visit: VisitRequest }>(`/visits/${id}/cancel`, { method: 'POST' }),
};

// Notifications Service
export const notificationApi = {
  getNotifications: () => request<{ notifications: Notification[] }>('/notifications'),
  markRead: (id: string) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => request('/notifications/read-all', { method: 'PATCH' }),
};

// Admin Service
export const adminApi = {
  getOverview: () => request<any>('/admin/overview'),
  getUsers: (params: { page?: number; limit?: number; role?: string; status?: string; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    if (params.role) q.append('role', params.role);
    if (params.status) q.append('status', params.status);
    if (params.search) q.append('search', params.search);
    return request<{ users: any[]; pagination: any }>(`/admin/users?${q.toString()}`);
  },
  updateUserStatus: (id: string, accountStatus: string) =>
    request(`/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ accountStatus }) }),
  getProperties: (params: { page?: number; limit?: number; moderationStatus?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    if (params.moderationStatus) q.append('moderationStatus', params.moderationStatus);
    return request<{ properties: any[]; pagination: any }>(`/admin/properties?${q.toString()}`);
  },
  updateModeration: (id: string, moderationStatus: string, rejectionReason?: string) =>
    request(`/admin/properties/${id}/moderation`, { method: 'PATCH', body: JSON.stringify({ moderationStatus, rejectionReason }) }),
  updatePropertyStatus: (id: string, status: string) =>
    request<{ property: any }>(`/admin/properties/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getReports: () => request<{ reports: any[] }>('/admin/reports'),
  updateReport: (id: string, status: string, adminNotes?: string, takeDownProperty?: boolean) =>
    request(`/admin/reports/${id}`, { method: 'PATCH', body: JSON.stringify({ status, adminNotes, takeDownProperty }) }),
  getOwnerVerifications: () => request<{ verifications: any[] }>('/admin/owner-verifications'),
  updateOwnerVerification: (id: string, status: string, rejectionReason?: string, adminNotes?: string) =>
    request(`/admin/owner-verifications/${id}`, { method: 'PATCH', body: JSON.stringify({ status, rejectionReason, adminNotes }) }),
  getAuditLogs: (params: { page?: number; limit?: number; action?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    if (params.action) q.append('action', params.action);
    return request<{ logs: any[]; pagination: any }>(`/admin/audit-logs?${q.toString()}`);
  },
  getUnverifiedLocations: (params: { status?: string; level?: string; page?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.append('status', params.status);
    if (params.level) q.append('level', params.level);
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    return request<{ entries: any[]; pagination: any }>(`/admin/locations/unverified?${q.toString()}`);
  },
  verifyManualLocation: (
    id: string,
    data: {
      action: 'APPROVE' | 'MATCH' | 'REJECT';
      correctedName?: string;
      targetLocationId?: string;
      parentDistrictId?: string;
      parentSubdistrictId?: string;
      adminNotes?: string;
    }
  ) =>
    request<{ entry: any; affectedProperties: number }>(`/admin/locations/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  getReviews: (params: { status?: string; page?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.append('status', params.status);
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    return request<{ reviews: any[]; pagination: any }>(`/admin/reviews?${q.toString()}`);
  },
  moderateReview: (
    id: string,
    data: {
      moderationStatus: 'PUBLISHED' | 'FLAGGED' | 'HIDDEN';
      reportStatus?: 'PENDING' | 'RESOLVED' | 'DISMISSED';
      adminNotes?: string;
    }
  ) =>
    request<{ review: any }>(`/admin/reviews/${id}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  getFeedback: (
    params: {
      category?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {}
  ) => {
    const q = new URLSearchParams();
    if (params.category) q.append('category', params.category);
    if (params.status) q.append('status', params.status);
    if (params.startDate) q.append('startDate', params.startDate);
    if (params.endDate) q.append('endDate', params.endDate);
    if (params.search) q.append('search', params.search);
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    return request<{ feedbacks: any[]; pagination: any }>(`/admin/feedback?${q.toString()}`);
  },
  getFeedbackById: (id: string) => request<{ feedback: any }>(`/admin/feedback/${id}`),
  updateFeedback: (
    id: string,
    data: { status?: string; adminReply?: string | null; internalNote?: string }
  ) =>
    request<{ feedback: any }>(`/admin/feedback/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  getLocationDirectory: (params: { stateId?: string; districtId?: string; subdistrictId?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.stateId) q.append('stateId', params.stateId);
    if (params.districtId) q.append('districtId', params.districtId);
    if (params.subdistrictId) q.append('subdistrictId', params.subdistrictId);
    return request<{ states: any[]; districts: any[]; subdistricts: any[]; villages: any[] }>(
      `/admin/locations/directory?${q.toString()}`
    );
  },
  createLocation: (data: {
    level: 'STATE' | 'DISTRICT' | 'TALUKA' | 'VILLAGE' | 'LOCALITY';
    name: string;
    code?: string;
    type?: 'STATE' | 'UT';
    stateId?: string;
    districtId?: string;
    subdistrictId?: string;
    isUrban?: boolean;
    pincode?: string;
    lgdCode?: string;
  }) => {
    locationCache.clear();
    return request<{ location: any }>('/admin/locations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  toggleLocationStatus: (level: string, id: string) => {
    locationCache.clear();
    return request<{ location: any }>(`/admin/locations/${level}/${id}/toggle`, {
      method: 'PATCH',
    });
  },
  getEmailDiagnostics: () => request<{ smtp: any; storage: any; recentEmailLogs: any[] }>('/admin/email/status'),
  sendTestEmail: (to?: string) =>
    request<{ result: any }>('/admin/email/test', {
      method: 'POST',
      body: JSON.stringify(to ? { to } : {}),
    }),
};

// User & Common Service
export const commonApi = {
  getAmenities: () => request<{ amenities: Amenity[] }>('/amenities'),
  reportProperty: (propertyId: string, reason: string, details?: string) =>
    request(`/properties/${propertyId}/report`, { method: 'POST', body: JSON.stringify({ reason, details }) }),
  submitOwnerVerification: (documentType: string, documentUrl: string) =>
    request('/owner/verify', { method: 'POST', body: JSON.stringify({ documentType, documentUrl }) }),
};

// Location In-Memory Cache with 5-minute TTL and in-flight deduplication
const locationCache = new Map<string, { timestamp: number; data: any }>();
const inflightRequests = new Map<string, Promise<any>>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCached<T>(key: string): T | null {
  const item = locationCache.get(key);
  if (!item) return null;
  if (Date.now() - item.timestamp > CACHE_TTL_MS) {
    locationCache.delete(key);
    return null;
  }
  return item.data as T;
}

function setCache<T>(key: string, data: T): void {
  locationCache.set(key, { timestamp: Date.now(), data });
}

async function cachedRequest<T>(cacheKey: string, fetcher: () => Promise<T>): Promise<T> {
  const cached = getCached<T>(cacheKey);
  if (cached) return cached;

  const inflight = inflightRequests.get(cacheKey);
  if (inflight) return inflight as Promise<T>;

  const promise = fetcher()
    .then((res) => {
      setCache(cacheKey, res);
      return res;
    })
    .finally(() => {
      inflightRequests.delete(cacheKey);
    });

  inflightRequests.set(cacheKey, promise);
  return promise;
}

// India-Wide Location Service
export const locationApi = {
  getStates: () =>
    cachedRequest('states', () => request<{ states: State[] }>('/locations/states')),
  getDistricts: (stateId?: string, stateCode?: string) => {
    const cacheKey = `districts_${stateId || ''}_${stateCode || ''}`;
    const q = new URLSearchParams();
    if (stateId) q.append('stateId', stateId);
    if (stateCode) q.append('stateCode', stateCode);
    return cachedRequest(cacheKey, () =>
      request<{ districts: District[] }>(`/locations/districts?${q.toString()}`)
    );
  },
  getSubdistricts: (districtId: string) => {
    const cacheKey = `subdistricts_${districtId}`;
    return cachedRequest(cacheKey, () =>
      request<{ subdistricts: Subdistrict[] }>(`/locations/subdistricts?districtId=${encodeURIComponent(districtId)}`)
    );
  },
  getVillages: (params: { subdistrictId?: string; districtId?: string }) => {
    const cacheKey = `villages_${params.subdistrictId || ''}_${params.districtId || ''}`;
    const q = new URLSearchParams();
    if (params.subdistrictId) q.append('subdistrictId', params.subdistrictId);
    if (params.districtId) q.append('districtId', params.districtId);
    return cachedRequest(cacheKey, () =>
      request<{ villages: Village[] }>(`/locations/villages?${q.toString()}`)
    );
  },
  getLocalities: (params: { districtId?: string; subdistrictId?: string; villageId?: string }) => {
    const cacheKey = `localities_${params.districtId || ''}_${params.subdistrictId || ''}_${params.villageId || ''}`;
    const q = new URLSearchParams();
    if (params.districtId) q.append('districtId', params.districtId);
    if (params.subdistrictId) q.append('subdistrictId', params.subdistrictId);
    if (params.villageId) q.append('villageId', params.villageId);
    return cachedRequest(cacheKey, () =>
      request<{ localities: Locality[] }>(`/locations/localities?${q.toString()}`)
    );
  },
  searchLocations: (query: string) =>
    request<{ results: LocationSearchResult[] }>(`/locations/search?q=${encodeURIComponent(query)}`),
  lookupPincode: (pincode: string) =>
    request<{ pincode: string; records: any[] }>(`/locations/pincode/${pincode}`),
  geocodeAddress: (query: string) =>
    request<{ results: any[] }>(`/locations/geocode?q=${encodeURIComponent(query)}`),
  clearCache: () => locationCache.clear(),
};

// Property Reviews & Ratings Service
export const reviewApi = {
  getPropertyReviews: (
    propertyId: string,
    params: { page?: number; limit?: number; sort?: 'recent' | 'highest' | 'lowest' | 'helpful' } = {}
  ) => {
    const q = new URLSearchParams();
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    if (params.sort) q.append('sort', params.sort);
    return request<{
      reviews: any[];
      stats: any;
      viewerContext: any;
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>(`/properties/${propertyId}/reviews?${q.toString()}`);
  },
  createReview: (propertyId: string, data: any) =>
    request<{ review: any; stats: any }>(`/properties/${propertyId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateReview: (reviewId: string, data: any) =>
    request<{ review: any; stats: any }>(`/reviews/${reviewId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteReview: (reviewId: string) =>
    request<{ stats: any }>(`/reviews/${reviewId}`, { method: 'DELETE' }),
  toggleHelpful: (reviewId: string) =>
    request<{ markedHelpful: boolean; helpfulCount: number }>(`/reviews/${reviewId}/helpful`, {
      method: 'POST',
    }),
  replyToReview: (reviewId: string, replyText: string) =>
    request<{ reply: any }>(`/reviews/${reviewId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ replyText }),
    }),
  reportReview: (reviewId: string, reason: string, details?: string) =>
    request<{ report: any }>(`/reviews/${reviewId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason, details }),
    }),
  getMyReviews: (params: { page?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    return request<{ reviews: any[]; pagination: any }>(`/reviews/my?${q.toString()}`);
  },
  getOwnerReviews: (params: { propertyId?: string; sort?: string; page?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.propertyId) q.append('propertyId', params.propertyId);
    if (params.sort) q.append('sort', params.sort);
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    return request<{ reviews: any[]; propertySummaries: any[]; pagination: any }>(
      `/owner/reviews?${q.toString()}`
    );
  },
  uploadPhotos: async (files: File[]) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('photos', f));
    return request<{ photos: { url: string; publicId?: string }[] }>('/reviews/upload-photos', {
      method: 'POST',
      body: formData,
    });
  },
};

// General Application Feedback Service
export const feedbackApi = {
  createFeedback: (data: {
    category: string;
    subject: string;
    description: string;
    contactPreference?: string;
    attachments?: Array<{ url: string; publicId?: string; mimeType?: string; originalName?: string }>;
  }) =>
    request<{ feedback: any }>('/feedback', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getMyFeedback: (params: { status?: string; page?: number; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.append('status', params.status);
    if (params.page) q.append('page', String(params.page));
    if (params.limit) q.append('limit', String(params.limit));
    return request<{ feedbacks: any[]; pagination: any }>(`/feedback/me?${q.toString()}`);
  },
  uploadAttachments: async (files: File[]) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('attachments', f));
    return request<{
      attachments: Array<{ url: string; publicId?: string; mimeType: string; originalName: string }>;
    }>('/feedback/upload-attachment', {
      method: 'POST',
      body: formData,
    });
  },
  fetchAttachmentBlobUrl: async (feedbackId: string, attachmentId: string): Promise<string> => {
    const token = localStorage.getItem('hf_token');
    const response = await fetch(`${API_BASE_URL}/feedback/${feedbackId}/attachments/${attachmentId}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error('Failed to load private attachment');
    }
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  },
};

