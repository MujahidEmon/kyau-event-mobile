import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { uploadMedia } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PressableScale } from '@/components/ui/PressableScale';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { GlassModal } from '@/components/ui/GlassModal';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { API_BASE_URL, API_URL_CONFIGURED } from '@/config/env';
import { getCurrentPushToken } from '@/notifications/push';
import { brandGradient, colors, fonts, glass, radii, spacing } from '@/theme';
import { titleCase } from '@/lib/format';
import { pickImageFile } from '@/lib/pickers';

const LOGO = require('@/assets/images/logo.png');

function ProfileMetaRow({
  label,
  value,
  muted = false,
  last = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.profileMetaRow, last && styles.profileMetaRowLast]}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={[styles.metaValue, muted && styles.metaValueMuted]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  onPress,
  right,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress?: () => void;
  right?: ReactNode;
  disabled?: boolean;
}) {
  const content = (
    <>
      <View style={styles.menuIcon}>
        <Ionicons name={icon} size={18} color={colors.brandStrong} />
      </View>
      <View style={styles.menuBody}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuSub} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {right ??
        (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.ink4} /> : null)}
    </>
  );

  if (!onPress) {
    return <View style={styles.actionRow}>{content}</View>;
  }

  return (
    <PressableScale
      pressedScale={0.985}
      style={[styles.actionRow, disabled && styles.actionRowDisabled]}
      onPress={onPress}
      disabled={disabled}
    >
      {content}
    </PressableScale>
  );
}

function ModalError({ message }: { message: string }) {
  return (
    <View style={styles.modalErrorBox}>
      <Ionicons name="alert-circle" size={15} color={colors.badInk} />
      <Text style={styles.modalErrorText}>{message}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const { me, signOut, refreshMe, canAny } = useAuth();
  const confirm = useConfirm();
  const router = useRouter();
  const toast = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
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
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshMe();
      toast.ok('Profile refreshed.');
    } catch {
      toast.error('Could not refresh profile.');
    } finally {
      setRefreshing(false);
    }
  };

  if (!me) return null;

  const roleEntries: { name: string; departmentId?: string | null }[] = me.roles?.length
    ? me.roles
    : [{ name: 'Member' }];
  const emailLabel = me.email || me.studentId || 'No email on file';
  const departmentLabel = me.department
    ? `${me.department.code} · ${me.department.name}`
    : 'Not assigned';

  return (
    <Screen withTabBar refreshing={refreshing} onRefresh={() => void refresh()}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Profile</Text>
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
            <UserAvatar
              fullName={me.fullName}
              mediaId={me.avatarMediaId}
              textStyle={styles.avatarText}
            />
          </View>
          <View style={styles.profileIdentity}>
            <Text style={styles.name} numberOfLines={2}>
              {me.fullName}
            </Text>
            <Text style={styles.email} numberOfLines={1}>
              {emailLabel}
            </Text>
            <View style={styles.roleRow}>
              {roleEntries.map((role, index) => (
                <View
                  key={`${role.name}-${role.departmentId ?? 'global'}-${index}`}
                  style={styles.roleChip}
                >
                  <Ionicons name="shield-checkmark-outline" size={11} color="#FFFFFF" />
                  <Text style={styles.roleChipText} numberOfLines={1}>
                    {titleCase(role.name)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.profileMetaList}>
          <ProfileMetaRow
            label="Student ID"
            value={me.studentId || 'Not set'}
            muted={!me.studentId}
          />
          <ProfileMetaRow
            label="Department"
            value={departmentLabel}
            muted={!me.department}
          />
          <ProfileMetaRow
            label="Contact"
            value={me.phone || 'Not set'}
            muted={!me.phone}
          />
          <ProfileMetaRow
            label="Account status"
            value={titleCase(me.status ?? 'ACTIVE')}
            last
          />
        </View>
      </LinearGradient>

      <View style={styles.group}>
        <Text style={styles.groupLabel}>NOTIFICATIONS</Text>
        <Card style={styles.notificationCard}>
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
              style={styles.notificationBadge}
            />
          </View>
        </Card>
      </View>

      <View style={styles.group}>
        <Text style={styles.groupLabel}>ACCOUNT SETTINGS</Text>
        <Card style={styles.menuCard} padded={false}>
          <ActionRow
            icon="person-outline"
            title="Edit profile"
            subtitle="Change your photo, name, email or contact number."
            onPress={() => setEditOpen(true)}
          />
          <View style={styles.divider} />
          <ActionRow
            icon="key-outline"
            title="Change password"
            subtitle="Signs out your other sessions after changing."
            onPress={() => setPasswordOpen(true)}
          />
          <View style={styles.divider} />
          <ActionRow
            icon="shield-checkmark-outline"
            title="Verify a certificate"
            subtitle="Check a certificate code from any account."
            onPress={() => router.push('/verify-certificate' as never)}
          />
          <View style={styles.divider} />
          <ActionRow
            icon="id-card-outline"
            title="My event roles"
            subtitle="Assigned duties and event tools."
            onPress={() => router.push('/my-roles' as never)}
          />
        </Card>
      </View>

      <View style={styles.group}>
        <Text style={styles.groupLabel}>ACTIVITY & APP</Text>
        <Card style={styles.menuCard} padded={false}>
          {canViewAttendance ? (
            <>
              <ActionRow
                icon="checkmark-done-outline"
                title="Attendance history"
                subtitle="Events you checked in to."
                onPress={() => router.push('/attendance')}
              />
              <View style={styles.divider} />
            </>
          ) : null}
          <ActionRow
            icon="refresh-outline"
            title="Refresh profile & permissions"
            subtitle="Re-read your roles and scopes from the server."
            onPress={() => void refresh()}
            disabled={refreshing}
            right={
              refreshing ? (
                <ActivityIndicator size="small" color={colors.brandStrong} />
              ) : undefined
            }
          />
          <View style={styles.divider} />
          <ActionRow
            icon="server-outline"
            title="API connection"
            subtitle={`${API_BASE_URL}${!API_URL_CONFIGURED ? ' (dev default)' : ''}`}
            right={<Ionicons name="checkmark-circle" size={18} color={colors.brandStrong} />}
          />
        </Card>
      </View>

      <Button
        label="Sign out"
        variant="danger"
        icon="log-out-outline"
        fullWidth
        onPress={() => void confirmSignOut()}
        style={styles.signOutButton}
      />
      <Text style={styles.version}>KYAU Events Mobile</Text>

      {editOpen ? (
        <EditProfileModal
          me={me}
          onClose={() => setEditOpen(false)}
          onSaved={async () => {
            await refreshMe().catch(() => {});
            setEditOpen(false);
          }}
        />
      ) : null}

      {passwordOpen ? (
        <ChangePasswordModal onClose={() => setPasswordOpen(false)} />
      ) : null}
    </Screen>
  );
}

function EditProfileModal({
  me,
  onClose,
  onSaved,
}: {
  me: NonNullable<ReturnType<typeof useAuth>['me']>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const toast = useToast();
  const [fullName, setFullName] = useState(me.fullName ?? '');
  const [email, setEmail] = useState(me.email ?? '');
  const [emailPassword, setEmailPassword] = useState('');
  const emailChanged = email.trim().toLowerCase() !== (me.email ?? '').toLowerCase();
  const [phone, setPhone] = useState(me.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarChoice, setAvatarChoice] = useState<{
    mediaId: string | null;
    uri: string | null;
  } | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarMediaId = avatarChoice ? avatarChoice.mediaId : (me.avatarMediaId ?? null);
  const busy = saving || avatarUploading;

  const pickAvatar = async () => {
    if (busy) return;
    setError(null);
    try {
      const file = await pickImageFile({ aspect: [1, 1] });
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setError('Choose an image file for your profile picture.');
        return;
      }
      if (file.size && file.size > 5 * 1024 * 1024) {
        setError('Profile picture must be 5 MB or smaller.');
        return;
      }
      setAvatarUploading(true);
      const media = await uploadMedia(file, 'PROFILE_PHOTO');
      setAvatarChoice({ mediaId: media.id, uri: file.uri });
      toast.ok('Photo ready. Save profile to apply it.');
    } catch (err) {
      setError(describeError(err, 'Could not upload your profile picture.'));
    } finally {
      setAvatarUploading(false);
    }
  };

  const removeAvatar = () => {
    if (busy) return;
    setError(null);
    setAvatarChoice({ mediaId: null, uri: null });
  };

  const save = async () => {
    if (busy) return;
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid university email address.');
      return;
    }
    if (emailChanged && !emailPassword) {
      setError('Enter your current password to change your email.');
      return;
    }
    if (phone.trim() && (phone.trim().length < 6 || phone.trim().length > 20)) {
      setError('Contact number must be between 6 and 20 characters.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await authApi.updateProfile({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        ...(emailChanged ? { currentPassword: emailPassword } : {}),
        phone: phone.trim() || null,
        ...(avatarChoice ? { avatarMediaId: avatarChoice.mediaId } : {}),
      });
      toast.ok('Profile updated.');
      await onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not update your profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!busy}>
      <View style={styles.modalHeader}>
        <View style={styles.menuIcon}>
          <Ionicons name="person-outline" size={19} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderCopy}>
          <Text style={styles.modalTitle}>Edit profile</Text>
          <Text style={styles.modalSub}>Update your photo and contact details.</Text>
        </View>
        <PressableScale
          pressedScale={0.9}
          onPress={onClose}
          disabled={busy}
          style={styles.modalClose}
        >
          <Ionicons name="close" size={18} color={colors.ink2} />
        </PressableScale>
      </View>
      <ScrollView
        style={styles.modalScroll}
        contentContainerStyle={styles.modalForm}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.editPhotoRow}>
          <View style={styles.editAvatar}>
            {avatarChoice?.uri ? (
              <Image
                source={{ uri: avatarChoice.uri }}
                style={styles.editAvatarImage}
                resizeMode="cover"
              />
            ) : (
              <UserAvatar
                fullName={me.fullName}
                mediaId={avatarMediaId}
                textStyle={styles.editAvatarText}
              />
            )}
            {avatarUploading ? (
              <View style={styles.editAvatarBusy}>
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            ) : null}
          </View>
          <View style={styles.editPhotoBody}>
            <Text style={styles.editPhotoTitle}>Profile picture</Text>
            <Text style={styles.editPhotoSub}>JPEG, PNG or WebP up to 5 MB.</Text>
            <View style={styles.editPhotoActions}>
              <Button
                label={avatarMediaId ? 'Change photo' : 'Add photo'}
                icon="images-outline"
                size="sm"
                disabled={busy}
                onPress={() => void pickAvatar()}
              />
              {avatarMediaId ? (
                <Button
                  label="Remove"
                  icon="trash-outline"
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  onPress={removeAvatar}
                />
              ) : null}
            </View>
          </View>
        </View>
        <TextField
          label="Full name *"
          value={fullName}
          onChangeText={setFullName}
          icon="person-outline"
        />
        <TextField
          label="University email *"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          icon="mail-outline"
        />
        {emailChanged ? (
          <TextField
            label="Current password *"
            value={emailPassword}
            onChangeText={setEmailPassword}
            secureTextEntry
            autoCapitalize="none"
            icon="lock-closed-outline"
            hint="Needed because your email is also your sign-in name."
          />
        ) : null}
        <TextField
          label="Contact number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="01XXXXXXXXX"
          icon="call-outline"
        />
        {error ? <ModalError message={error} /> : null}
        <Button
          label="Save profile"
          icon="checkmark-outline"
          loading={saving}
          disabled={busy}
          fullWidth
          onPress={() => void save()}
        />
      </ScrollView>
    </GlassModal>
  );
}

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const { signOut } = useAuth();
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (currentPassword.length < 8) {
      setError('Current password must be at least 8 characters.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('New password must differ from the current password.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      toast.ok('Password changed. Sign in again with your new password.');
      onClose();
      await signOut();
    } catch (err) {
      setError(describeError(err, 'Could not change your password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.menuIcon}>
          <Ionicons name="key-outline" size={19} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderCopy}>
          <Text style={styles.modalTitle}>Change password</Text>
          <Text style={styles.modalSub}>All other sessions will be signed out.</Text>
        </View>
        <PressableScale pressedScale={0.9} onPress={onClose} style={styles.modalClose}>
          <Ionicons name="close" size={18} color={colors.ink2} />
        </PressableScale>
      </View>
      <ScrollView
        style={styles.modalScroll}
        contentContainerStyle={styles.modalForm}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TextField
          label="Current password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          textContentType="password"
          icon="lock-closed-outline"
        />
        <TextField
          label="New password"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          textContentType="newPassword"
          hint="8–128 characters."
          icon="lock-closed-outline"
        />
        <TextField
          label="Repeat new password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          textContentType="newPassword"
          icon="lock-closed-outline"
        />
        {error ? <ModalError message={error} /> : null}
        <Button
          label="Change password"
          icon="checkmark-outline"
          loading={saving}
          disabled={saving}
          fullWidth
          onPress={() => void save()}
        />
      </ScrollView>
    </GlassModal>
  );
}

const styles = StyleSheet.create({
  pageHeader: { gap: 2 },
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
  pageSub: { fontSize: 12, lineHeight: 17, color: colors.ink3, marginTop: 1 },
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
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    color: colors.brandInk,
  },
  profileIdentity: { flex: 1, minWidth: 0, gap: 3 },
  name: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  email: { fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.78)' },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 24,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.32)',
  },
  roleChipText: {
    maxWidth: '92%',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
    color: '#FFFFFF',
  },
  profileMetaList: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
  },
  profileMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  profileMetaRowLast: { borderBottomWidth: 0 },
  metaLabel: {
    marginTop: 2,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.66)',
  },
  metaValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'right',
  },
  metaValueMuted: { color: 'rgba(255,255,255,0.5)', fontWeight: '600' },
  group: { gap: 8 },
  groupLabel: {
    paddingLeft: 2,
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: colors.brandStrong,
  },
  notificationCard: { gap: 0 },
  menuCard: { gap: 0 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  notificationBadge: { alignSelf: 'center' },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBody: { flex: 1, minWidth: 0, gap: 2 },
  menuTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
    color: colors.ink,
  },
  menuSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  actionRowDisabled: { opacity: 0.65 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    marginHorizontal: spacing.lg,
  },
  signOutButton: {
    backgroundColor: 'rgba(175,52,32,0.16)',
    borderColor: 'rgba(175,52,32,0.34)',
  },
  version: {
    textAlign: 'center',
    fontSize: 10.5,
    color: colors.ink4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  modalHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    color: colors.ink,
  },
  modalSub: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  modalScroll: { maxHeight: '72%' },
  modalForm: { gap: spacing.md, paddingBottom: spacing.sm },
  editPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  editAvatar: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: glass.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  editAvatarImage: { width: '100%', height: '100%' },
  editAvatarBusy: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8,35,20,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editAvatarText: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    color: colors.brandInk,
  },
  editPhotoBody: { flex: 1, minWidth: 0, gap: 3 },
  editPhotoTitle: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
    color: colors.ink,
  },
  editPhotoSub: { fontSize: 11, lineHeight: 15, color: colors.ink3 },
  editPhotoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  modalErrorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.badInk,
  },
});
