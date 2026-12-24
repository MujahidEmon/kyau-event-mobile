import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { authApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { GlassBackdrop } from '@/components/ui/GlassBackdrop';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const toast = useToast();
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (submitting) return;
    if (token.trim().length < 20) {
      setError('Paste the full reset token issued by an administrator.');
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
    setError(null);
    setSubmitting(true);
    try {
      await authApi.resetPassword(token.trim(), newPassword);
      toast.ok('Password updated. Sign in with your new password.');
      router.replace('/login' as never);
    } catch (err) {
      setError(describeError(err, 'Could not reset the password. The token may be expired.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <GlassBackdrop />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <Pressable
              onPress={() => router.back()}
              style={styles.backButton}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={20} color={colors.ink} />
            </Pressable>
            <Text style={styles.headerTitle}>Reset password</Text>
          </View>

          <Card style={styles.card}>
            <View style={styles.iconWrap}>
              <Ionicons name="key-outline" size={26} color={colors.brandStrong} />
            </View>
            <Text style={styles.title}>Complete your password reset</Text>
            <Text style={styles.subtitle}>
              Paste the one-time token issued by an administrator, then choose a new password
              of 8–128 characters.
            </Text>
            <TextField
              label="Reset token *"
              value={token}
              onChangeText={setToken}
              placeholder="Paste your reset token"
              autoCapitalize="none"
              autoCorrect={false}
              multiline
            />
            <TextField
              label="New password *"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              textContentType="newPassword"
            />
            <TextField
              label="Repeat new password *"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              textContentType="newPassword"
            />
            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={colors.badInk} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
            <Button
              label={submitting ? 'Resetting…' : 'Reset password'}
              icon="checkmark-circle-outline"
              loading={submitting}
              disabled={submitting}
              fullWidth
              onPress={() => void submit()}
            />
            <Button
              label="Back to sign in"
              variant="ghost"
              fullWidth
              onPress={() => router.replace('/login' as never)}
            />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  card: { gap: spacing.md },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 19,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  subtitle: { fontSize: 12.5, lineHeight: 19, color: colors.ink3, textAlign: 'center' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
});
