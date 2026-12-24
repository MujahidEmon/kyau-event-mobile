import { api, unwrap, unwrapList } from './client';
import type {
  AttendanceRecordSummary,
  CertificateInfo,
  DashboardData,
  EventSummary,
  FeedbackForm,
  LoginResult,
  Me,
  NotificationItem,
  PaymentConfigSummary,
  PaymentSubmission,
  RegistrationSummary,
  TicketInfo,
  UserProfile,
} from '@/types/api';

type Query = Record<string, string | number | boolean | undefined | null>;

function cleanParams(params?: Query): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!params) return out;
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') out[key] = value;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Auth + profile
// ---------------------------------------------------------------------------

export const authApi = {
  async login(identifier: string, password: string): Promise<LoginResult> {
    const trimmed = identifier.trim();
    const body = trimmed.includes('@')
      ? { email: trimmed, password }
      : { studentId: trimmed, password };
    const response = await api.post('/auth/login', body, { skipAuthRefresh: true });
    return unwrap(response);
  },
  async logout(refreshToken?: string): Promise<void> {
    // The route needs a valid access token, so an expired one must be refreshed.
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {}, { timeout: 6000 });
  },
  async me(): Promise<Me> {
    const response = await api.get('/auth/me');
    return unwrap(response);
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await api.post('/auth/password/change', { currentPassword, newPassword });
  },
  async updateProfile(input: {
    fullName?: string;
    phone?: string | null;
    email?: string;
    /** Required by the server when the email changes. */
    currentPassword?: string;
    avatarMediaId?: string | null;
  }): Promise<UserProfile> {
    const response = await api.patch('/users/me', input);
    return unwrap(response);
  },
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await api.post('/auth/password/reset', { token, newPassword }, { skipAuthRefresh: true });
  },
};

// ---------------------------------------------------------------------------
// Dashboard + events
// ---------------------------------------------------------------------------

export const eventsApi = {
  async publicEvents(params?: Query): Promise<{ data: EventSummary[]; meta: any }> {
    const response = await api.get('/events', { params: cleanParams(params) });
    return unwrapList<EventSummary>(response);
  },
  async managedEvents(params?: Query): Promise<{ data: EventSummary[]; meta: any }> {
    const response = await api.get('/events/manage/list', { params: cleanParams(params) });
    return unwrapList<EventSummary>(response);
  },
  async detail(eventId: string): Promise<EventSummary> {
    const response = await api.get(`/events/${eventId}`);
    return unwrap(response);
  },
  async dashboard(): Promise<DashboardData> {
    const response = await api.get('/dashboard');
    return unwrap(response);
  },
  async myAssignments(): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/users/me/assignments');
    return unwrapList(response);
  },
  async myCommittees(): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/committees/me');
    return unwrapList(response);
  },
  async announcements(eventId: string): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/announcements`);
    return unwrapList(response);
  },
  async postAnnouncement(eventId: string, input: { title: string; body: string }): Promise<any> {
    const response = await api.post(`/events/${eventId}/announcements`, input);
    return unwrap(response);
  },
  async updateRegistrationWindow(
    eventId: string,
    input: { registrationOpenAt?: string; registrationCloseAt: string },
  ): Promise<EventSummary> {
    const response = await api.patch(`/events/${eventId}/registration-window`, input);
    return unwrap(response);
  },
  async submitEvent(eventId: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/submit`, {});
    return unwrap(response);
  },
  async hodApprove(eventId: string, note?: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/hod-approve`, note ? { note } : {});
    return unwrap(response);
  },
  async hodReject(eventId: string, reason: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/hod-reject`, { reason });
    return unwrap(response);
  },
  async approve(eventId: string, note?: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/approve`, note ? { note } : {});
    return unwrap(response);
  },
  async reject(eventId: string, reason: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/reject`, { reason });
    return unwrap(response);
  },
  async publish(eventId: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/publish`, {});
    return unwrap(response);
  },
  async cancel(eventId: string, reason: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/cancel`, { reason });
    return unwrap(response);
  },
  async complete(eventId: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/complete`, {});
    return unwrap(response);
  },
  async archive(eventId: string): Promise<EventSummary> {
    const response = await api.post(`/events/${eventId}/archive`, {});
    return unwrap(response);
  },
  async statusHistory(eventId: string, params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/status-history`, {
      params: cleanParams(params),
    });
    return unwrapList(response);
  },
  async create(input: Record<string, unknown>): Promise<EventSummary> {
    const response = await api.post('/events', input);
    return unwrap(response);
  },
  async update(eventId: string, input: Record<string, unknown>): Promise<EventSummary> {
    const response = await api.patch(`/events/${eventId}`, input);
    return unwrap(response);
  },
  async sessions(eventId: string): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/sessions`);
    return unwrapList(response);
  },
  async createSession(eventId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.post(`/events/${eventId}/sessions`, input);
    return unwrap(response);
  },
  async updateSession(
    eventId: string,
    sessionId: string,
    input: Record<string, unknown>,
  ): Promise<any> {
    const response = await api.patch(`/events/${eventId}/sessions/${sessionId}`, input);
    return unwrap(response);
  },
  async deleteSession(eventId: string, sessionId: string): Promise<void> {
    await api.delete(`/events/${eventId}/sessions/${sessionId}`);
  },
  async speakers(eventId: string): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/speakers`);
    return unwrapList(response);
  },
  async createSpeaker(eventId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.post(`/events/${eventId}/speakers`, input);
    return unwrap(response);
  },
  async updateSpeaker(
    eventId: string,
    speakerId: string,
    input: Record<string, unknown>,
  ): Promise<any> {
    const response = await api.patch(`/events/${eventId}/speakers/${speakerId}`, input);
    return unwrap(response);
  },
  async deleteSpeaker(eventId: string, speakerId: string): Promise<void> {
    await api.delete(`/events/${eventId}/speakers/${speakerId}`);
  },
};

export const toursApi = {
  async get(eventId: string): Promise<any> {
    const response = await api.get(`/events/${eventId}/tour`);
    return unwrap(response);
  },
  async save(eventId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.put(`/events/${eventId}/tour`, input);
    return unwrap(response);
  },
  async addItineraryItem(eventId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.post(`/events/${eventId}/tour/itinerary`, input);
    return unwrap(response);
  },
  async deleteItineraryItem(eventId: string, itemId: string): Promise<void> {
    await api.delete(`/events/${eventId}/tour/itinerary/${itemId}`);
  },
  async addGroup(eventId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.post(`/events/${eventId}/tour/groups`, input);
    return unwrap(response);
  },
  async deleteGroup(eventId: string, groupId: string): Promise<void> {
    await api.delete(`/events/${eventId}/tour/groups/${groupId}`);
  },
};

export const assignmentsApi = {
  async list(eventId: string): Promise<any[]> {
    const response = await api.get(`/events/${eventId}/assignments`);
    return (unwrap<any[]>(response) ?? []) as any[];
  },
  async assignableUsers(
    eventId: string,
    params?: Query,
  ): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/assignable-users`, {
      params: cleanParams(params),
    });
    return unwrapList(response);
  },
  async create(
    eventId: string,
    input: { userId: string; assignmentType?: string; customRoleId?: string },
  ): Promise<any> {
    const response = await api.post(`/events/${eventId}/assignments`, input);
    return unwrap(response);
  },
  async remove(eventId: string, assignmentId: string): Promise<void> {
    await api.delete(`/events/${eventId}/assignments/${assignmentId}`);
  },
};

export const departmentsApi = {
  async list(params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/departments', { params: cleanParams(params) });
    return unwrapList(response);
  },
  async create(input: { name: string; code: string }): Promise<any> {
    const response = await api.post('/departments', input);
    return unwrap(response);
  },
  async update(id: string, input: { name?: string; code?: string }): Promise<any> {
    const response = await api.patch(`/departments/${id}`, input);
    return unwrap(response);
  },
  async updateStatus(id: string, status: 'ACTIVE' | 'INACTIVE'): Promise<any> {
    const response = await api.patch(`/departments/${id}/status`, { status });
    return unwrap(response);
  },
};

export const categoriesApi = {
  async list(params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/event-categories', { params: cleanParams(params) });
    return unwrapList(response);
  },
  async create(input: { name: string }): Promise<any> {
    const response = await api.post('/event-categories', input);
    return unwrap(response);
  },
  async update(id: string, input: { isActive?: boolean; displayOrder?: number }): Promise<any> {
    const response = await api.patch(`/event-categories/${id}`, input);
    return unwrap(response);
  },
};

export const usersApi = {
  async list(params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/users', { params: cleanParams(params) });
    return unwrapList(response);
  },
  async detail(id: string): Promise<any> {
    const response = await api.get(`/users/${id}`);
    return unwrap(response);
  },
  async create(input: Record<string, unknown>): Promise<{ user: any; initialPassword: string }> {
    const response = await api.post('/users', input);
    return unwrap(response);
  },
  async update(id: string, input: { fullName?: string; phone?: string }): Promise<any> {
    const response = await api.patch(`/users/${id}`, input);
    return unwrap(response);
  },
  async updateStatus(id: string, status: 'ACTIVE' | 'INACTIVE'): Promise<any> {
    const response = await api.patch(`/users/${id}/status`, { status });
    return unwrap(response);
  },
  async rolesCatalog(): Promise<any[]> {
    const response = await api.get('/roles');
    return (unwrap<any[]>(response) ?? []) as any[];
  },
  async listUserRoles(id: string): Promise<any[]> {
    const response = await api.get(`/users/${id}/roles`);
    return (unwrap<any[]>(response) ?? []) as any[];
  },
  async assignRole(id: string, input: { roleId: string; departmentId?: string }): Promise<any> {
    const response = await api.post(`/users/${id}/roles`, input);
    return unwrap(response);
  },
  async revokeRole(id: string, roleId: string): Promise<void> {
    await api.delete(`/users/${id}/roles/${roleId}`);
  },
  async requestPasswordReset(id: string): Promise<{ userId: string; token: string; expiresAt: string }> {
    const response = await api.post(`/users/${id}/password-reset`);
    return unwrap(response);
  },
};

// ---------------------------------------------------------------------------
// Registrations + payments + tickets
// ---------------------------------------------------------------------------

export const registrationsApi = {
  async mine(params?: Query): Promise<{ data: RegistrationSummary[]; meta: any }> {
    const response = await api.get('/registrations/me', { params: cleanParams(params) });
    return unwrapList<RegistrationSummary>(response);
  },
  async detail(registrationId: string): Promise<RegistrationSummary> {
    const response = await api.get(`/registrations/${registrationId}`);
    return unwrap(response);
  },
  async forEvent(eventId: string, params?: Query): Promise<{ data: RegistrationSummary[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/registrations`, {
      params: cleanParams(params),
    });
    return unwrapList<RegistrationSummary>(response);
  },
  async statusHistory(
    registrationId: string,
    params?: Query,
  ): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/registrations/${registrationId}/status-history`, {
      params: cleanParams(params),
    });
    return unwrapList(response);
  },
  async formFields(eventId: string): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/registration-form-fields`);
    return unwrapList(response);
  },
  async createFormField(eventId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.post(`/events/${eventId}/registration-form-fields`, input);
    return unwrap(response);
  },
  async updateFormField(
    eventId: string,
    fieldId: string,
    input: Record<string, unknown>,
  ): Promise<any> {
    const response = await api.patch(
      `/events/${eventId}/registration-form-fields/${fieldId}`,
      input,
    );
    return unwrap(response);
  },
  async deleteFormField(eventId: string, fieldId: string): Promise<void> {
    await api.delete(`/events/${eventId}/registration-form-fields/${fieldId}`);
  },
  async create(eventId: string, body: unknown, idempotencyKey?: string): Promise<RegistrationSummary> {
    const response = await api.post(`/events/${eventId}/registrations`, body, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    });
    return unwrap(response);
  },
  async approve(registrationId: string): Promise<RegistrationSummary> {
    const response = await api.post(`/registrations/${registrationId}/approve`);
    return unwrap(response);
  },
  async reject(registrationId: string, reason: string): Promise<RegistrationSummary> {
    const response = await api.post(`/registrations/${registrationId}/reject`, { reason });
    return unwrap(response);
  },
};

export const paymentsApi = {
  async config(eventId: string): Promise<PaymentConfigSummary> {
    const response = await api.get(`/events/${eventId}/payment-config`);
    return unwrap(response);
  },
  async saveConfig(
    eventId: string,
    input: {
      isPaid: boolean;
      feeAmount: number;
      currency?: 'BDT';
      paymentDeadline?: string;
      proofRequired?: boolean;
      instructions?: string;
    },
  ): Promise<PaymentConfigSummary> {
    const response = await api.put(`/events/${eventId}/payment-config`, {
      currency: 'BDT',
      proofRequired: true,
      ...input,
    });
    return unwrap(response);
  },
  async upsertMethodAccount(
    eventId: string,
    input: {
      method: string;
      receiverAccount: string;
      accountType?: string;
      isEnabled?: boolean;
      instructions?: string;
    },
  ): Promise<any> {
    const response = await api.post(`/events/${eventId}/payment-config/method-accounts`, {
      isEnabled: true,
      ...input,
    });
    return unwrap(response);
  },
  async deleteMethodAccount(configId: string, accountId: string): Promise<void> {
    await api.delete(`/payment-configs/${configId}/method-accounts/${accountId}`);
  },
  async submissionsForEvent(eventId: string, params?: Query): Promise<{ data: PaymentSubmission[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/payment-submissions`, {
      params: cleanParams(params),
    });
    return unwrapList<PaymentSubmission>(response);
  },
  async submit(registrationId: string, body: unknown, idempotencyKey?: string): Promise<PaymentSubmission> {
    const response = await api.post(`/registrations/${registrationId}/payments`, body, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    });
    return unwrap(response);
  },
  async listForRegistration(registrationId: string): Promise<{ data: PaymentSubmission[]; meta: any }> {
    const response = await api.get(`/registrations/${registrationId}/payments`);
    return unwrapList<PaymentSubmission>(response);
  },
  async submission(submissionId: string): Promise<PaymentSubmission> {
    const response = await api.get(`/payment-submissions/${submissionId}`);
    return unwrap(response);
  },
  async proof(submissionId: string): Promise<{ mediaId?: string; url?: string | null; format?: string; resourceType?: string }> {
    const response = await api.get(`/payment-submissions/${submissionId}/proof`);
    return unwrap(response);
  },
  async verify(
    submissionId: string,
    note?: string,
    options?: { approvePending?: boolean },
  ): Promise<any> {
    const body: Record<string, unknown> = {};
    if (note?.trim()) body.note = note.trim();
    if (options?.approvePending) body.approvePending = true;
    const response = await api.post(`/payment-submissions/${submissionId}/verify`, body);
    return unwrap(response);
  },
  async bulkVerify(
    eventId: string,
    body: {
      allPending?: boolean;
      submissionIds?: string[];
      note?: string;
      approvePending?: boolean;
    },
  ): Promise<{
    total: number;
    verified: number;
    failed: number;
    confirmed: number;
    results: { id: string; ok: boolean; code?: string; message?: string }[];
  }> {
    const response = await api.post(
      `/events/${eventId}/payment-submissions/bulk-verify`,
      body,
    );
    return unwrap(response);
  },
  async addNote(submissionId: string, note: string): Promise<any> {
    const response = await api.post(`/payment-submissions/${submissionId}/notes`, { note });
    return unwrap(response);
  },
  async reject(submissionId: string, reason: string): Promise<any> {
    const response = await api.post(`/payment-submissions/${submissionId}/reject`, { reason });
    return unwrap(response);
  },
  async requestResubmission(submissionId: string, reason: string): Promise<any> {
    const response = await api.post(`/payment-submissions/${submissionId}/request-resubmission`, { reason });
    return unwrap(response);
  },
  async markUnderReview(submissionId: string): Promise<any> {
    const response = await api.post(`/payment-submissions/${submissionId}/under-review`, {});
    return unwrap(response);
  },
  async listReviews(submissionId: string): Promise<{ data: import('@/types/api').PaymentReviewItem[]; meta: any }> {
    const response = await api.get(`/payment-submissions/${submissionId}/reviews`);
    return unwrapList(response);
  },
};

export const ticketsApi = {
  /** Returns the ticket's fixed signed QR token (identical to the ticket email). */
  async get(registrationId: string): Promise<TicketInfo> {
    const response = await api.get(`/registrations/${registrationId}/ticket`);
    return unwrap(response);
  },
  async sendEmail(registrationId: string): Promise<{
    queued?: boolean;
    status?: string | null;
    lastError?: string | null;
    providerConfigured?: boolean;
  }> {
    const response = await api.post(`/registrations/${registrationId}/ticket/email`, {});
    return unwrap(response);
  },
  async previewEmail(registrationId: string): Promise<{
    toEmail?: string;
    subject?: string;
    html?: string;
  }> {
    const response = await api.get(`/registrations/${registrationId}/ticket/email/preview`);
    return unwrap(response);
  },
  async reissue(ticketId: string): Promise<any> {
    const response = await api.post(`/tickets/${ticketId}/reissue`, {});
    return unwrap(response);
  },
  async checkIn(eventId: string, token: string): Promise<any> {
    const response = await api.post(`/events/${eventId}/attendance/check-in`, { token });
    return unwrap(response);
  },
  async manualCheckIn(eventId: string, registrationId: string, reason: string): Promise<any> {
    const response = await api.post(`/events/${eventId}/attendance/manual`, { registrationId, reason });
    return unwrap(response);
  },
  async attendance(eventId: string, params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/attendance`, { params: cleanParams(params) });
    return unwrapList(response);
  },
};

// ---------------------------------------------------------------------------
// Notifications + push tokens
// ---------------------------------------------------------------------------

export const notificationsApi = {
  async list(params?: Query): Promise<{ data: NotificationItem[]; meta: any }> {
    const response = await api.get('/notifications', { params: cleanParams(params) });
    return unwrapList<NotificationItem>(response);
  },
  async markRead(id: string): Promise<void> {
    await api.patch(`/notifications/${id}/read`);
  },
  async markAllRead(): Promise<void> {
    await api.post('/notifications/read-all');
  },
  async registerPushToken(input: {
    token: string;
    platform: 'ANDROID' | 'IOS';
    deviceId?: string;
    appVersion?: string;
  }): Promise<void> {
    await api.post('/notifications/push-tokens', input);
  },
  async unregisterPushToken(token: string): Promise<void> {
    await api.delete('/notifications/push-tokens', { data: { token }, timeout: 6000 });
  },
};

// ---------------------------------------------------------------------------
// Certificates + feedback + attendance
// ---------------------------------------------------------------------------

export const certificatesApi = {
  async getForRegistration(registrationId: string): Promise<CertificateInfo> {
    const response = await api.get(`/registrations/${registrationId}/certificate`);
    return unwrap(response);
  },
  async getConfig(eventId: string): Promise<any> {
    const response = await api.get(`/events/${eventId}/certificate-config`);
    return unwrap(response);
  },
  async saveConfig(
    eventId: string,
    input: {
      enabled: boolean;
      title: string;
      bodyTemplate?: string;
      minAttendancePercentage?: number;
    },
  ): Promise<any> {
    const response = await api.put(`/events/${eventId}/certificate-config`, {
      minAttendancePercentage: 100,
      ...input,
    });
    return unwrap(response);
  },
  async listForEvent(eventId: string, params?: Query): Promise<{ data: CertificateInfo[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/certificates`, {
      params: cleanParams(params),
    });
    return unwrapList<CertificateInfo>(response);
  },
  async listEligible(eventId: string, params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/certificates/eligible`, {
      params: cleanParams(params),
    });
    return unwrapList(response);
  },
  async bulkIssue(eventId: string): Promise<any> {
    const response = await api.post(`/events/${eventId}/certificates/bulk`, {});
    return unwrap(response);
  },
  async issueForRegistration(registrationId: string): Promise<CertificateInfo> {
    const response = await api.post(`/registrations/${registrationId}/certificate`, {});
    return unwrap(response);
  },
  async revoke(certificateId: string, reason: string): Promise<CertificateInfo> {
    const response = await api.post(`/certificates/${certificateId}/revoke`, { reason });
    return unwrap(response);
  },
  async reissue(certificateId: string): Promise<CertificateInfo> {
    const response = await api.post(`/certificates/${certificateId}/reissue`, {});
    return unwrap(response);
  },
  async downloadPdf(certificateId: string): Promise<ArrayBuffer> {
    const response = await api.get(`/certificates/${certificateId}/download`, {
      responseType: 'arraybuffer',
      timeout: 60000,
    });
    return response.data as ArrayBuffer;
  },
  async verify(code: string): Promise<any> {
    const response = await api.get(`/certificates/verify/${encodeURIComponent(certificateCode(code))}`, {
      skipAuthRefresh: true,
    });
    return unwrap(response);
  },
};

/** Accepts a bare code or the whole link from a certificate's QR code. */
function certificateCode(input: string): string {
  const text = input.trim();
  return /\/verify\/([^/?#\s]+)/.exec(text)?.[1] ?? text;
}

export const venuesApi = {
  async list(params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/venues', { params: cleanParams(params) });
    return unwrapList(response);
  },
  async detail(id: string): Promise<any> {
    const response = await api.get(`/venues/${id}`);
    return unwrap(response);
  },
  async schedule(id: string, params?: Query): Promise<{ venue: any; bookings: any[] }> {
    const response = await api.get(`/venues/${id}/schedule`, { params: cleanParams(params) });
    return unwrap(response);
  },
  async create(input: Record<string, unknown>): Promise<any> {
    const response = await api.post('/venues', input);
    return unwrap(response);
  },
  async update(id: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.patch(`/venues/${id}`, input);
    return unwrap(response);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/venues/${id}`);
  },
  async allocations(params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/venue-allocations', { params: cleanParams(params) });
    return unwrapList(response);
  },
  async eventAllocations(eventId: string): Promise<any[]> {
    const response = await api.get(`/events/${eventId}/allocations`);
    return unwrap(response);
  },
  async requestAllocation(
    eventId: string,
    input: { venueId: string; purpose?: string },
  ): Promise<any> {
    const response = await api.post(`/events/${eventId}/allocations`, input);
    return unwrap(response);
  },
  async approveAllocation(allocationId: string, note?: string): Promise<any> {
    const response = await api.post(
      `/venue-allocations/${allocationId}/approve`,
      note ? { note } : {},
    );
    return unwrap(response);
  },
  async rejectAllocation(allocationId: string, note: string): Promise<any> {
    const response = await api.post(`/venue-allocations/${allocationId}/reject`, { note });
    return unwrap(response);
  },
  async cancelAllocation(allocationId: string, reason?: string): Promise<any> {
    const response = await api.post(
      `/venue-allocations/${allocationId}/cancel`,
      reason ? { reason } : {},
    );
    return unwrap(response);
  },
};

export const feedbackApi = {
  async getForm(eventId: string): Promise<FeedbackForm> {
    const response = await api.get(`/events/${eventId}/feedback-form`);
    return unwrap(response);
  },
  async submit(
    eventId: string,
    answers: {
      questionId: string;
      rating?: number;
      value?: string | null;
      valueJson?: unknown;
    }[],
  ): Promise<unknown> {
    const response = await api.post(`/events/${eventId}/feedback`, { answers });
    return unwrap(response);
  },
  async saveForm(
    eventId: string,
    input: {
      isEnabled: boolean;
      questions: {
        label: string;
        questionType: string;
        options?: string[];
        isRequired: boolean;
        orderIndex: number;
      }[];
    },
  ): Promise<any> {
    const response = await api.put(`/events/${eventId}/feedback-form`, input);
    return unwrap(response);
  },
  async summary(eventId: string): Promise<any> {
    const response = await api.get(`/events/${eventId}/feedback/summary`);
    return unwrap(response);
  },
};

export const attendanceApi = {
  async mine(params?: Query): Promise<{ data: AttendanceRecordSummary[]; meta: any }> {
    const response = await api.get('/attendance/me', { params: cleanParams(params) });
    return unwrapList<AttendanceRecordSummary>(response);
  },
  async eventAttendance(eventId: string, params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/attendance`, {
      params: cleanParams(params),
    });
    return unwrapList(response);
  },
  async lookup(eventId: string, params?: Query): Promise<any[]> {
    const response = await api.get(`/events/${eventId}/attendance/lookup`, {
      params: cleanParams(params),
    });
    return (unwrap<any[]>(response) ?? []) as any[];
  },
  async correct(
    attendanceId: string,
    input: {
      correctionType: 'UNDO' | 'EDIT';
      reason: string;
      method?: 'QR' | 'MANUAL';
      checkedInAt?: string;
    },
  ): Promise<any> {
    const response = await api.post(`/attendance/${attendanceId}/corrections`, input);
    return unwrap(response);
  },
};

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export type ReportPdfKind = 'attendance' | 'participants' | 'payments' | 'summary';

export const reportsApi = {
  async downloadPdf(eventId: string, kind: ReportPdfKind): Promise<ArrayBuffer> {
    const response = await api.get(`/events/${eventId}/reports/${kind}.pdf`, {
      responseType: 'arraybuffer',
      timeout: 60000,
    });
    return response.data as ArrayBuffer;
  },
  async eventRegistrationSummary(eventId: string): Promise<any> {
    const response = await api.get(`/events/${eventId}/reports/summary`);
    return unwrap(response);
  },
  async eventPaymentSummary(eventId: string): Promise<any> {
    const response = await api.get(`/events/${eventId}/reports/payments`);
    return unwrap(response);
  },
  async eventAttendanceSummary(eventId: string): Promise<any> {
    const response = await api.get(`/events/${eventId}/reports/attendance`);
    return unwrap(response);
  },
  async eventCommitteeSummary(eventId: string): Promise<any> {
    const response = await api.get(`/events/${eventId}/reports/committees`);
    return unwrap(response);
  },
  async participants(eventId: string, params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/reports/participants`, {
      params: cleanParams(params),
    });
    return unwrapList(response);
  },
  async exportParticipantsCsv(
    eventId: string,
    params?: Query,
  ): Promise<{ bytes: ArrayBuffer; truncated: boolean; totalRows: number }> {
    const response = await api.get(`/events/${eventId}/reports/participants.csv`, {
      params: cleanParams(params),
      responseType: 'arraybuffer',
      timeout: 60000,
    });
    const headers = response.headers as Record<string, string | undefined>;
    return {
      bytes: response.data as ArrayBuffer,
      truncated: headers['x-export-truncated'] === 'true',
      totalRows: Number(headers['x-export-total-rows'] ?? 0),
    };
  },
  async institutionSummary(): Promise<any> {
    const response = await api.get('/reports/institution/summary');
    return unwrap(response);
  },
  async departmentSummary(departmentId: string): Promise<any> {
    const response = await api.get(`/reports/departments/${departmentId}/summary`);
    return unwrap(response);
  },
};

// ---------------------------------------------------------------------------
// Committees + tasks
// ---------------------------------------------------------------------------

export const committeesApi = {
  async mine(params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/committees/me', { params: cleanParams(params) });
    return unwrapList(response);
  },
  async detail(committeeId: string): Promise<any> {
    const response = await api.get(`/committees/${committeeId}`);
    return unwrap(response);
  },
  async forEvent(eventId: string): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/committees`);
    return unwrapList(response);
  },
  async tasks(committeeId: string, params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/committees/${committeeId}/tasks`, {
      params: cleanParams(params),
    });
    return unwrapList(response);
  },
  async createCommittee(eventId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.post(`/events/${eventId}/committees`, input);
    return unwrap(response);
  },
  async updateCommittee(committeeId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.patch(`/committees/${committeeId}`, input);
    return unwrap(response);
  },
  async deleteCommittee(committeeId: string): Promise<void> {
    await api.delete(`/committees/${committeeId}`);
  },
  async addMember(
    committeeId: string,
    input: { userId: string; roleInCommittee?: 'LEAD' | 'MEMBER' },
  ): Promise<any> {
    const response = await api.post(`/committees/${committeeId}/members`, input);
    return unwrap(response);
  },
  async removeMember(committeeId: string, userId: string): Promise<void> {
    await api.delete(`/committees/${committeeId}/members/${userId}`);
  },
  async createTask(committeeId: string, input: Record<string, unknown>): Promise<any> {
    const response = await api.post(`/committees/${committeeId}/tasks`, input);
    return unwrap(response);
  },
  async deleteTask(taskId: string): Promise<void> {
    await api.delete(`/tasks/${taskId}`);
  },
  async updateTask(
    taskId: string,
    input: {
      status?: string;
      notes?: string | null;
      title?: string;
      description?: string | null;
      assigneeId?: string | null;
      dueAt?: string | null;
    },
  ): Promise<any> {
    const response = await api.patch(`/tasks/${taskId}`, input);
    return unwrap(response);
  },
};
