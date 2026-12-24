import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { registrationsApi, ticketsApi } from '@/api/endpoints';
import { describeError, toApiError } from '@/api/errors';
import { OfflineTickets } from '@/components/student/OfflineTickets';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonQrPanel, SkeletonTickets } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/auth/context';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatDate, flagDate } from '@/lib/tickets';
import { statusTone, titleCase } from '@/lib/format';
import { previewHtml } from '@/lib/download';
import { listOfflineTickets, syncOfflineTickets } from '@/lib/offline-tickets';
import type { RegistrationSummary } from '@/types/api';

function TicketPanel({
  registration,
  onClose,
}: {
  registration: RegistrationSummary;
  onClose: () => void;
}) {
  const toast = useToast();
  const [sendingEmail, setSendingEmail] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const ticketQuery = useQuery({
    queryKey: ['ticket', registration.id],
    queryFn: async (): Promise<{ qrPayload: string }> => {
      try {
        return await ticketsApi.get(registration.id);
      } catch (error) {
        if (toApiError(error).isNetwork) {
          const saved = (await listOfflineTickets()).find(
            (ticket) => ticket.registrationId === registration.id,
          );
          if (saved) return saved;
        }
        throw error;
      }
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const emailTicket = async () => {
    if (sendingEmail) return;
    setSendingEmail(true);
    try {
      const result = await ticketsApi.sendEmail(registration.id);
      if (!result.queued) {
        toast.error(result.lastError ?? 'Ticket email could not be queued.');
      } else if (result.providerConfigured === false) {
        toast.warn('Ticket queued, but no email provider is configured on the server.');
      } else if (result.status === 'SENT') {
        toast.ok('Ticket email sent.');
      } else {
        toast.ok('Ticket email queued for delivery.');
      }
    } catch (error) {
      toast.error(describeError(error, 'Could not send the ticket email.'));
    } finally {
      setSendingEmail(false);
    }
  };

  const previewEmail = async () => {
    if (previewing) return;
    setPreviewing(true);
    try {
      const preview = await ticketsApi.previewEmail(registration.id);
      if (!preview?.html) {
        toast.error('No email preview is available.');
        return;
      }
      await previewHtml(preview.html, 'ticket-email.html');
    } catch (error) {
      toast.error(describeError(error, 'Could not load the ticket email preview.'));
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <Card style={styles.ticketCard}>
      <View style={styles.ticketHeader}>
        <View style={styles.ticketHeaderText}>
          <Text style={styles.ticketLabel}>ENTRY PASS</Text>
          <Text style={styles.ticketTitle} numberOfLines={2}>
            {registration.event?.title ?? 'Event ticket'}
          </Text>
          <Text style={styles.ticketSub}>
            {registration.event?.startAt ? formatDate(registration.event.startAt) : ''}
            {registration.event?.venueRef?.name || registration.event?.venue
              ? ` · ${registration.event?.venueRef?.name ?? registration.event?.venue}`
              : ''}
          </Text>
        </View>
        <PressableScale
          pressedScale={0.9}
          onPress={onClose}
          style={styles.closeButton}
          accessibilityLabel="Close ticket"
        >
          <Ionicons name="close" size={18} color={colors.ink2} />
        </PressableScale>
      </View>

      {ticketQuery.isLoading ? (
        <SkeletonQrPanel />
      ) : ticketQuery.isError ? (
        <View style={styles.ticketError}>
          <Ionicons name="alert-circle-outline" size={22} color={colors.badInk} />
          <Text style={styles.ticketErrorText}>{describeError(ticketQuery.error)}</Text>
          <Button
            label="Try again"
            size="sm"
            variant="secondary"
            icon="refresh"
            onPress={() => void ticketQuery.refetch()}
          />
        </View>
      ) : ticketQuery.data ? (
        <>
          <View style={styles.qrWrap}>
            <QRCode
              value={ticketQuery.data.qrPayload}
              size={190}
              color={colors.brandInk}
              backgroundColor="#FFFFFF"
            />
          </View>
          <View style={styles.ticketRef}>
            <Ionicons name="ticket-outline" size={12} color={colors.brandStrong} />
            <Text style={styles.ticketRefText}>
              REF · {registration.id.slice(0, 8).toUpperCase()}
            </Text>
          </View>
          <View style={styles.ticketMeta}>
            <View style={styles.metaRow}>
              <Text style={styles.metaKey}>Participant</Text>
              <Text style={styles.metaValue}>{registration.user?.fullName ?? 'You'}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaKey}>Status</Text>
              <Text style={styles.metaValue}>Confirmed · ticket issued</Text>
            </View>
          </View>
          <Text style={styles.qrNote}>
            Single-use QR · Same fixed code as your ticket email
          </Text>
          <View style={styles.ticketActions}>
            <Button
              label={sendingEmail ? 'Sending…' : 'Email ticket'}
              variant="secondary"
              size="sm"
              icon="mail-outline"
              loading={sendingEmail}
              disabled={sendingEmail}
              style={styles.ticketAction}
              onPress={() => void emailTicket()}
            />
            <Button
              label={previewing ? 'Loading…' : 'Preview email'}
              variant="secondary"
              size="sm"
              icon="eye-outline"
              loading={previewing}
              disabled={previewing}
              style={styles.ticketAction}
              onPress={() => void previewEmail()}
            />
          </View>
        </>
      ) : null}
    </Card>
  );
}

export default function TicketsScreen() {
  const { canAny } = useAuth();
  const canViewTickets = canAny([
    'registration:read_self',
    'registration:create_self',
    'payment:submit_self',
  ]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const registrationsQuery = useQuery({
    queryKey: ['registrations', 'me'],
    queryFn: () => registrationsApi.mine({ limit: 50 }),
    enabled: canViewTickets,
  });

  const registrations = registrationsQuery.data?.data ?? [];
  const selected = registrations.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    if (registrationsQuery.data) void syncOfflineTickets(registrationsQuery.data.data);
  }, [registrationsQuery.data]);

  if (!canViewTickets) {
    return (
      <Screen withTabBar>
        <Card>
          <AccessDeniedState
            title="Tickets are not available to you"
            message="Tickets are issued to participant accounts for their own registrations."
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      withTabBar
      refreshing={registrationsQuery.isRefetching}
      onRefresh={() => void registrationsQuery.refetch()}
    >
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.pageTitle}>My events</Text>
        </View>
        <Badge
          label={`${registrations.filter((r) => r.status === 'CONFIRMED').length} active`}
          tone="brand"
          dot={false}
        />
      </View>

      {selected ? (
        <TicketPanel registration={selected} onClose={() => setSelectedId(null)} />
      ) : null}

      {registrationsQuery.isLoading ? (
        <SkeletonTickets />
      ) : registrationsQuery.isError ? (
        <>
          <Card>
            <ErrorState
              message="Could not load your registrations."
              onRetry={() => void registrationsQuery.refetch()}
            />
          </Card>
          <OfflineTickets />
        </>
      ) : registrations.length === 0 ? (
        <Card>
          <EmptyState
            icon="qr-code-outline"
            title="No registrations yet"
            message="Find an event on the home tab and register to get your entry pass."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {registrations.map((registration) => {
            const confirmed = registration.status === 'CONFIRMED';
            return (
              <Card key={registration.id} style={styles.regCard}>
                <View style={styles.regTop}>
                  <View style={styles.regIcon}>
                    <Ionicons name="ticket-outline" size={19} color={colors.brandStrong} />
                  </View>
                  <View style={styles.regBody}>
                    <Text style={styles.regTitle} numberOfLines={2}>
                      {registration.event?.title ?? 'Event registration'}
                    </Text>
                    <Text style={styles.regSub}>
                      {registration.event?.startAt
                        ? flagDate(registration.event.startAt)
                        : `Ref ${registration.id.slice(0, 8).toUpperCase()}`}
                    </Text>
                  </View>
                </View>
                <View style={styles.badges}>
                  <Badge
                    label={titleCase(registration.status)}
                    tone={statusTone(registration.status)}
                  />
                  <Badge
                    label={titleCase(registration.paymentStatus)}
                    tone={statusTone(registration.paymentStatus)}
                    dot={false}
                  />
                </View>
                {confirmed ? (
                  <Button
                    label={selectedId === registration.id ? 'QR shown above' : 'Show ticket QR'}
                    icon="qr-code-outline"
                    onPress={() => setSelectedId(registration.id)}
                  />
                ) : (
                  <View style={styles.pendingNote}>
                    <Ionicons name="time-outline" size={15} color={colors.infoInk} />
                    <Text style={styles.pendingText}>
                      {registration.paymentStatus === 'SUBMITTED' ||
                      registration.paymentStatus === 'UNDER_REVIEW'
                        ? 'Registration completes after payment verification.'
                        : 'Your ticket becomes available once the registration is confirmed.'}
                    </Text>
                  </View>
                )}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: 48,
  },
  headerText: { flex: 1, minWidth: 0 },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  pageSub: { fontSize: 12, color: colors.ink3, marginTop: 2 },
  list: { gap: spacing.md },
  regCard: { gap: spacing.md },
  regTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  regIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regBody: { flex: 1, minWidth: 0, gap: 2 },
  regTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  regSub: { fontSize: 11.5, color: colors.ink3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pendingNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: glass.infoTint,
    borderWidth: 1,
    borderColor: glass.infoBorder,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  pendingText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: colors.infoInk },

  ticketCard: {
    backgroundColor: glass.surfaceStrong,
    borderTopWidth: 4,
    borderTopColor: colors.brand,
    alignItems: 'stretch',
    gap: spacing.md,
  },
  ticketHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  ticketHeaderText: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: colors.brandStrong,
  },
  ticketTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    color: colors.ink,
  },
  ticketSub: { fontSize: 11.5, color: colors.ink3, textAlign: 'center' },
  qrWrap: {
    alignSelf: 'center',
    padding: 11,
    borderRadius: 17,
    backgroundColor: colors.surface,
    shadowColor: colors.ink,
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  ticketRef: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 25,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: colors.brandWash,
  },
  ticketRefText: { fontSize: 10, fontWeight: '800', color: colors.brandStrong },
  ticketMeta: { gap: 0 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  metaKey: { fontSize: 11.5, color: colors.ink3 },
  metaValue: { fontSize: 11.5, fontWeight: '600', color: colors.ink },
  ticketActions: { flexDirection: 'row', gap: spacing.sm },
  ticketAction: { flex: 1 },
  qrNote: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.ink3,
    textAlign: 'center',
  },
  ticketError: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  ticketErrorText: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink3,
    textAlign: 'center',
    maxWidth: 280,
  },
});
