/** Screen a notification opens, or null when it has no specific destination. */
export function notificationRoute(
  type: string | null | undefined,
  data: Record<string, unknown> | null | undefined,
): string | null {
  if (typeof data?.url === 'string' && data.url.startsWith('/')) return data.url;
  if (type === 'CERTIFICATE_ISSUED') return '/certificates';
  if (typeof data?.registrationId === 'string') return `/registration/${data.registrationId}`;
  if (typeof data?.eventId === 'string') {
    const staff = type === 'EVENT_APPROVAL_REQUEST' || type === 'EVENT_APPROVAL_DECISION';
    return staff ? `/manage/event/${data.eventId}` : `/event/${data.eventId}`;
  }
  return null;
}
