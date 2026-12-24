import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { uploadMedia } from '@/api/client';
import { describeError } from '@/api/errors';
import { Card } from '@/components/ui/Card';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { paymentMethodOptions } from '@/lib/payment';
import { pickImageFile } from '@/lib/pickers';
import type { UploadedFileRef } from '@/lib/registration-fields';
import type { PaymentConfigSummary } from '@/types/api';

export interface PaymentDraftState {
  method: string;
  reference: string;
  paymentInfo: string;
  proof: UploadedFileRef | null;
}

export interface PaymentFormErrors {
  method?: string;
  reference?: string;
  info?: string;
  proof?: string;
}

interface PaymentFormProps {
  config: PaymentConfigSummary;
  value: PaymentDraftState;
  onChange: (next: PaymentDraftState) => void;
  errors?: PaymentFormErrors;
  onUploadingChange?: (uploading: boolean) => void;
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  BKASH: 'bKash',
  NAGAD: 'Nagad',
  ROCKET: 'Rocket',
  OTHER_MFS: 'Other MFS',
  BANK: 'Bank transfer',
};
const METHOD_LABELS = PAYMENT_METHOD_LABELS;

export function PaymentForm({
  config,
  value,
  onChange,
  errors = {},
  onUploadingChange,
}: PaymentFormProps) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);

  const configuredMethods = (config.methods ?? []).filter((method) => method.isEnabled !== false);
  const methodOptions = paymentMethodOptions(config).map((method) => ({
    value: method,
    label: METHOD_LABELS[method] ?? method,
  }));

  const selectedAccount = configuredMethods.find((method) => method.method === value.method);

  const setUploadingState = (next: boolean) => {
    setUploading(next);
    onUploadingChange?.(next);
  };

  const chooseProof = async () => {
    try {
      const file = await pickImageFile();
      if (!file) return;
      setUploadingState(true);
      try {
        const media = await uploadMedia(file, 'PAYMENT_PROOF');
        onChange({ ...value, proof: { mediaId: media.id, name: file.name } });
        toast.ok('Payment proof uploaded.');
      } catch (error) {
        toast.error(describeError(error, 'Could not upload payment proof.'));
      } finally {
        setUploadingState(false);
      }
    } catch (error) {
      toast.error(describeError(error, 'Could not open the photo picker.'));
    }
  };

  return (
    <View style={styles.wrap}>
      <Card tone="brand" style={styles.instructionsCard}>
        <View style={styles.instructionsHeader}>
          <Ionicons name="wallet-outline" size={18} color={colors.brandStrong} />
          <Text style={styles.instructionsTitle}>Payment instructions</Text>
        </View>
        <Text style={styles.fee}>
          {formatCurrency(config.feeAmount, config.currency ?? 'BDT')}
        </Text>
        <Text style={styles.instructionsText}>
          {config.instructions?.trim() ||
            'Pay the registration fee using the organizer’s instructions, then enter your payment details below.'}
        </Text>
        {config.paymentDeadline ? (
          <View style={styles.deadlineRow}>
            <Ionicons name="time-outline" size={14} color={colors.accentStrong} />
            <Text style={styles.deadlineText}>
              Payment deadline: {formatDateTime(config.paymentDeadline)}
            </Text>
          </View>
        ) : null}
      </Card>

      <View style={styles.field}>
        <Text style={styles.label}>Payment method *</Text>
        <View style={styles.methods}>
          {methodOptions.map((option) => {
            const selected = value.method === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => onChange({ ...value, method: option.value })}
                style={[styles.methodChip, selected && styles.methodChipSelected]}
              >
                <Text style={[styles.methodText, selected && styles.methodTextSelected]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {errors.method ? <Text style={styles.error}>{errors.method}</Text> : null}
      </View>

      {selectedAccount?.receiverAccount || selectedAccount?.instructions ? (
        <Card tone="surface2" style={styles.accountCard}>
          {selectedAccount.receiverAccount ? (
            <View style={styles.accountRow}>
              <Text style={styles.accountLabel}>Send to</Text>
              <Text style={styles.accountValue}>{selectedAccount.receiverAccount}</Text>
            </View>
          ) : null}
          {selectedAccount.instructions ? (
            <Text style={styles.accountInstructions}>{selectedAccount.instructions}</Text>
          ) : null}
        </Card>
      ) : null}

      <TextField
        label="Transaction ID (TrxID)"
        required
        placeholder="e.g. 8N7A2BXYZ"
        value={value.reference}
        onChangeText={(text) => onChange({ ...value, reference: text })}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={80}
        error={errors.reference}
        hint="Copy it from your payment confirmation. Each transaction ID can be used only once."
      />

      <TextField
        label="Payment note (optional)"
        placeholder="Example: Sent from 017XXXXXXXX"
        value={value.paymentInfo}
        onChangeText={(text) => onChange({ ...value, paymentInfo: text })}
        multiline
        maxLength={1900}
        error={errors.info}
        hint="Add the sender number or anything else that helps the organizer match your payment."
      />

      <View style={styles.proofSection}>
        <Text style={styles.label}>
          Payment proof {config.proofRequired ? '(required)' : '(optional)'}
        </Text>
        {value.proof ? (
          <View style={styles.proofRow}>
            <View style={styles.proofIcon}>
              <Ionicons name="image-outline" size={17} color={colors.brandStrong} />
            </View>
            <View style={styles.proofInfo}>
              <Text style={styles.proofName} numberOfLines={1}>
                {value.proof.name}
              </Text>
              <Text style={styles.proofStatus}>Uploaded ✓</Text>
            </View>
            <Pressable
              onPress={() => onChange({ ...value, proof: null })}
              style={styles.proofRemove}
              accessibilityLabel="Remove payment proof"
            >
              <Ionicons name="close" size={17} color={colors.ink3} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => void chooseProof()}
            disabled={uploading}
            style={[styles.uploadRow, errors.proof ? styles.uploadError : null]}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={colors.brand} />
            ) : (
              <Ionicons name="cloud-upload-outline" size={19} color={colors.brandStrong} />
            )}
            <Text style={styles.uploadText}>
              {uploading ? 'Uploading payment proof…' : 'Choose payment proof image'}
            </Text>
          </Pressable>
        )}
        {errors.proof ? <Text style={styles.error}>{errors.proof}</Text> : null}
      </View>

      <View style={styles.note}>
        <Ionicons name="shield-checkmark-outline" size={16} color={colors.infoInk} />
        <Text style={styles.noteText}>
          Registration will be completed after your payment is verified by the organizer.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  instructionsCard: { gap: spacing.sm },
  instructionsHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  instructionsTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.brandInk,
  },
  fee: {
    fontFamily: fonts.bold,
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
  },
  instructionsText: { fontSize: 12.5, lineHeight: 19, color: colors.ink2 },
  deadlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deadlineText: { fontSize: 11.5, fontWeight: '600', color: colors.accentStrong },
  field: { gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  methodChip: {
    minHeight: 36,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodChipSelected: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  methodText: { fontSize: 12, fontWeight: '600', color: colors.ink2 },
  methodTextSelected: { color: '#FFFFFF' },
  accountCard: { gap: 4 },
  accountRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  accountLabel: { fontSize: 11.5, color: colors.ink3 },
  accountValue: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  accountInstructions: { fontSize: 11.5, lineHeight: 17, color: colors.ink3 },
  proofSection: { gap: 6 },
  proofRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  proofIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofInfo: { flex: 1, minWidth: 0, gap: 1 },
  proofName: { fontSize: 12.5, fontWeight: '600', color: colors.ink },
  proofStatus: { fontSize: 10.5, fontWeight: '700', color: colors.okInk },
  proofRemove: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line2,
  },
  uploadError: { borderColor: colors.badInk },
  uploadText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink2 },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.infoWashSolid,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  noteText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: colors.infoInk },
  error: { fontSize: 11.5, color: colors.badInk },
});
