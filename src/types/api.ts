export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unread?: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta: PaginationMeta | null;
}

export interface ApiErrorItem {
  field?: string;
  code?: string;
  message: string;
}

export interface DepartmentRef {
  id: string;
  name: string;
  code: string;
}

export interface RoleRef {
  name: string;
  scopeType?: string;
  departmentId?: string | null;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  studentId?: string | null;
  employeeId?: string | null;
  phone?: string | null;
  avatarMediaId?: string | null;
  status?: string;
  department?: DepartmentRef | null;
  roles: RoleRef[];
}

export interface PermissionScopes {
  global?: string[];
  departments?: Record<string, string[]>;
  events?: Record<string, string[]>;
}

export interface Me extends UserProfile {
  permissions: string[];
  scopes?: PermissionScopes;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn?: number;
  refreshExpiresAt?: string;
  user?: UserProfile;
}

export interface PaymentMethodAccount {
  id: string;
  method: string;
  receiverAccount?: string | null;
  accountType?: string | null;
  isEnabled?: boolean;
  instructions?: string | null;
}

export interface PaymentConfigSummary {
  id?: string;
  isPaid: boolean;
  feeAmount: string | number;
  currency: string;
  paymentDeadline?: string | null;
  proofRequired?: boolean;
  instructions?: string | null;
  methods?: PaymentMethodAccount[];
}

export interface EventSummary {
  id: string;
  title: string;
  slug?: string;
  description?: string;
  status: string;
  visibility?: string;
  audience?: string;
  departmentId?: string | null;
  categoryId?: string | null;
  venue?: string | null;
  venueId?: string | null;
  timezone?: string;
  startAt: string;
  endAt: string;
  registrationOpenAt?: string | null;
  registrationCloseAt?: string | null;
  capacity?: number | null;
  registeredCount?: number;
  requiresApproval?: boolean;
  facultyRegistrationEnabled?: boolean;
  studentsMustRegister?: boolean;
  attendanceMandatory?: boolean;
  coverMediaId?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  createdById?: string | null;
  approvedById?: string | null;
  createdAt?: string;
  updatedAt?: string;
  paymentConfig?: PaymentConfigSummary | null;
  certificateConfig?: { enabled?: boolean; title?: string | null } | null;
  category?: { id: string; name: string; slug: string } | null;
  department?: DepartmentRef | null;
  venueRef?: { id: string; name: string; location?: string | null; capacity?: number | null } | null;
}

export interface RegistrationSummary {
  id: string;
  eventId: string;
  userId?: string;
  status: string;
  paymentStatus: string;
  registeredAt?: string;
  createdAt?: string;
  event?: EventSummary | null;
  user?: { id: string; fullName: string; email?: string; studentId?: string | null } | null;
  tickets?: { id: string; status: string; issuedAt?: string; usedAt?: string | null; revokedAt?: string | null }[];
  answers?: { formFieldId: string; value?: unknown; valueJson?: unknown; formField?: { label: string; fieldType: string } }[];
  latestPayment?: {
    id: string;
    method?: string | null;
    amount?: string | number;
    status?: string;
    submittedAt?: string;
    note?: string | null;
    referenceRaw?: string | null;
    referenceNormalized?: string | null;
  } | null;
}

export interface PaymentReviewItem {
  id: string;
  decision: string;
  reason?: string | null;
  note?: string | null;
  createdAt: string;
  reviewer?: { id: string; fullName?: string | null } | null;
}

export interface TicketInfo {
  ticketId: string;
  eventId: string;
  registrationId: string;
  status: string;
  issuedAt: string;
  token: string;
  qrPayload: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  readAt?: string | null;
  createdAt: string;
}

export interface DashboardData {
  scope: string;
  events?: { total: number; byStatus: Record<string, number> };
  registrations?: { total: number; byStatus: Record<string, number> };
  payments?: { byStatus: Record<string, number>; verifiedAmount: string | null };
  attendance?: { attended: number; confirmedRegistrations: number; percentage: number };
  upcomingEvents?: EventSummary[];
  departments?: DepartmentRef[] | null;
}

export interface PaymentSubmission {
  id: string;
  registrationId: string;
  amount: string | number;
  method?: string | null;
  reference?: string | null;
  referenceRaw?: string | null;
  referenceNormalized?: string | null;
  paymentInfo?: string | null;
  note?: string | null;
  senderAccount?: string | null;
  receiverAccount?: string | null;
  status: string;
  submittedAt?: string;
  reviewedAt?: string;
  paidAt?: string;
  createdAt?: string;
  proof?: { id: string; format?: string; purpose?: string; bytes?: number; isPrivate?: boolean } | null;
  registration?: {
    id: string;
    userId?: string;
    status?: string;
    paymentStatus?: string;
    eventId?: string;
    event?: { id?: string; title: string; startAt?: string; departmentId?: string } | null;
    user?: {
      id: string;
      fullName: string;
      email?: string;
      studentId?: string | null;
      phone?: string | null;
    } | null;
  } | null;
}

export interface MediaAsset {
  id: string;
  purpose?: string;
  format?: string;
  bytes?: number;
  width?: number | null;
  height?: number | null;
}

export interface CertificateInfo {
  id: string;
  registrationId: string;
  eventId: string;
  certificateNumber: string;
  verificationCode: string;
  status: string;
  recipientName: string;
  eventTitle: string;
  issuedAt: string;
  revokedAt?: string | null;
  revokedReason?: string | null;
  reissuedFromId?: string | null;
}

export type FeedbackQuestionType = 'RATING' | 'TEXT' | 'SINGLE_CHOICE' | 'MULTI_CHOICE';

export interface FeedbackQuestion {
  id: string;
  label: string;
  questionType: FeedbackQuestionType;
  options?: string[] | null;
  isRequired: boolean;
  orderIndex?: number;
}

export interface FeedbackForm {
  id?: string;
  eventId: string;
  isEnabled: boolean;
  questions: FeedbackQuestion[];
}

export interface AttendanceRecordSummary {
  id: string;
  method: string;
  checkedInAt: string;
  event?: {
    id: string;
    title: string;
    startAt: string;
    venue?: string | null;
  } | null;
}
