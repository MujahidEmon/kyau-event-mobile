import { useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { reportsApi, type ReportPdfKind } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { saveAndSharePdf } from '@/lib/download';

/** Same rule as the server (`PDF_REPORTS` in reports.pdf.service.js). */
const REPORTS: Record<ReportPdfKind, { label: string; anyPermissions: string[] }> = {
  attendance: { label: 'Attendance report', anyPermissions: ['report:export'] },
  participants: {
    label: 'Participants report',
    anyPermissions: ['report:export', 'registration:export'],
  },
  payments: { label: 'Payments report', anyPermissions: ['payment:read_assigned'] },
  summary: { label: 'Event summary', anyPermissions: ['report:export'] },
};

interface ReportPdfButtonProps {
  kind: ReportPdfKind;
  eventId: string;
  departmentId?: string | null;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** Downloads one report as a PDF and opens the share sheet. Hidden without access. */
export function ReportPdfButton({ kind, eventId, departmentId, label, style }: ReportPdfButtonProps) {
  const { canAnyForEvent } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const report = REPORTS[kind];
  if (!canAnyForEvent(report.anyPermissions, eventId, departmentId)) return null;

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const bytes = await reportsApi.downloadPdf(eventId, kind);
      await saveAndSharePdf(bytes, `${kind}-${eventId.slice(0, 8)}.pdf`, report.label);
    } catch (error) {
      toast.error(describeError(error, 'Could not download the PDF.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      label={label ?? `${report.label} (PDF)`}
      size="sm"
      variant="secondary"
      icon="document-text-outline"
      loading={busy}
      onPress={() => void download()}
      style={style}
    />
  );
}
