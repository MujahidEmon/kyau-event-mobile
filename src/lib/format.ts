import type { BadgeTone } from '@/components/ui/Badge';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value?: string | Date | null): string {
  const date = toDate(value);
  if (!date) return '—';
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatTime(value?: string | Date | null): string {
  const date = toDate(value);
  if (!date) return '';
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${suffix}`;
}

export function formatDateTime(value?: string | Date | null): string {
  const date = toDate(value);
  if (!date) return '—';
  return `${formatDate(date)} · ${formatTime(date)}`;
}

export function formatCurrency(amount: string | number | null | undefined, currency = 'BDT'): string {
  if (amount === null || amount === undefined || amount === '') return `${currency} 0`;
  const numeric = Number(amount);
  if (Number.isNaN(numeric)) return `${currency} ${amount}`;
  return `${currency} ${numeric.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export function titleCase(value?: string | null): string {
  if (!value) return '—';
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function statusTone(status?: string | null): BadgeTone {
  const normalised = (status ?? '').toUpperCase();
  if (['CONFIRMED', 'PUBLISHED', 'APPROVED', 'VERIFIED', 'ACTIVE', 'SENT', 'PRESENT', 'COMPLETED'].includes(normalised)) {
    return 'ok';
  }
  if (['PENDING', 'SUBMITTED', 'UNDER_REVIEW', 'RESUBMISSION_REQUIRED', 'PENDING_HOD_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'].includes(normalised)) {
    return 'warn';
  }
  if (['REJECTED', 'CANCELLED', 'FAILED', 'REVOKED', 'INACTIVE', 'ABSENT'].includes(normalised)) {
    return 'bad';
  }
  if (['WAITLISTED', 'DRAFT', 'WITHDRAWN'].includes(normalised)) return 'quiet';
  if (normalised === 'WAIVED' || normalised === 'INFO') return 'info';
  return 'quiet';
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
