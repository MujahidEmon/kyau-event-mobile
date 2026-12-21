import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/auth/context';
import { describeError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { GlassBackdrop } from '@/components/ui/GlassBackdrop';
import { TextField } from '@/components/ui/TextField';
import { LoadingState } from '@/components/ui/States';
import { API_BASE_URL, API_URL_CONFIGURED } from '@/config/env';
import { colors, fonts, radii, spacing } from '@/theme';

const LOGO = require('@/assets/images/logo.png');

export default function LoginScreen() {
  const { status, signIn, reconnect, bootError } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'authenticated') {
    return <Redirect href="/" />;
  }

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.loadingRoot}>
        <LoadingState label="Checking your session…" />
      </SafeAreaView>
    );
  }

  if (status === 'unavailable') {
    return (
      <SafeAreaView style={styles.loadingRoot}>
        <View style={styles.unavailable}>
          <View style={styles.errorIcon}>
            <Ionicons name="cloud-offline-outline" size={28} color={colors.badInk} />
          </View>
          <Text style={styles.unavailableTitle}>Cannot reach the server</Text>
          <Text style={styles.unavailableText}>
            {bootError ?? 'Check your connection and try again.'}
          </Text>
          <Button label="Retry connection" onPress={() => void reconnect()} icon="refresh" />
        </View>
      </SafeAreaView>
    );
  }

  const submit = async () => {
    if (submitting) return;
    if (!identifier.trim() || !password) {
      setError('Enter your email/student ID and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await signIn(identifier.trim(), password);
    } catch (err) {
      setError(describeError(err, 'Sign in failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <GlassBackdrop />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient
            colors={['#042512', '#083F20', '#0B6C34', '#0F8943']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={styles.heroOrb} />
            <View style={styles.brandRow}>
              <View style={styles.logoTile}>
                <Image source={LOGO} style={styles.logo} resizeMode="contain" />
              </View>
              <View>
                <Text style={styles.brandName}>KYAU Events</Text>
                <Text style={styles.brandSub}>Khwaja Yunus Ali University</Text>
              </View>
            </View>
            <Text style={styles.heroTitle}>Every campus event,{'\n'}one place.</Text>
            <Text style={styles.heroCopy}>
              Register for events, track manual payments, present your ticket QR and manage
              duties — all from your phone.
            </Text>
          </LinearGradient>

          <Card style={styles.formCard}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>Sign in</Text>
              <Text style={styles.formSub}>Use your university email or student ID.</Text>
            </View>

          <View style={styles.fields}>
            <TextField
              label="Email or student ID"
              placeholder="you@kyau.edu.bd or DEV-2021001"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              icon="person-outline"
              value={identifier}
              onChangeText={setIdentifier}
              returnKeyType="next"
            />
            <TextField
              label="Password"
              placeholder="Your password"
              secureTextEntry
              textContentType="password"
              icon="lock-closed-outline"
              value={password}
              onChangeText={setPassword}
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
            />
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color={colors.badInk} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Button
            label={submitting ? 'Signing in…' : 'Sign in'}
            onPress={() => void submit()}
            loading={submitting}
            fullWidth
            icon="log-in-outline"
          />

          <View style={styles.footerNote}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.ink3} />
            <Text style={styles.footerText}>Accounts are provisioned by the university.</Text>
          </View>

          {__DEV__ && !API_URL_CONFIGURED ? (
            <Pressable style={styles.devNote} onPress={() => void reconnect()}>
              <Text style={styles.devNoteText}>
                Dev API: {API_BASE_URL} — set EXPO_PUBLIC_API_URL for your device.
              </Text>
            </Pressable>
          ) : null}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  loadingRoot: {
    flex: 1,
    backgroundColor: colors.canvas,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  unavailable: { alignItems: 'center', gap: spacing.md },
  errorIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.badWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unavailableTitle: {
    fontFamily: fonts.bold,
    fontSize: 20,
    fontWeight: '700',
    color: colors.ink,
  },
  unavailableText: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.ink3,
    textAlign: 'center',
    maxWidth: 300,
    marginBottom: spacing.sm,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  hero: {
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: spacing.xl,
    paddingTop: spacing.xxl,
    overflow: 'hidden',
    gap: spacing.md,
  },
  heroOrb: {
    position: 'absolute',
    right: -50,
    top: -70,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(243, 116, 44, 0.22)',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logoTile: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 36, height: 36 },
  brandName: {
    fontFamily: fonts.bold,
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  brandSub: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.66)',
    marginTop: 2,
  },
  heroTitle: {
    fontFamily: fonts.bold,
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: '#FFFFFF',
    marginTop: spacing.sm,
  },
  heroCopy: {
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.74)',
    maxWidth: 320,
  },
  formCard: { gap: spacing.lg, marginTop: -28 },
  formHeader: { gap: 3 },
  formTitle: {
    fontFamily: fonts.bold,
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  formSub: { fontSize: 12.5, color: colors.ink3 },
  fields: { gap: spacing.md },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerText: { fontSize: 11.5, color: colors.ink3 },
  devNote: {
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
    padding: spacing.md,
  },
  devNoteText: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.ink3,
    textAlign: 'center',
  },
});
