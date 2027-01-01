import { API_BASE_URL } from "./apiBaseUrl";
import { publicMentor, publicMentorList } from "./publicMentors";
import { observeJourneyRequest } from "../components/observability/journeyTelemetry";
export const API_TRANSPORT_FAILURE_EVENT = "peersupport:api-transport-failure";

function reportTransportFailure(type, signal) {
  if (typeof window !== "undefined" && !signal?.aborted) {
    window.dispatchEvent(new CustomEvent(API_TRANSPORT_FAILURE_EVENT, { detail: type }));
  }
}

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = await response.text();
  return text ? { message: text } : {};
}

async function apiRequest(path, options = {}) {
  const { method = "GET", body, headers = {}, cache, signal, keepalive,
    timeoutMs = method === "GET" ? 12_000 : 0 } = options;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  // A JSON Content-Type on a bodyless GET forces an extra CORS round trip.
  const requestHeaders = method === "GET" || isFormData
    ? headers
    : { "Content-Type": "application/json", ...headers };

  const requestBody = body ? (isFormData ? body : JSON.stringify(body)) : undefined;
  const reportJourney = observeJourneyRequest(path, method);
  // Keep the deadline active through body consumption. Caller cancellation is
  // distinct from a timeout so unmounts don't show up as network failures.
  const controller = timeoutMs ? new AbortController() : null;
  const cancel = () => controller.abort();
  let timer;
  if (controller) {
    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel, { once: true });
    timer = setTimeout(cancel, timeoutMs);
  }

  let response, payload;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: "include",
      cache: cache ?? "no-store",
      signal: controller?.signal ?? signal,
      keepalive,
      headers: requestHeaders,
      body: requestBody,
    });
    if (response.ok && response.status !== 204 && !response.headers.get("content-type")?.includes("application/json")) {
      throw new Error("Unexpected server response. Please try again.");
    }
    payload = await parseResponse(response);
  } catch (error) {
    if (signal?.aborted) throw error;
    const timedOut = controller?.signal.aborted;
    const type = response && !timedOut ? "invalid_response" : "network_error";
    reportTransportFailure(type, signal);
    reportJourney?.(type, response);
    if (timedOut) {
      const timeout = new Error("The request took too long. Please try again.");
      timeout.name = "TimeoutError";
      throw timeout;
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (controller) signal?.removeEventListener("abort", cancel);
  }
  if (!signal?.aborted) reportJourney?.(response.ok ? "success" : "http_error", response, payload);
  if (!response.ok) {
    const errorMessage = response.headers.get("content-type")?.includes("application/json")
      ? payload?.message || payload?.errors || "Request failed"
      : "Server unavailable. Please try again.";
    const requestError = new Error(errorMessage);
    requestError.status = response.status;
    requestError.payload = payload;
    requestError.requestId = response.headers.get("X-Request-Id");
    throw requestError;
  }

  return payload;
}

export const maintenanceApi = {
  status() { return apiRequest("/maintenance", { cache: "no-store" }); },
};

export const authApi = {
  me() {
    return apiRequest("/auth/me", { timeoutMs: 6_000 });
  },
  register(data) {
    return apiRequest("/auth/register", { method: "POST", body: data });
  },
  acceptInvitation(data) {
    return apiRequest("/auth/accept-invitation", { method: "POST", body: data });
  },
  login(data) {
    return apiRequest("/auth/login", { method: "POST", body: data, timeoutMs: 15_000 });
  },
  forgotPassword(data) {
    return apiRequest("/auth/forgot-password", { method: "POST", body: data });
  },
  resetPassword(data) {
    return apiRequest("/auth/reset-password", { method: "POST", body: data });
  },
  selectRole(data) {
    return apiRequest("/auth/select-role", { method: "POST", body: data });
  },
  logout() {
    return apiRequest("/auth/logout", { method: "POST" });
  },
  changePassword(data) {
    return apiRequest("/auth/change-password", { method: "POST", body: data });
  },
  updateProfile(data) {
    return apiRequest("/auth/update-profile", { method: "PUT", body: data });
  },
  googleAuthUrl(mode = 'login', role = 'MENTEE') {
    return `${API_BASE_URL}/auth/google?mode=${mode}&role=${role}`;
  },
};

async function saveProfile(path, method, body, signal) {
  const photo = body instanceof FormData && body.get("profilePhoto");
  if (!photo) return apiRequest(path, { method, body, signal });

  // Prepare at submit time so saving immediately after selection never sends the original by mistake.
  const { prepareProfilePhoto } = await import("./profilePhoto");
  const prepared = await prepareProfilePhoto(photo);
  if (prepared !== photo) body.set("profilePhoto", prepared);

  try {
    return await apiRequest(path, { method, body, signal, timeoutMs: 90_000 });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error.status === 413 && !error.payload?.code) {
      error.message = body.has("resume") || body.has("collegeDocument")
        ? "The photo and document together exceed the server's upload limit. Save them separately or use smaller files."
        : "The server rejected the size of this photo. Choose a smaller JPG, PNG or WebP image.";
    } else if (error.name === "TimeoutError" || (error.status === 504 && !error.payload?.code)) {
      error.message = "The photo upload timed out. Check your connection and try again.";
    } else if (error instanceof TypeError && !error.status) {
      error.message = navigator.onLine === false
        ? "You're offline. Reconnect and save your profile again."
        : "The connection failed during the photo upload. Check your connection and try again.";
    }
    throw error;
  }
}

export const menteeProfileApi = {
  trackOnboarding(event, step) {
    return apiRequest("/mentee-profile/onboarding-events", { method: "POST", body: { event, step }, keepalive: true });
  },
  getMine({ signal } = {}) {
    return apiRequest('/mentee-profile', { signal, cache: "no-store" });
  },
  create(data) {
    return saveProfile('/mentee-profile', 'POST', data);
  },
  update(data, { signal } = {}) {
    return saveProfile('/mentee-profile', 'PUT', data, signal);
  },
  remove() {
    return apiRequest('/mentee-profile', { method: 'DELETE' });
  },
};

export const menteeDashboardApi = {
  getDashboardData({ signal } = {}) {
    return apiRequest('/mentee-dashboard', { signal, timeoutMs: 8_000 });
  },
};

export const menteeAnalyticsApi = {
  getAnalytics({ signal } = {}) {
    return apiRequest('/mentee-analytics', { signal });
  },
};

export const menteeBookingApi = {
  getMySessions() {
    return apiRequest('/mentee-bookings/my-sessions');
  },
};

export const publicMentorApi = {
  async listMentors(params = {}, options) {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined))
    ).toString();
    const result = await apiRequest(`/mentors${qs ? `?${qs}` : ''}`, options);
    return { ...result, data: publicMentorList(result.data) };
  },
  async getMentorProfile(mentorId) {
    const result = await apiRequest(`/mentors/${mentorId}`);
    return result.data ? { ...result, data: publicMentor(result.data) } : result;
  },
};

export const publicMenteeApi = {
  getMenteeProfile(menteeId) {
    return apiRequest(`/mentees/${menteeId}`);
  },
};


export const mentorProfileApi = {
  trackOnboarding(event, step) {
    return apiRequest("/mentor-profile/onboarding-events", { method: "POST", body: { event, step } });
  },
  getMine() {
    return apiRequest('/mentor-profile');
  },
  create(data) {
    return saveProfile('/mentor-profile', 'POST', data);
  },
  update(data, { signal } = {}) {
    return saveProfile('/mentor-profile', 'PUT', data, signal);
  },
  remove() {
    return apiRequest('/mentor-profile', { method: 'DELETE' });
  },
};

// ─── Mentor Services (dedicated endpoints) ───────────────────────────────────

export const mentorServiceApi = {
  /** Fetch available service types + labels (public) */
  getTypes() {
    return apiRequest('/mentor-services/types');
  },
  /** Fetch current mentor's services with pricing */
  getMine() {
    return apiRequest('/mentor-services');
  },
  /** Create a new custom service */
  create(data) {
    return apiRequest('/mentor-services', { method: 'POST', body: data });
  },
  /** Update a service by ID */
  update(id, data) {
    return apiRequest(`/mentor-services/${id}`, { method: 'PUT', body: data });
  },
  /** Toggle active/inactive */
  toggle(id) {
    return apiRequest(`/mentor-services/${id}/toggle`, { method: 'PATCH' });
  },
  /** Delete a service by ID */
  remove(id) {
    return apiRequest(`/mentor-services/${id}`, { method: 'DELETE' });
  },
  /** Bulk upsert services + pricing (legacy) */
  upsert(services) {
    return apiRequest('/mentor-services', { method: 'PUT', body: { services } });
  },
};

// ─── Mentor Availability (dedicated endpoints) ───────────────────────────────

// ─── Booking APIs ────────────────────────────────────────────────────────────

export const bookingApi = {
  /** Get available slots for a mentor, filtered by service type and date */
  getAvailableSlots(mentorId, { serviceType, date }) {
    return apiRequest(`/bookings/mentors/${mentorId}/available-slots?serviceType=${serviceType}&date=${date}`);
  },
  /**
   * Initiate a booking with payment (unified flow).
   * Returns { checkoutId, order }. A session exists only after payment.
   */
  initiate(data) {
    return apiRequest('/bookings', { method: 'POST', body: data });
  },
  /** Get a single booking by ID */
  getById(bookingId) {
    return apiRequest(`/bookings/${bookingId}`);
  },
  /** Cancel a booking */
  cancel(bookingId, data) {
    return apiRequest(`/bookings/${bookingId}/cancel`, { method: 'POST', body: data });
  },
};

// ─── Payment APIs (Razorpay) ─────────────────────────────────────────────────

export const paymentApi = {
  checkoutStatus(checkoutId) {
    return apiRequest(`/payments/checkout/${encodeURIComponent(checkoutId)}`, { cache: "no-store" });
  },
  resumeCheckout(checkoutId) {
    return apiRequest(`/payments/checkout/${encodeURIComponent(checkoutId)}/resume`, { method: "POST" });
  },
  /** Verify Razorpay payment after checkout */
  verify(data) {
    return apiRequest('/payments/verify', { method: 'POST', body: data });
  },
  /** Handle payment failure — immediately releases the slot */
  handleFailure(data) {
    return apiRequest('/payments/failure', { method: 'POST', body: data });
  },
};

// ─── Mentor Bookings / Mentees / Earnings ────────────────────────────────────

export const mentorBookingApi = {
  getDashboardStats({ signal } = {}) {
    return apiRequest('/mentor-bookings/dashboard', { signal, timeoutMs: 8_000 });
  },
  getUpcomingSessions({ signal } = {}) {
    return apiRequest('/mentor-bookings/sessions?view=upcoming', { signal, timeoutMs: 8_000 });
  },
  listMentees() {
    return apiRequest('/mentor-bookings/mentees');
  },
  listBookingsForMentee(menteeId) {
    return apiRequest(`/mentor-bookings/mentees/${menteeId}`);
  },
  getEarnings() {
    return apiRequest('/mentor-bookings/earnings');
  },
  getAnalytics({ signal } = {}) {
    return apiRequest('/mentor-bookings/analytics', { signal });
  },
  getSessions({ month, year, signal } = {}) {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    if (year) params.set('year', year);
    const qs = params.toString();
    return apiRequest(`/mentor-bookings/sessions${qs ? `?${qs}` : ''}`, { signal, cache: "no-store" });
  },
};

// ─── V2 API — New Booking & Availability System ─────────────────────────────

export const v2Api = {
  // ─── Service Catalogue (public) ──────────────────────────────────────
  /** List all 6 seeded services */
  getServices() {
    return apiRequest('/v2/services');
  },

  // ─── Mentor Service Config ───────────────────────────────────────────
  /** Get mentor's configured services (auth + MENTOR) */
  getMentorServices() {
    return apiRequest('/v2/mentor/services');
  },
  /** Upsert mentor service config */
  upsertMentorServices(services) {
    return apiRequest('/v2/mentor/services', { method: 'PUT', body: { services } });
  },

  // ─── Availability Windows ────────────────────────────────────────────
  /** Get mentor's availability windows (auth + MENTOR) */
  getAvailability() {
    return apiRequest('/v2/mentor/availability');
  },
  /** Replace all availability windows */
  upsertAvailability(windows) {
    return apiRequest('/v2/mentor/availability', { method: 'PUT', body: { windows } });
  },
  /** Replace the weekly recurring schedule (leaves date-specific overrides alone) */
  replaceRecurringAvailability(windows) {
    return apiRequest('/v2/mentor/availability/recurring', {
      method: 'PUT',
      body: { windows },
    });
  },
  /** Replace availability windows for a specific date */
  replaceAvailabilityForDate(date, windows) {
    return apiRequest(`/v2/mentor/availability/dates/${date}`, {
      method: 'PUT',
      body: { windows },
    });
  },
  /** Create a date-specific availability window */
  createAvailabilityWindow(data) {
    return apiRequest('/v2/mentor/availability/windows', { method: 'POST', body: data });
  },
  /** Update a date-specific availability window */
  updateAvailabilityWindow(windowId, data) {
    return apiRequest(`/v2/mentor/availability/windows/${windowId}`, { method: 'PATCH', body: data });
  },
  /** Delete a date-specific availability window */
  deleteAvailabilityWindow(windowId) {
    return apiRequest(`/v2/mentor/availability/windows/${windowId}`, { method: 'DELETE' });
  },

  // ─── Slot Generation (mentee side) ───────────────────────────────────
  /** Generate available slots for a mentor + service + date */
  getSlots(mentorProfileId, { serviceId, date, rescheduleBookingId }, { signal } = {}) {
    const query = new URLSearchParams({ serviceId, date });
    if (rescheduleBookingId) query.set('rescheduleBookingId', rescheduleBookingId);
    return apiRequest(`/v2/mentors/${mentorProfileId}/slots?${query}`, { signal });
  },

  // ─── Bookings ────────────────────────────────────────────────────────
  /** Create a booking with conflict guard */
  createBooking(data) {
    return apiRequest('/v2/bookings', { method: 'POST', body: data });
  },
  /** Get a single booking */
  getBooking(bookingId, { signal } = {}) {
    return apiRequest(`/v2/bookings/${bookingId}`, { signal });
  },
  /** Cancel a booking (mentor or mentee) */
  cancelBooking(bookingId, data = {}) {
    return apiRequest(`/v2/bookings/${bookingId}/cancel`, { method: 'PATCH', body: data });
  },
  /** Reschedule a booking */
  rescheduleBooking(bookingId, data) {
    return apiRequest(`/v2/bookings/${bookingId}/reschedule`, { method: 'PATCH', body: data });
  },
};

// ─── Cancellation APIs ────────────────────────────────────────────────────────

// ─── Meeting APIs (Agora Video) ──────────────────────────────────────────────

export const meetingApi = {
  getStatus(bookingId, { signal, summary = false } = {}) {
    const query = summary ? "?summary=1" : "";
    return apiRequest(`/meetings/${bookingId}/status${query}`, { cache: "no-store", signal });
  },
  /** Get Agora RTC token for a booking session */
  getToken(bookingId) {
    return apiRequest(`/meetings/${bookingId}/token`, { cache: "no-store" });
  },
  recordJoin(bookingId) {
    return apiRequest(`/meetings/${bookingId}/join`, { method: "PATCH" });
  },
  finish(bookingId) {
    return apiRequest(`/meetings/${bookingId}/finish`, { method: "PATCH" });
  },
  closeExpired(bookingId, { signal } = {}) {
    return apiRequest(`/meetings/${bookingId}/close`, { method: "PATCH", signal });
  },
};

// ─── Session Feedback APIs ───────────────────────────────────────────────────

export const feedbackApi = {
  /** Mentor: submit or revise feedback for a session */
  submit(bookingId, data) {
    return apiRequest(`/feedback/${bookingId}`, { method: 'POST', body: data });
  },
  /** Either participant: read a session's feedback */
  get(bookingId, { signal } = {}) {
    return apiRequest(`/feedback/${bookingId}`, { signal, cache: "no-store" });
  },
  /** Mentee: all feedback received */
  listReceived() {
    return apiRequest('/feedback/received');
  },
  /** Mentor: all feedback written */
  listGiven() {
    return apiRequest('/feedback/given');
  },
  /** Mentor: sessions still awaiting feedback */
  listPending({ signal } = {}) {
    return apiRequest('/feedback/pending', { signal, cache: "no-store" });
  },
  /** Full session + feedback history with one counterpart */
  getHistory(counterpartId) {
    return apiRequest(`/feedback/history/${counterpartId}`);
  },
  /** Direct link to the PDF download (streams as an attachment) */
  pdfUrl(bookingId) {
    return `${API_BASE_URL}/feedback/${bookingId}/pdf`;
  },
  /** Fetch the PDF with credentials and hand the browser a download */
  async downloadPdf(bookingId) {
    const response = await fetch(`${API_BASE_URL}/feedback/${bookingId}/pdf`, {
      credentials: 'include',
      cache: 'no-store',
    });

    if (!response.ok) {
      const payload = await parseResponse(response);
      throw new Error(payload?.message || 'Failed to download feedback PDF');
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `session-feedback-${bookingId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

// ─── Content: Blog, FAQ, Testimonials ────────────────────────────────────────

const qs = (params = {}) => {
  const clean = Object.entries(params).filter(
    ([, v]) => v !== "" && v !== null && v !== undefined
  );
  const s = new URLSearchParams(Object.fromEntries(clean)).toString();
  return s ? `?${s}` : "";
};

export const contentApi = {
  listPosts(params = {}, options) {
    return apiRequest(`/content/posts${qs(params)}`, options);
  },
  getPost(slug) {
    return apiRequest(`/content/posts/${slug}`);
  },
  listTags() {
    return apiRequest("/content/posts/tags");
  },
  listFaqs() {
    return apiRequest("/content/faqs");
  },
  listTestimonials() {
    return apiRequest("/content/testimonials");
  },
};

// ─── Support Tickets ─────────────────────────────────────────────────────────

export const supportApi = {
  create(data) {
    return apiRequest("/content/support/tickets", { method: "POST", body: data });
  },
  listMine() {
    return apiRequest("/content/support/tickets");
  },
  get(id) {
    return apiRequest(`/content/support/tickets/${id}`);
  },
  reply(id, body) {
    return apiRequest(`/content/support/tickets/${id}/reply`, {
      method: "POST",
      body: { body },
    });
  },
};

// ─── Mentee Documents & Profile Sharing ──────────────────────────────────────

export const menteeDocumentApi = {
  list() {
    return apiRequest("/mentee-documents");
  },
  add(data) {
    return apiRequest("/mentee-documents", { method: "POST", body: data });
  },
  remove(id) {
    return apiRequest(`/mentee-documents/${id}`, { method: "DELETE" });
  },
  getShared(bookingId) {
    return apiRequest(`/mentee-documents/bookings/${bookingId}/shared`);
  },
  setShared(bookingId, documentIds) {
    return apiRequest(`/mentee-documents/bookings/${bookingId}/shared`, {
      method: "PUT",
      body: { documentIds },
    });
  },
  getPreviousFeedback(mentorProfileId) {
    return apiRequest(`/mentee-documents/previous-feedback/${mentorProfileId}`);
  },
};

// ─── Wallet APIs (Mentor) ────────────────────────────────────────────────────

export const walletApi = {
  /** Get wallet summary (pending, available, withdrawn balances) */
  getWallet() {
    return apiRequest('/wallet');
  },
  /** Get transaction history (paginated, filterable by type) */
  getTransactions({ page = 1, limit = 20, type } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (type) params.set('type', type);
    return apiRequest(`/wallet/transactions?${params.toString()}`);
  },
};

// ─── Payout APIs ─────────────────────────────────────────────────────────────

export const payoutApi = {
  linkBeneficiary(mentorProfileId, beneficiaryId) {
    return apiRequest(`/payouts/admin/beneficiaries/${encodeURIComponent(mentorProfileId)}`, {
      method: "PUT", body: { beneficiaryId },
    });
  },
  /** Mentor: request a payout from available balance */
  request(data) {
    return apiRequest('/payouts', { method: 'POST', body: data });
  },
  /** Mentor: get my payout history */
  getMyPayouts({ page = 1, limit = 20 } = {}) {
    return apiRequest(`/payouts/my?page=${page}&limit=${limit}`);
  },
  /** Admin: list all payouts (filterable by status) */
  getAll({ status, page = 1, limit = 20 } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (status) params.set('status', status);
    return apiRequest(`/payouts/admin?${params.toString()}`);
  },
  /** Admin: approve a payout */
  approve(payoutId) {
    return apiRequest(`/payouts/${payoutId}/approve`, { method: 'PATCH' });
  },
  /** Admin: complete a payout */
  complete(payoutId, data = {}) {
    return apiRequest(`/payouts/${payoutId}/complete`, { method: 'PATCH', body: data });
  },
  /** Admin: fail/reject a payout */
  fail(payoutId, data = {}) {
    return apiRequest(`/payouts/${payoutId}/fail`, { method: 'PATCH', body: data });
  },
};

// ─── Admin APIs (unified) ────────────────────────────────────────────────────

export const adminApi = {
  // Dashboard
  getDashboardStats({ from, to, period, signal }) {
    const params = period === 'lifetime' ? new URLSearchParams({ period }) : new URLSearchParams({ from, to });
    return apiRequest(`/admin/dashboard/stats?${params}`, { signal, cache: 'no-store' });
  },

  // Users
  listUsers({ page = 1, limit = 20, search, role, isActive, provider, pendingDeletion, signal } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (search) params.set('search', search);
    if (role) params.set('role', role);
    if (isActive !== undefined) params.set('isActive', isActive);
    if (provider) params.set('provider', provider);
    if (pendingDeletion) params.set('pendingDeletion', 'true');
    return apiRequest(`/admin/users?${params.toString()}`, { signal, cache: 'no-store' });
  },
  getUserDetail(userId, { signal } = {}) {
    return apiRequest(`/admin/users/${userId}`, { signal, cache: 'no-store' });
  },
  inviteUser(data) {
    return apiRequest('/admin/users', { method: 'POST', body: data });
  },
  resendInvitation(userId) {
    return apiRequest(`/admin/users/${userId}/invitation`, { method: 'POST' });
  },
  deleteUser(userId) {
    return apiRequest(`/admin/users/${userId}`, { method: 'DELETE' });
  },
  updateUser(userId, data) {
    return apiRequest(`/admin/users/${userId}`, { method: 'PATCH', body: data });
  },

  // Mentors
  getWaitlist() {
    return apiRequest('/admin/mentor-waitlist');
  },
  updateApproval(profileId, data, { signal } = {}) {
    return apiRequest(`/admin/mentor-waitlist/${profileId}`, { method: 'PATCH', body: data, signal });
  },
  listMentors({ page = 1, limit = 20, search, approvalStatus, signal } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (search) params.set('search', search);
    if (approvalStatus) params.set('approvalStatus', approvalStatus);
    return apiRequest(`/admin/mentors?${params.toString()}`, { signal, cache: 'no-store' });
  },
  getMentorDetail(profileId, { signal } = {}) {
    return apiRequest(`/admin/mentors/${profileId}`, { signal, cache: 'no-store' });
  },
  suspendMentor(profileId, data = {}) {
    return apiRequest(`/admin/mentors/${profileId}/suspend`, { method: 'PATCH', body: data });
  },
  unsuspendMentor(profileId) {
    return apiRequest(`/admin/mentors/${profileId}/unsuspend`, { method: 'PATCH' });
  },

  // Bookings
  listBookings({ page = 1, limit = 20, status, mentorProfileId, menteeId, from, to, search, sort, signal } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (status) params.set('status', status);
    if (mentorProfileId) params.set('mentorProfileId', mentorProfileId);
    if (menteeId) params.set('menteeId', menteeId);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (search) params.set('search', search);
    if (sort) params.set('sort', sort);
    return apiRequest(`/admin/bookings?${params.toString()}`, { signal, cache: 'no-store' });
  },
  getBookingDetail(bookingId, { signal } = {}) {
    return apiRequest(`/admin/bookings/${bookingId}`, { signal, cache: 'no-store' });
  },
  overrideBookingStatus(bookingId, data) {
    return apiRequest(`/admin/bookings/${bookingId}/status`, { method: 'PATCH', body: data });
  },
  adminCancelBooking(bookingId, data = {}) {
    return apiRequest(`/admin/bookings/${bookingId}/cancel`, { method: 'PATCH', body: data });
  },

  // Payments
  listPayments({ page = 1, limit = 20, status, from, to, refundReview, search, signal } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (status) params.set('status', status);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (refundReview) params.set("refundReview", "true");
    if (search) params.set('search', search);
    return apiRequest(`/admin/payments?${params.toString()}`, { signal, cache: 'no-store' });
  },
  getRevenueSummary({ signal } = {}) {
    return apiRequest('/admin/payments/summary', { signal, cache: 'no-store' });
  },
  getFinanceCandles({ kind, from, to, period, signal }) {
    const params = new URLSearchParams({ kind });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (period) params.set('period', period);
    return apiRequest(`/admin/payments/candles?${params}`, { signal, cache: 'no-store' });
  },
  adminRefund(paymentId, data = {}) {
    return apiRequest(`/admin/payments/${paymentId}/refund`, { method: 'POST', body: data });
  },

  // Payouts
  listPayouts({ status, page = 1, limit = 20, search, signal } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (status) params.set('status', status);
    if (search) params.set('search', search);
    return apiRequest(`/admin/payouts?${params.toString()}`, { signal, cache: 'no-store' });
  },
  approvePayout(payoutId) {
    return apiRequest(`/admin/payouts/${payoutId}/approve`, { method: 'PATCH' });
  },
  completePayout(payoutId, data = {}) {
    return apiRequest(`/admin/payouts/${payoutId}/complete`, { method: 'PATCH', body: data });
  },
  failPayout(payoutId, data = {}) {
    return apiRequest(`/admin/payouts/${payoutId}/fail`, { method: 'PATCH', body: data });
  },

  // Reviews & Feedback
  listReviews({ page = 1, limit = 20, mentorProfileId, minRating, maxRating } = {}) {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('limit', limit);
    if (mentorProfileId) params.set('mentorProfileId', mentorProfileId);
    if (minRating) params.set('minRating', minRating);
    if (maxRating) params.set('maxRating', maxRating);
    return apiRequest(`/admin/reviews?${params.toString()}`);
  },
  deleteReview(reviewId) {
    return apiRequest(`/admin/reviews/${reviewId}`, { method: 'DELETE' });
  },
  listFeedback({ page = 1, limit = 20 } = {}) {
    return apiRequest(`/admin/feedback?page=${page}&limit=${limit}`);
  },

  // Wallet Adjustments
  adjustWallet(mentorProfileId, data) {
    return apiRequest(`/admin/wallet/${mentorProfileId}/adjust`, { method: 'POST', body: data });
  },

  // Content — Blog
  listPosts(params = {}) {
    return apiRequest(`/admin/content/posts${qs(params)}`);
  },
  createPost(data) {
    return apiRequest('/admin/content/posts', { method: 'POST', body: data });
  },
  updatePost(id, data) {
    return apiRequest(`/admin/content/posts/${id}`, { method: 'PATCH', body: data });
  },
  deletePost(id) {
    return apiRequest(`/admin/content/posts/${id}`, { method: 'DELETE' });
  },

  // Content — FAQ
  listFaqs() {
    return apiRequest('/admin/content/faqs');
  },
  createFaq(data) {
    return apiRequest('/admin/content/faqs', { method: 'POST', body: data });
  },
  updateFaq(id, data) {
    return apiRequest(`/admin/content/faqs/${id}`, { method: 'PATCH', body: data });
  },
  deleteFaq(id) {
    return apiRequest(`/admin/content/faqs/${id}`, { method: 'DELETE' });
  },

  // Content — Testimonials
  listTestimonials() {
    return apiRequest('/admin/content/testimonials');
  },
  createTestimonial(data) {
    return apiRequest('/admin/content/testimonials', { method: 'POST', body: data });
  },
  updateTestimonial(id, data) {
    return apiRequest(`/admin/content/testimonials/${id}`, { method: 'PATCH', body: data });
  },
  deleteTestimonial(id) {
    return apiRequest(`/admin/content/testimonials/${id}`, { method: 'DELETE' });
  },

  // Support
  listTickets(params = {}) {
    return apiRequest(`/admin/support/tickets${qs(params)}`);
  },
  getTicket(id) {
    return apiRequest(`/admin/support/tickets/${id}`);
  },
  replyToTicket(id, body) {
    return apiRequest(`/admin/support/tickets/${id}/reply`, { method: 'POST', body: { body } });
  },
  updateTicketStatus(id, status) {
    return apiRequest(`/admin/support/tickets/${id}/status`, { method: 'PATCH', body: { status } });
  },

  listSupportAgents() {
    return apiRequest('/admin/support/agents');
  },
  assignTicket(id, assigneeId) {
    return apiRequest(`/admin/support/tickets/${id}/assignee`, { method: 'PATCH', body: { assigneeId } });
  },

  listStaffAudit(filters = {}) {
    return apiRequest(`/admin/audit-log${qs(filters)}`, { cache: 'no-store' });
  },

  getMentorVerificationSettings() {
    return apiRequest('/admin/settings/mentor-verification', { cache: 'no-store' });
  },
  getPayoutSettings() {
    return apiRequest('/admin/settings/payout-approval', { cache: 'no-store' });
  },
  setPayoutAutoApproval(autoApprovePayouts) {
    return apiRequest('/admin/settings/payout-approval', { method: 'PUT', body: { autoApprovePayouts } });
  },
  setMentorAutoApproval(autoApproveNewMentors) {
    return apiRequest('/admin/settings/mentor-verification', { method: 'PUT', body: { autoApproveNewMentors } });
  },

  listEmailRules() {
    return apiRequest('/admin/notifications/rules');
  },
  updateEmailRule(event, rule) {
    return apiRequest(`/admin/notifications/rules/${event}`, { method: 'PUT', body: rule });
  },
  searchEmailRecipients(params) {
    return apiRequest(`/admin/notifications/recipients${qs(params)}`);
  },
  listEmailDeliveries(params = {}) {
    return apiRequest(`/admin/notifications/deliveries${qs(params)}`);
  },

  getMaintenance() {
    return apiRequest('/admin/maintenance', { cache: 'no-store' });
  },
  startMaintenance(data) {
    return apiRequest('/admin/maintenance', { method: 'POST', body: data });
  },
  stopMaintenance(id) {
    return apiRequest(`/admin/maintenance/${id}`, { method: 'DELETE' });
  },

  // Verification Calls
  scheduleVerificationCall(data) {
    return apiRequest('/admin/mentor-verification/schedule', { method: 'POST', body: data });
  },
  rescheduleVerificationCall(callId, data) {
    return apiRequest(`/admin/mentor-verification/${callId}/reschedule`, { method: 'PATCH', body: data });
  },
  cancelVerificationCall(callId) {
    return apiRequest(`/admin/mentor-verification/${callId}/cancel`, { method: 'PATCH' });
  },
  completeVerificationCall(callId) {
    return apiRequest(`/admin/mentor-verification/${callId}/complete`, { method: 'PATCH' });
  },
  markVerificationNoShow(callId) {
    return apiRequest(`/admin/mentor-verification/${callId}/no-show`, { method: 'PATCH' });
  },
  getVerificationCall(callId) {
    return apiRequest(`/admin/mentor-verification/${callId}`);
  },
  getVerificationCallsForMentor(mentorProfileId) {
    return apiRequest(`/admin/mentor-verification/mentor/${mentorProfileId}`);
  },
};

// Google avatars are stored as ~96px thumbnails (`...=s96-c`). `=s0` asks
// Google for the original-resolution photo instead.
function toFullSizeGooglePhoto(url) {
  if (!/^https:\/\/[^/]*googleusercontent\.com\//.test(url)) return url;
  return url.replace(/=s\d+(-c)?$/, "=s0").replace(/([?&])sz=\d+/, "$1sz=1024");
}

export function resolveUploadUrl(filePath) {
  if (!filePath) {
    return "";
  }

  if (filePath.startsWith("http://") || filePath.startsWith("https://")) {
    return toFullSizeGooglePhoto(filePath);
  }

  const apiOrigin = API_BASE_URL.replace(/\/api\/?$/, "");
  return `${apiOrigin}${filePath}`;
}

export { API_BASE_URL };

// Alias for components that import v2BookingApi
export { v2Api as v2BookingApi };
