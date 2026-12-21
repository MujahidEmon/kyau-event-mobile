import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, ticketsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { StaffEventPicker } from '@/components/staff/StaffEventPicker';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';

interface ScanResult {
  type: 'success' | 'error';
  title: string;
  message: string;
  participantName?: string;
  method?: string;
}

export default function CheckinScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const id = Array.isArray(eventId) ? eventId[0] : eventId;
  const router = useRouter();
  const { canAny } = useAuth();

  if (!canAny(['attendance:checkin', 'attendance:manual_checkin'])) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Check-in is not available to you"
            message="Scanning tickets requires attendance check-in permission for an assigned event."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (!id) {
    return (
      <StaffEventPicker
        title="Check-in"
        subtitle="Select an event to scan tickets"
        icon="scan-outline"
        anyPermissions={['attendance:checkin', 'attendance:manual_checkin']}
        onSelect={(event) => router.push(`/manage/checkin?eventId=${event.id}` as never)}
      />
    );
  }

  return <EventScanner eventId={id} />;
}

function EventScanner({ eventId }: { eventId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { canForEvent } = useAuth();
  const { isTwoPane, flexMode, hingeOrientation } = useFoldableLayout();
  const scannerWide = isTwoPane || flexMode;
  const scannerColumn = flexMode && hingeOrientation === 'HORIZONTAL';
  const [permission, requestPermission] = useCameraPermissions();

  const [processing, setProcessing] = useState(false);
  const [paused, setPaused] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const lockRef = useRef(false);
  const lastScanRef = useRef<{ value: string; at: number } | null>(null);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(eventId),
  });

  const canScan = canForEvent(
    'attendance:checkin',
    eventId,
    eventQuery.data?.departmentId ?? null,
  );

  const checkIn = async (rawToken: string, source: 'scan' | 'manual') => {
    const token = rawToken.trim();
    if (!token || lockRef.current) return;

    if (source === 'scan') {
      const now = Date.now();
      if (
        lastScanRef.current &&
        lastScanRef.current.value === token &&
        now - lastScanRef.current.at < 1200
      ) {
        return;
      }
      lastScanRef.current = { value: token, at: now };
    }

    lockRef.current = true;
    setProcessing(true);
    if (source === 'scan') setPaused(true);

    try {
      const data = await ticketsApi.checkIn(eventId, token);
      setResult({
        type: 'success',
        title: 'Checked in',
        participantName: data?.participantName ?? 'Participant',
        method: data?.method,
        message: `${data?.method === 'QR' ? 'QR ticket' : data?.method ?? 'Ticket'} · ${formatDateTime(
          data?.checkedInAt,
        )}`,
      });
      setManualToken('');
      toast.ok(`${data?.participantName ?? 'Participant'} checked in.`);
      void queryClient.invalidateQueries({ queryKey: ['attendance', eventId] });
    } catch (error) {
      const message = describeError(error, 'Check-in failed.');
      setResult({ type: 'error', title: 'Check-in failed', message });
      toast.error(message);
    } finally {
      setProcessing(false);
      if (source === 'scan') {
        setTimeout(() => {
          lockRef.current = false;
          setPaused(false);
        }, 1600);
      } else {
        lockRef.current = false;
      }
    }
  };

  const canUseCamera = Boolean(permission?.granted);

  return (
    <Screen bottomInset={96}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Check-in</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {eventQuery.data?.title ?? 'Ticket scanner'}
          </Text>
        </View>
      </View>

      {eventQuery.isLoading ? (
        <SkeletonDetail withHeader={false} />
      ) : eventQuery.isError ? (
        <Card>
          <EmptyState
            icon="alert-circle-outline"
            title="Event unavailable"
            message="Could not load this event for check-in."
          />
        </Card>
      ) : !canScan ? (
        <Card>
          <EmptyState
            icon="lock-closed-outline"
            title="Scanner permission required"
            message="Your account is not assigned as a scanner for this event."
          />
        </Card>
      ) : (
        <View
          style={[
            styles.scannerLayout,
            scannerWide && styles.scannerLayoutWide,
            scannerColumn && styles.scannerLayoutColumn,
          ]}
        >
          <View style={styles.scannerPrimary}>
          {canUseCamera ? (
            <View
              style={[
                styles.cameraWrap,
                scannerWide && !scannerColumn && styles.cameraWrapWide,
                scannerColumn && styles.cameraWrapFlex,
              ]}
            >
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={
                  paused || processing
                    ? undefined
                    : (scan) => {
                        if (scan?.data) void checkIn(scan.data, 'scan');
                      }
                }
              />
              <View style={styles.scanFrame} pointerEvents="none">
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </View>
              <View style={styles.cameraPill} pointerEvents="none">
                <Text style={styles.cameraPillText}>
                  {processing
                    ? 'Checking ticket…'
                    : paused
                      ? 'Hold steady…'
                      : 'Align the ticket QR inside the frame'}
                </Text>
              </View>
            </View>
          ) : (
            <Card style={styles.permissionCard}>
              <View style={styles.permissionIcon}>
                <Ionicons name="camera-outline" size={24} color={colors.brandStrong} />
              </View>
              <Text style={styles.permissionTitle}>Camera access needed</Text>
              <Text style={styles.permissionText}>
                Allow camera access to scan participant ticket QR codes.
              </Text>
              <Button
                label="Allow camera"
                icon="camera-outline"
                onPress={() => void requestPermission()}
                fullWidth
              />
            </Card>
          )}
          </View>

          <View style={[styles.scannerSide, scannerWide && styles.scannerSideWide]}>
          {result ? (
            <Card
              style={[
                styles.resultCard,
                { backgroundColor: result.type === 'success' ? colors.okWash : colors.badWash },
              ]}
            >
              <View style={styles.resultTop}>
                <View
                  style={[
                    styles.resultIcon,
                    { backgroundColor: result.type === 'success' ? colors.brand : colors.badInk },
                  ]}
                >
                  <Ionicons
                    name={result.type === 'success' ? 'checkmark' : 'close'}
                    size={20}
                    color="#FFFFFF"
                  />
                </View>
                <View style={styles.resultText}>
                  <Text style={styles.resultTitle}>
                    {result.participantName ?? result.title}
                  </Text>
                  <Text style={styles.resultSub}>
                    {result.participantName
                      ? `${result.title} · ${result.message}`
                      : result.message}
                  </Text>
                </View>
                <Pressable onPress={() => setResult(null)} style={styles.dismissButton}>
                  <Ionicons name="close" size={18} color={colors.ink3} />
                </Pressable>
              </View>
            </Card>
          ) : null}

          <Card style={styles.manualCard}>
            <Text style={styles.manualTitle}>Manual token entry</Text>
            <Text style={styles.manualSub}>
              Use when the camera is unavailable. Paste the ticket token from the participant.
            </Text>
            <TextField
              placeholder="Paste ticket token"
              icon="key-outline"
              value={manualToken}
              onChangeText={setManualToken}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => void checkIn(manualToken, 'manual')}
            />
            <Button
              label={processing ? 'Checking…' : 'Check in with token'}
              icon="checkmark-circle-outline"
              loading={processing}
              disabled={processing || !manualToken.trim()}
              fullWidth
              onPress={() => void checkIn(manualToken, 'manual')}
            />
          </Card>
          </View>
        </View>
      )}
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
  scannerLayout: { gap: spacing.lg },
  scannerLayoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  scannerLayoutColumn: { flexDirection: 'column', alignItems: 'stretch' },
  scannerPrimary: { flex: 1.25, minWidth: 0 },
  scannerSide: { gap: spacing.lg },
  scannerSideWide: { flex: 1, minWidth: 0 },
  cameraWrap: {
    height: 300,
    borderRadius: radii.xl,
    overflow: 'hidden',
    backgroundColor: '#08130D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraWrapWide: { height: 380 },
  cameraWrapFlex: { height: 270 },
  camera: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  scanFrame: {
    width: 200,
    height: 200,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderColor: '#6FF2A6',
    borderWidth: 3,
  },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 10 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 10 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 10 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 10 },
  cameraPill: {
    position: 'absolute',
    bottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(4, 12, 8, 0.6)',
  },
  cameraPillText: { fontSize: 11, fontWeight: '600', color: '#FFFFFF' },
  permissionCard: { alignItems: 'center', gap: spacing.sm },
  permissionIcon: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '700', color: colors.ink },
  permissionText: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink3, textAlign: 'center' },
  resultCard: { gap: spacing.sm },
  resultTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  resultIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultText: { flex: 1, minWidth: 0, gap: 2 },
  resultTitle: { fontFamily: fonts.bold, fontSize: 14.5, fontWeight: '700', color: colors.ink },
  resultSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink2 },
  dismissButton: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  manualCard: { gap: spacing.sm },
  manualTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  manualSub: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
});
