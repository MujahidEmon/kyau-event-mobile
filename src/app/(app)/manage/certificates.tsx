import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { certificatesApi, eventsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonForm, SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { StaffEventPicker } from '@/components/staff/StaffEventPicker';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';
import { saveAndSharePdf } from '@/lib/download';
import type { CertificateInfo } from '@/types/api';

export default function ManageCertificatesScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const id = Array.isArray(eventId) ? eventId[0] : eventId;
  const router = useRouter();
  const { canAny } = useAuth();

  if (!canAny(['certificate:issue', 'certificate:revoke', 'event:update'])) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Certificates are not available to you"
            message="Managing event certificates requires certificate:issue, certificate:revoke or event:update for an event."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (!id) {
    return (
      <StaffEventPicker
        title="Certificates"
        subtitle="Select an event to manage certificates"
        icon="ribbon-outline"
        anyPermissions={['certificate:issue', 'certificate:revoke', 'event:update']}
        onSelect={(event) =>
          router.push(`/manage/certificates?eventId=${event.id}` as never)
        }
      />
    );
  }

  return <EventCertificates eventId={id} />;
}

function CertificateConfigEditor({
  eventId,
  initial,
}: {
  eventId: string;
  initial: {
    enabled?: boolean;
    title?: string | null;
    bodyTemplate?: string | null;
    minAttendancePercentage?: number | null;
  };
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [enabled, setEnabled] = useState(Boolean(initial.enabled));
  const [title, setTitle] = useState(initial.title ?? 'Certificate of Participation');
  const [bodyTemplate, setBodyTemplate] = useState(initial.bodyTemplate ?? '');
  const [minAttendance, setMinAttendance] = useState(
    String(initial.minAttendancePercentage ?? 0),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (saving) return;
    const trimmedTitle = title.trim();
    const min = Number(minAttendance);
    if (trimmedTitle.length < 2) {
      setError('Certificate title must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(min) || min < 0 || min > 100) {
      setError('Minimum attendance must be between 0 and 100.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await certificatesApi.saveConfig(eventId, {
        enabled,
        title: trimmedTitle,
        minAttendancePercentage: Math.round(min),
        ...(bodyTemplate.trim() ? { bodyTemplate: bodyTemplate.trim() } : {}),
      });
      toast.ok('Certificate configuration saved.');
      void queryClient.invalidateQueries({ queryKey: ['certificate-config', eventId] });
      void queryClient.invalidateQueries({ queryKey: ['certificates', eventId] });
      void queryClient.invalidateQueries({ queryKey: ['certificate-eligible', eventId] });
    } catch (err) {
      toast.error(describeError(err, 'Could not save certificate configuration.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.configHeader}>
        <View style={styles.cardTitleRow}>
          <Ionicons name="ribbon-outline" size={18} color={colors.brandStrong} />
          <Text style={styles.cardTitle}>Certificate configuration</Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={setEnabled}
          trackColor={{ false: colors.line2, true: colors.brand }}
          thumbColor="#FFFFFF"
        />
      </View>
      <Text style={styles.hintText}>
        {enabled
          ? 'Certificates are enabled for eligible participants.'
          : 'Certificates are disabled for this event.'}
      </Text>
      <TextField
        label="Certificate title"
        value={title}
        onChangeText={setTitle}
        placeholder="Certificate of Participation"
      />
      <TextField
        label="Body template (optional)"
        value={bodyTemplate}
        onChangeText={setBodyTemplate}
        placeholder="This is to certify that ..."
        multiline
      />
      <TextField
        label="Minimum attendance percentage"
        value={minAttendance}
        onChangeText={setMinAttendance}
        keyboardType="numeric"
        hint="0 means attendance is not required unless the event mandates attendance."
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <Button
        label="Save certificate settings"
        icon="checkmark-outline"
        loading={saving}
        disabled={saving}
        onPress={() => void save()}
        fullWidth
      />
    </Card>
  );
}

function EventCertificates({ eventId }: { eventId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { canForEvent } = useAuth();

  const [bulkIssuing, setBulkIssuing] = useState(false);
  const [issuingRegId, setIssuingRegId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CertificateInfo | null>(null);
  const [revoking, setRevoking] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(eventId),
  });
  const departmentId = eventQuery.data?.departmentId ?? null;
  const canIssue = canForEvent('certificate:issue', eventId, departmentId);
  const canEdit = canForEvent('event:update', eventId, departmentId);
  const canRevoke = canForEvent('certificate:revoke', eventId, departmentId);

  const configQuery = useQuery({
    queryKey: ['certificate-config', eventId],
    queryFn: () => certificatesApi.getConfig(eventId),
    enabled: Boolean(eventId),
    retry: false,
  });
  const certificatesQuery = useQuery({
    queryKey: ['certificates', eventId],
    queryFn: () => certificatesApi.listForEvent(eventId, { limit: 100 }),
    enabled: Boolean(eventId) && canIssue,
  });
  const eligibleQuery = useQuery({
    queryKey: ['certificate-eligible', eventId],
    queryFn: () => certificatesApi.listEligible(eventId, { limit: 100 }),
    enabled: Boolean(eventId) && canIssue && Boolean(configQuery.data?.enabled),
  });

  const config = configQuery.data;
  const certificates = certificatesQuery.data?.data ?? [];
  const eligible = eligibleQuery.data?.data ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['certificates', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['certificate-eligible', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['certificate-config', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const bulkIssue = async () => {
    if (bulkIssuing) return;
    setBulkIssuing(true);
    try {
      const result = await certificatesApi.bulkIssue(eventId);
      toast.ok(
        `Issued ${result?.issued ?? 0} certificate(s), skipped ${result?.skipped ?? 0} of ${result?.totalEligible ?? 0} eligible.`,
      );
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not issue certificates.'));
    } finally {
      setBulkIssuing(false);
    }
  };

  const issueOne = async (registrationId: string) => {
    if (issuingRegId) return;
    setIssuingRegId(registrationId);
    try {
      await certificatesApi.issueForRegistration(registrationId);
      toast.ok('Certificate issued.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not issue the certificate.'));
    } finally {
      setIssuingRegId(null);
    }
  };

  const download = async (certificate: CertificateInfo) => {
    if (downloadingId) return;
    setDownloadingId(certificate.id);
    try {
      const bytes = await certificatesApi.downloadPdf(certificate.id);
      await saveAndSharePdf(
        bytes,
        `certificate-${certificate.certificateNumber}.pdf`,
        'Share or save certificate',
      );
    } catch (error) {
      toast.error(describeError(error, 'Could not download the certificate.'));
    } finally {
      setDownloadingId(null);
    }
  };

  const confirmRevoke = async (reason: string) => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await certificatesApi.revoke(revokeTarget.id, reason);
      toast.ok('Certificate revoked.');
      setRevokeTarget(null);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not revoke the certificate.'));
    } finally {
      setRevoking(false);
    }
  };

  const reissue = async (certificate: CertificateInfo) => {
    try {
      await certificatesApi.reissue(certificate.id);
      toast.ok('Certificate reissued.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not reissue the certificate.'));
    }
  };

  const configKey = config
    ? `${config.enabled}:${config.title ?? ''}:${config.minAttendancePercentage ?? 0}:${config.bodyTemplate ?? ''}`
    : 'none';

  return (
    <Screen
      refreshing={certificatesQuery.isRefetching}
      onRefresh={() => {
        void configQuery.refetch();
        void certificatesQuery.refetch();
        void eligibleQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Certificates</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {eventQuery.data?.title ?? 'Event certificates'}
          </Text>
        </View>
      </View>

      {configQuery.isLoading ? (
        <SkeletonForm withHeader={false} />
      ) : configQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load certificate settings for this event."
            onRetry={() => void configQuery.refetch()}
          />
        </Card>
      ) : canEdit && config ? (
        <CertificateConfigEditor key={configKey} eventId={eventId} initial={config} />
      ) : config ? (
        <Card tone={config.enabled ? 'brand' : 'surface2'} style={styles.card}>
          <Text style={styles.cardTitle}>Certificate configuration</Text>
          <Badge
            label={config.enabled ? 'Enabled' : 'Disabled'}
            tone={config.enabled ? 'ok' : 'quiet'}
          />
          <Text style={styles.hintText}>
            {config.enabled
              ? `Title: ${config.title ?? 'Certificate of Participation'} · min attendance ${config.minAttendancePercentage ?? 0}%`
              : 'Certificates are currently disabled for this event.'}
          </Text>
        </Card>
      ) : null}

      {canIssue && config?.enabled ? (
        <>
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Eligible participants</Text>
              <Badge label={`${eligible.length} eligible`} tone="quiet" dot={false} />
            </View>
            <Button
              label={bulkIssuing ? 'Issuing certificates…' : 'Issue certificates to all eligible'}
              icon="ribbon-outline"
              loading={bulkIssuing}
              disabled={bulkIssuing || eligible.length === 0}
              fullWidth
              onPress={() => void bulkIssue()}
            />
            {eligibleQuery.isLoading ? (
              <SkeletonList rows={3} />
            ) : eligible.length === 0 ? (
              <Text style={styles.hintText}>
                No confirmed participants meet the eligibility rules yet.
              </Text>
            ) : (
              <View style={styles.list}>
                {eligible.map((row: any) => (
                  <View key={row.registrationId} style={styles.eligibleRow}>
                    <View style={styles.eligibleText}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {row.recipientName}
                      </Text>
                      <Text style={styles.rowSub}>
                        {row.attendanceCheckedInAt
                          ? `Checked in ${formatDateTime(row.attendanceCheckedInAt)}`
                          : 'Attendance not required'}
                      </Text>
                    </View>
                    {row.alreadyIssued ? (
                      <Badge label="Issued" tone="ok" />
                    ) : (
                      <Button
                        label="Issue"
                        size="sm"
                        variant="secondary"
                        loading={issuingRegId === row.registrationId}
                        disabled={Boolean(issuingRegId)}
                        onPress={() => void issueOne(row.registrationId)}
                      />
                    )}
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {canIssue ? (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Issued certificates</Text>
            <Badge label={`${certificates.length} issued`} tone="quiet" dot={false} />
          </View>
          {certificatesQuery.isLoading ? (
            <SkeletonList rows={3} />
          ) : certificates.length === 0 ? (
            <EmptyState
              icon="ribbon-outline"
              title="No certificates yet"
              message="Issued certificates will appear here once you issue them."
            />
          ) : (
            <View style={styles.list}>
              {certificates.map((certificate) => {
                const active = certificate.status === 'ACTIVE';
                return (
                  <View key={certificate.id} style={styles.certCard}>
                    <View style={styles.certTop}>
                      <View style={styles.certIcon}>
                        <Ionicons name="ribbon-outline" size={19} color={colors.brandStrong} />
                      </View>
                      <View style={styles.certBody}>
                        <Text style={styles.rowTitle} numberOfLines={2}>
                          {certificate.recipientName}
                        </Text>
                        <Text style={styles.rowSub}>
                          {certificate.certificateNumber} · {formatDateTime(certificate.issuedAt)}
                        </Text>
                      </View>
                      <Badge
                        label={titleCase(certificate.status)}
                        tone={statusTone(certificate.status)}
                      />
                    </View>
                    <View style={styles.certActions}>
                      {active ? (
                        <Button
                          label={downloadingId === certificate.id ? 'Preparing…' : 'Download'}
                          size="sm"
                          variant="secondary"
                          icon="download-outline"
                          loading={downloadingId === certificate.id}
                          disabled={Boolean(downloadingId)}
                          onPress={() => void download(certificate)}
                        />
                      ) : null}
                      {active && canRevoke ? (
                        <Button
                          label="Revoke"
                          size="sm"
                          variant="danger"
                          icon="close-circle-outline"
                          onPress={() => setRevokeTarget(certificate)}
                        />
                      ) : null}
                      {!active && canIssue ? (
                        <Button
                          label="Reissue"
                          size="sm"
                          icon="refresh-outline"
                          onPress={() => void reissue(certificate)}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Card>
      ) : null}

      <ReasonModal
        visible={Boolean(revokeTarget)}
        title="Revoke certificate"
        description={
          revokeTarget
            ? `Revoke the certificate issued to ${revokeTarget.recipientName}. The participant will see this reason.`
            : undefined
        }
        placeholder="Explain why this certificate is being revoked…"
        confirmLabel="Revoke certificate"
        minLength={3}
        danger
        loading={revoking}
        onCancel={() => {
          if (!revoking) setRevokeTarget(null);
        }}
        onConfirm={(reason) => void confirmRevoke(reason)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  card: { gap: spacing.md },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  configHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  hintText: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
  errorText: { fontSize: 11.5, color: colors.badInk },
  list: { gap: spacing.sm },
  eligibleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  eligibleText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  rowSub: { fontSize: 11, color: colors.ink3 },
  certCard: {
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  certTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  certIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certBody: { flex: 1, minWidth: 0, gap: 2 },
  certActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
