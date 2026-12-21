import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { GlassModal } from './GlassModal';
import { TextField } from './TextField';
import { colors, fonts, glass, spacing } from '@/theme';

interface ReasonModalProps {
  visible: boolean;
  title: string;
  description?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  minLength?: number;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export function ReasonModal(props: ReasonModalProps) {
  return <ReasonModalContent {...props} />;
}

function ReasonModalContent({
  visible,
  title,
  description,
  placeholder = 'Add a short reason…',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  minLength = 5,
  danger = false,
  loading = false,
  onCancel,
  onConfirm,
}: ReasonModalProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wasVisible, setWasVisible] = useState(visible);

  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setReason('');
      setError(null);
    }
  }

  const submit = () => {
    const trimmed = reason.trim();
    if (trimmed.length < minLength) {
      setError(`Please enter at least ${minLength} characters.`);
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <GlassModal visible={visible} onClose={onCancel} variant="center">
      <View style={styles.header}>
        <View style={[styles.iconWrap, danger ? styles.iconDanger : styles.iconBrand]}>
          <Ionicons
            name={danger ? 'alert-circle-outline' : 'chatbox-ellipses-outline'}
            size={23}
            color={danger ? colors.badInk : colors.brandStrong}
          />
        </View>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{title}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
        </View>
        <Pressable
          onPress={onCancel}
          style={styles.closeButton}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={18} color={colors.ink2} />
        </Pressable>
      </View>

      <TextField
        label="Reason"
        placeholder={placeholder}
        value={reason}
        onChangeText={(text) => {
          setReason(text);
          if (error) setError(null);
        }}
        multiline
        error={error ?? undefined}
        autoFocus
      />

      <View style={styles.actions}>
        <Button
          label={cancelLabel}
          variant="secondary"
          onPress={onCancel}
          disabled={loading}
          style={styles.actionButton}
        />
        <Button
          label={confirmLabel}
          variant={danger ? 'danger' : 'primary'}
          onPress={submit}
          loading={loading}
          style={styles.actionButton}
        />
      </View>
    </GlassModal>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: glass.border,
  },
  iconBrand: { backgroundColor: glass.brandTint, borderColor: glass.brandBorder },
  iconDanger: { backgroundColor: 'rgba(175,52,32,0.12)', borderColor: 'rgba(175,52,32,0.18)' },
  headerCopy: { flex: 1, minWidth: 0, gap: 4, paddingTop: 1 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: colors.ink,
  },
  description: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink3 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  actionButton: { flex: 1 },
});
