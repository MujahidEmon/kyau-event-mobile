import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from './Button';
import { TextField } from './TextField';
import { colors, fonts, glass, radii, spacing } from '@/theme';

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
  if (!props.visible) return null;
  return <ReasonModalContent {...props} />;
}

function ReasonModalContent({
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

  const submit = () => {
    const trimmed = reason.trim();
    if (trimmed.length < minLength) {
      setError(`Please enter at least ${minLength} characters.`);
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.scrim} onPress={onCancel} />
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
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
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(8, 17, 13, 0.58)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: glass.surfaceStrong,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: glass.border,
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
  },
  description: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink3 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  actionButton: { flex: 1 },
});
