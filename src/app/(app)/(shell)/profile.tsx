import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PressableScale } from '@/components/ui/PressableScale';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { API_BASE_URL, API_URL_CONFIGURED } from '@/config/env';
import { getCurrentPushToken } from '@/notifications/push';
import { brandGradient, colors, fonts, glass, radii, spacing } from '@/theme';
import { initials, titleCase } from '@/lib/format';

const LOGO = require('@/assets/images/logo.png');

export default function ProfileScreen() {
  const { me, signOut, refreshMe, canAny } = useAuth();
  const confirm = useConfirm();
  const router = useRouter();
  const toast = useToast();
  const pushRegistered = Boolean(getCurrentPushToken());
  const canViewAttendance = canAny([
    'registration:read_self',
    'registration:create_self',
    'payment:submit_self',
  ]);

  const confirmSignOut = async () => {
    const confirmed = await confirm({
      title: 'Sign out',
      message: 'Sign out of KYAU Events on this device?',
      confirmLabel: 'Sign out',
      cancelLabel: 'Cancel',
      danger: true,
      icon: 'log-out-outline',
    });
    if (confirmed) await signOut();
  };

  const refresh = async () => {
    try {
      await refreshMe();
      toast.ok('Profile refreshed.');
    } catch {
      toast.error('Could not refresh profile.');
    }
  };

  if (!me) return null;

  const roles = me.roles?.map((role) => titleCase(role.name)).join(' · ') || 'Member';

  return (
    <Screen withTabBar refreshing={false} onRefresh={() => void refresh()}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Profile</Text>
        <Text style={styles.pageSub}>Your campus event profile</Text>
      </View>

      <LinearGradient
        colors={brandGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.profileCard}
      >
        <Image source={LOGO} style={styles.watermark} resizeMode="contain" />
        <View style={styles.profileTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(me.fullName)}</Text>
          </View>
          <View style={styles.profileIdentity}>
            <Text style={styles.name}>{me.fullName}</Text>
            <Text style={styles.email} numberOfLines={1}>
              {me.email}
            </Text>
            <View style={styles.roleRow}>
              <Badge label={roles} tone="brand" dot={false} style={styles.roleBadge} />
            </View>
          </View>
        </View>
        <View style={styles.profileMetaGrid}>
          <View style={styles.profileMetaItem}>
            <Text style={styles.metaLabel}>Student ID</Text>
            <Text style={styles.metaValue}>{me.studentId ?? '—'}</Text>
          </View>
          <View style={styles.profileMetaItem}>
            <Text style={styles.metaLabel}>Department</Text>
            <Text style={styles.metaValue}>
              {me.department ? `${me.department.code} · ${me.department.name}` : '—'}
            </Text>
          </View>
          <View style={styles.profileMetaItem}>
            <Text style={styles.metaLabel}>Contact</Text>
            <Text style={styles.metaValue}>{me.phone ?? '—'}</Text>
          </View>
          <View style={styles.profileMetaItem}>
            <Text style={styles.metaLabel}>Account status</Text>
            <Text style={styles.metaValue}>{titleCase(me.status ?? 'ACTIVE')}</Text>
          </View>
        </View>
      </LinearGradient>

      <Card style={styles.menuCard}>
        <View style={styles.menuRow}>
          <View style={styles.menuIcon}>
            <Ionicons name="notifications-outline" size={18} color={colors.brandStrong} />
          </View>
          <View style={styles.menuBody}>
            <Text style={styles.menuTitle}>Push notifications</Text>
            <Text style={styles.menuSub}>
              {pushRegistered
                ? 'This device is registered for Expo push alerts.'
                : 'Register from an installed build to receive push alerts.'}
            </Text>
          </View>
          <Badge
            label={pushRegistered ? 'Connected' : 'Not connected'}
            tone={pushRegistered ? 'ok' : 'quiet'}
          />
        </View>
      </Card>

      <Card style={styles.menuCard} padded={false}>
        <PressableScale
          pressedScale={0.985}
          style={styles.actionRow}
          onPress={() => router.push('/my-roles' as never)}
        >
          <View style={styles.menuIcon}>
            <Ionicons name="id-card-outline" size={18} color={colors.brandStrong} />
          </View>
          <View style={styles.menuBody}>
            <Text style={styles.menuTitle}>My event roles</Text>
            <Text style={styles.menuSub}>Assigned duties and event tools.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.ink4} />
        </PressableScale>
        <View style={styles.divider} />
        {canViewAttendance ? (
          <>
            <PressableScale pressedScale={0.985} style={styles.actionRow} onPress={() => router.push('/attendance')}>
              <View style={styles.menuIcon}>
                <Ionicons name="checkmark-done-outline" size={18} color={colors.brandStrong} />
              </View>
              <View style={styles.menuBody}>
                <Text style={styles.menuTitle}>Attendance history</Text>
                <Text style={styles.menuSub}>Events you checked in to.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.ink4} />
            </PressableScale>
            <View style={styles.divider} />
          </>
        ) : null}
        <PressableScale pressedScale={0.985} style={styles.actionRow} onPress={() => void refresh()}>
          <View style={styles.menuIcon}>
            <Ionicons name="refresh-outline" size={18} color={colors.brandStrong} />
          </View>
          <View style={styles.menuBody}>
            <Text style={styles.menuTitle}>Refresh profile & permissions</Text>
            <Text style={styles.menuSub}>Re-read your roles and scopes from the server.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.ink4} />
        </PressableScale>
        <View style={styles.divider} />
        <View style={styles.actionRow}>
          <View style={styles.menuIcon}>
            <Ionicons name="server-outline" size={18} color={colors.brandStrong} />
          </View>
          <View style={styles.menuBody}>
            <Text style={styles.menuTitle}>API connection</Text>
            <Text style={styles.menuSub} numberOfLines={2}>
              {API_BASE_URL}
              {!API_URL_CONFIGURED ? ' (dev default)' : ''}
            </Text>
          </View>
          <Ionicons
            name="checkmark-circle"
            size={18}
            color={colors.brandStrong}
          />
        </View>
      </Card>

      <Button
        label="Sign out"
        variant="danger"
        icon="log-out-outline"
        fullWidth
        onPress={() => void confirmSignOut()}
      />
      <Text style={styles.version}>KYAU Events Mobile</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: { gap: 2, paddingLeft: 48 },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  pageSub: { fontSize: 12, color: colors.ink3 },
  profileCard: {
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: glass.darkBorder,
    padding: spacing.lg,
    overflow: 'hidden',
    gap: spacing.lg,
  },
  watermark: {
    position: 'absolute',
    right: -24,
    top: -26,
    width: 190,
    height: 190,
    opacity: 0.1,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 17,
    fontWeight: '800',
    color: colors.brandInk,
  },
  profileIdentity: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  email: { fontSize: 11.5, color: 'rgba(255,255,255,0.72)' },
  roleRow: { flexDirection: 'row', marginTop: 4 },
  roleBadge: { backgroundColor: 'rgba(255,255,255,0.16)' },
  profileMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  profileMetaItem: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 2,
  },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.62)',
  },
  metaValue: { fontSize: 11.5, fontWeight: '600', color: '#FFFFFF' },
  menuCard: { gap: 0 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBody: { flex: 1, minWidth: 0, gap: 2 },
  menuTitle: { fontSize: 13, fontWeight: '700', color: colors.ink },
  menuSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginHorizontal: spacing.lg },
  version: {
    textAlign: 'center',
    fontSize: 10.5,
    color: colors.ink4,
  },
});
