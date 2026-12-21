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
    await api.post(
      '/auth/logout',
      refreshToken ? { refreshToken } : {},
      { skipAuthRefresh: true },
    );
  },
  async me(): Promise<Me> {
    const response = await api.get('/auth/me');
    return unwrap(response);
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await api.post('/auth/password/change', { currentPassword, newPassword });
  },
  async updateProfile(input: { fullName?: string; phone?: string | null; email?: string }): Promise<UserProfile> {
    const response = await api.patch('/users/me', input);
    return unwrap(response);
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
  async updateStatus(id: string, status: 'ACTIVE' | 'INACTIVE'): Promise<any> {
    const response = await api.patch(`/users/${id}/status`, { status });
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
  async formFields(eventId: string): Promise<{ data: any[]; meta: any }> {
    const response = await api.get(`/events/${eventId}/registration-form-fields`);
    return unwrapList(response);
  },
  async create(eventId: string, body: unknown, idempotencyKey?: string): Promise<RegistrationSummary> {
    const response = await api.post(`/events/${eventId}/registrations`, body, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    });
    return unwrap(response);
  },
  async cancel(registrationId: string, reason?: string): Promise<RegistrationSummary> {
    const response = await api.post(`/registrations/${registrationId}/cancel`, reason ? { reason } : {});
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
  async verify(submissionId: string): Promise<any> {
    const response = await api.post(`/payment-submissions/${submissionId}/verify`, {});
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
  /** Rotates the active ticket token on every call — call on screen focus only. */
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
    await api.delete('/notifications/push-tokens', { data: { token } });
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
      minAttendancePercentage: 0,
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
};

export const venuesApi = {
  async list(params?: Query): Promise<{ data: any[]; meta: any }> {
    const response = await api.get('/venues', { params: cleanParams(params) });
    return unwrapList(response);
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
};

export const attendanceApi = {
  async mine(params?: Query): Promise<{ data: AttendanceRecordSummary[]; meta: any }> {
    const response = await api.get('/attendance/me', { params: cleanParams(params) });
    return unwrapList<AttendanceRecordSummary>(response);
  },
};

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export const reportsApi = {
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
  async updateTask(
    taskId: string,
    input: { status?: string; notes?: string | null; title?: string; description?: string | null },
  ): Promise<any> {
    const response = await api.patch(`/tasks/${taskId}`, input);
    return unwrap(response);
  },
};
