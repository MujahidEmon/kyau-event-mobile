import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { certificatesApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fonts, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';

export default function VerifyCertificateScreen() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  const verify = async () => {
    if (loading) return;
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Enter the verification code printed on the certificate.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await certificatesApi.verify(trimmed);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(describeError(err, 'Could not verify that certificate code.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Verify certificate</Text>
        </View>
      </View>

      <Card style={styles.card}>
        <View style={styles.heroIcon}>
          <Ionicons name="shield-checkmark-outline" size={24} color={colors.brandStrong} />
        </View>
        <Text style={styles.heroTitle}>Public certificate verification</Text>
        <Text style={styles.heroText}>
          Enter the verification code printed on the certificate or encoded in its QR link.
        </Text>
        <TextField
          label="Verification code *"
          value={code}
          onChangeText={(text) => {
            setCode(text);
            if (error) setError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="e.g. 8f3c2a..."
          icon="key-outline"
          returnKeyType="search"
          onSubmitEditing={() => void verify()}
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label={loading ? 'Verifying…' : 'Verify certificate'}
          icon="shield-checkmark-outline"
          loading={loading}
          disabled={loading}
          fullWidth
          onPress={() => void verify()}
        />
      </Card>

      {result ? (
        <Card tone={result.valid ? 'brand' : 'surface2'} style={styles.card}>
          <View style={styles.resultHeader}>
            <View
              style={[
                styles.resultIcon,
                { backgroundColor: result.valid ? colors.okWash : colors.badWash },
              ]}
            >
              <Ionicons
                name={result.valid ? 'checkmark-circle-outline' : 'close-circle-outline'}
                size={24}
                color={result.valid ? colors.okInk : colors.badInk}
              />
            </View>
            <View style={styles.resultCopy}>
              <Text style={styles.resultTitle}>
                {result.valid ? 'Certificate is valid' : 'Certificate is not valid'}
              </Text>
              <Badge
                label={titleCase(result.status ?? (result.valid ? 'ACTIVE' : 'REVOKED'))}
                tone={statusTone(result.status ?? (result.valid ? 'ACTIVE' : 'REVOKED'))}
              />
            </View>
          </View>
          <View style={styles.rows}>
            <Row label="Certificate number" value={result.certificateNumber ?? '—'} />
            <Row label="Recipient" value={result.recipientName ?? '—'} />
            <Row label="Event" value={result.eventTitle ?? '—'} />
            <Row label="Issued" value={result.issuedAt ? formatDateTime(result.issuedAt) : '—'} />
            {result.revokedAt ? (
              <Row label="Revoked" value={formatDateTime(result.revokedAt)} last />
            ) : null}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

function Row({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  card: { gap: spacing.md },
  heroIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  heroTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  heroText: { fontSize: 12.5, lineHeight: 19, color: colors.ink3, textAlign: 'center' },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  resultIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultCopy: { flex: 1, minWidth: 0, gap: 5, alignItems: 'flex-start' },
  resultTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  rows: { gap: 0 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowLabel: { fontSize: 12, color: colors.ink3 },
  rowValue: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink, textAlign: 'right' },
});
