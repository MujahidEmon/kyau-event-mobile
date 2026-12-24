import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { certificatesApi, registrationsApi } from '@/api/endpoints';
import { describeError, toApiError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import {
  AccessDeniedState,
  EmptyState,
  ErrorState,
} from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { saveAndSharePdf } from '@/lib/download';
import { colors, fonts, glass, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';
import type { CertificateInfo, RegistrationSummary } from '@/types/api';

export default function MyCertificatesScreen() {
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const canRead = can('certificate:read_self');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const registrationsQuery = useQuery({
    queryKey: ['registrations', 'me'],
    queryFn: () => registrationsApi.mine({ limit: 50 }),
    enabled: canRead,
  });

  const registrations = useMemo<RegistrationSummary[]>(
    () => registrationsQuery.data?.data ?? [],
    [registrationsQuery.data],
  );
  const confirmed = useMemo(
    () => registrations.filter((registration) => registration.status === 'CONFIRMED'),
    [registrations],
  );

  const certificateQueries = useQueries({
    queries: confirmed.map((registration) => ({
      queryKey: ['certificate', registration.id],
      queryFn: () => certificatesApi.getForRegistration(registration.id),
      enabled: canRead,
      retry: false,
      staleTime: 60_000,
    })),
  });

  // Only a definite "not found" means unissued; a failed request does not.
  const unissued = confirmed.filter((_, index) => {
    const query = certificateQueries[index];
    return Boolean(query?.isError) && toApiError(query.error).status === 404;
  });
  // The list endpoint omits certificate settings, so read them per registration.
  const detailQueries = useQueries({
    queries: unissued.map((registration) => ({
      queryKey: ['registration', registration.id],
      queryFn: () => registrationsApi.detail(registration.id),
      staleTime: 60_000,
    })),
  });
  const pending = unissued.filter(
    (_, index) => detailQueries[index]?.data?.event?.certificateConfig?.enabled,
  );
  const checkFailed =
    detailQueries.some((query) => query.isError) ||
    certificateQueries.some((query) => query.isError && toApiError(query.error).status !== 404);

  const issued = confirmed
    .map((registration, index) => ({
      registration,
      certificate: certificateQueries[index]?.data as CertificateInfo | undefined,
      loading: certificateQueries[index]?.isLoading ?? false,
    }))
    .filter((entry): entry is {
      registration: RegistrationSummary;
      certificate: CertificateInfo;
      loading: boolean;
    } => Boolean(entry.certificate));

  const certificatesLoading =
    registrationsQuery.isLoading ||
    (confirmed.length > 0 && certificateQueries.some((query) => query.isLoading));

  const refreshing =
    registrationsQuery.isRefetching ||
    certificateQueries.some((query) => query.isRefetching);

  const refresh = () => {
    void registrationsQuery.refetch();
    certificateQueries.forEach((query) => {
      void query.refetch();
    });
  };

  const downloadCertificate = async (certificate: CertificateInfo) => {
    if (downloadingId) return;
    setDownloadingId(certificate.id);
    try {
      const bytes = await certificatesApi.downloadPdf(certificate.id);
      await saveAndSharePdf(
        bytes,
        `certificate-${certificate.certificateNumber}.pdf`,
        'Share or save your certificate',
      );
    } catch (error) {
      toast.error(describeError(error, 'Could not download the certificate.'));
    } finally {
      setDownloadingId(null);
    }
  };

  if (!canRead) {
    return (
      <Screen withTabBar>
        <Card>
          <AccessDeniedState
            title="Certificates are not available"
            message="Certificates are issued to participant accounts after attending eligible events."
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen withTabBar refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.pageTitle}>My certificates</Text>
        </View>
        <Badge
          label={`${issued.length} issued`}
          tone="brand"
          dot={false}
        />
      </View>

      <Button
        label="Verify a certificate"
        variant="secondary"
        icon="shield-checkmark-outline"
        fullWidth
        onPress={() => router.push('/verify-certificate' as never)}
      />

      {certificatesLoading ? (
        <SkeletonList rows={3} />
      ) : registrationsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load your certificates."
            onRetry={() => void registrationsQuery.refetch()}
          />
        </Card>
      ) : issued.length === 0 && checkFailed ? null : issued.length === 0 ? (
        <Card>
          <EmptyState
            icon="ribbon-outline"
            title="No certificates yet"
            message="Attend an event and your certificate will appear here once the organizer issues it."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {issued.map((entry, index) => {
            const { registration, certificate } = entry;
            const active = certificate.status === 'ACTIVE';
            return (
              <View key={certificate.id}>
                <Card tone="brand" style={styles.certCard}>
                  <View style={styles.certTop}>
                    <View style={styles.certIcon}>
                      <Ionicons name="ribbon-outline" size={21} color={colors.brandStrong} />
                    </View>
                    <View style={styles.certCopy}>
                      <Text style={styles.certTitle} numberOfLines={2}>
                        {certificate.eventTitle || registration.event?.title || 'Event certificate'}
                      </Text>
                      <Text style={styles.certSub} numberOfLines={1}>
                        Issued {formatDateTime(certificate.issuedAt)}
                      </Text>
                    </View>
                    <Badge
                      label={titleCase(certificate.status)}
                      tone={statusTone(certificate.status)}
                    />
                  </View>

                  <View style={styles.certMeta}>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaKey}>Certificate number</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {certificate.certificateNumber}
                      </Text>
                    </View>
                    <View style={[styles.metaRow, styles.metaRowLast]}>
                      <Text style={styles.metaKey}>Recipient</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {certificate.recipientName}
                      </Text>
                    </View>
                  </View>

                  <Button
                    label={
                      downloadingId === certificate.id ? 'Preparing PDF…' : 'Download / share PDF'
                    }
                    icon="download-outline"
                    loading={downloadingId === certificate.id}
                    disabled={Boolean(downloadingId) || !active}
                    fullWidth
                    onPress={() => void downloadCertificate(certificate)}
                  />
                </Card>
              </View>
            );
          })}
        </View>
      )}

      {checkFailed && !certificatesLoading ? (
        <Card>
          <ErrorState message="Some certificates could not be checked." onRetry={refresh} />
        </Card>
      ) : null}

      {pending.length > 0 ? (
        <Card tone="surface2" style={styles.pendingCard}>
          <View style={styles.pendingHeader}>
            <Ionicons name="hourglass-outline" size={18} color={colors.ink3} />
            <View style={styles.pendingHeaderCopy}>
              <Text style={styles.pendingTitle}>Awaiting issuance</Text>
              <Text style={styles.pendingSub}>
                These certificates will appear once the organizer issues them.
              </Text>
            </View>
          </View>
          {pending.map((registration) => (
            <View key={registration.id} style={styles.pendingRow}>
              <View style={styles.pendingDot} />
              <Text style={styles.pendingName} numberOfLines={1}>
                {registration.event?.title ?? 'Event'}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
    paddingLeft: 48,
  },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: colors.brandStrong,
  },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  pageSub: { fontSize: 12, color: colors.ink3 },
  list: { gap: spacing.md },
  certCard: { gap: spacing.md },
  certTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  certIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  certCopy: { flex: 1, minWidth: 0, gap: 2 },
  certTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: colors.ink,
  },
  certSub: { fontSize: 11.5, color: colors.ink3 },
  certMeta: {
    backgroundColor: glass.surfaceStrong,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: glass.border,
    paddingHorizontal: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: glass.borderMuted,
  },
  metaRowLast: { borderBottomWidth: 0 },
  metaKey: { fontSize: 11, color: colors.ink3 },
  metaValue: { flex: 1, fontSize: 11.5, fontWeight: '700', color: colors.ink, textAlign: 'right' },
  pendingCard: { gap: spacing.sm },
  pendingHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  pendingHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  pendingTitle: { fontSize: 12.5, fontWeight: '800', color: colors.ink2 },
  pendingSub: { fontSize: 11, lineHeight: 16, color: colors.ink3 },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: 2 },
  pendingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink4 },
  pendingName: { flex: 1, fontSize: 11.5, fontWeight: '600', color: colors.ink2 },
});
