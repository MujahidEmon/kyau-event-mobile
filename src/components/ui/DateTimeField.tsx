import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { TextField } from './TextField';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';

interface DateTimeFieldProps {
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  error?: string;
  required?: boolean;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function toInputValue(date: Date | null): string {
  if (!date) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseInputValue(value: string): Date | null {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, y, m, d, h, min] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(h), Number(min), 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function DateTimeField({
  label,
  value,
  onChange,
  error,
  required = false,
}: DateTimeFieldProps) {
  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  const [webText, setWebText] = useState(() => toInputValue(value));
  const [webError, setWebError] = useState<string | null>(null);

  if (Platform.OS === 'web') {
    return (
      <TextField
        label={`${label}${required ? ' *' : ''}`}
        placeholder="YYYY-MM-DD HH:mm"
        value={webText}
        onChangeText={setWebText}
        onBlur={() => {
          const parsed = parseInputValue(webText);
          if (parsed) {
            setWebError(null);
            onChange(parsed);
          } else {
            setWebError('Use format YYYY-MM-DD HH:mm');
          }
        }}
        error={error ?? webError ?? undefined}
      />
    );
  }

  const current = value ?? new Date();

  const applyMode = (selected: Date, pickerMode: 'date' | 'time') => {
    const next = new Date(current);
    if (pickerMode === 'date') {
      next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    } else {
      next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }
    onChange(next);
  };

  const handleChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      const pickerMode = mode;
      setMode(null);
      if (event.type !== 'set' || !selected || !pickerMode) return;
      applyMode(selected, pickerMode);
      if (pickerMode === 'date') {
        // Continue to time selection after picking the date.
        setTimeout(() => setMode('time'), 120);
      }
      return;
    }
    if (selected && mode) applyMode(selected, mode);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <Pressable
        onPress={() => setMode('date')}
        style={[styles.trigger, error ? styles.triggerError : null]}
        accessibilityRole="button"
        accessibilityLabel={`Choose ${label}`}
      >
        <Ionicons name="calendar-outline" size={17} color={colors.ink3} />
        <Text style={[styles.valueText, !value && styles.placeholder]}>
          {value ? formatDateTime(value) : 'Select date & time'}
        </Text>
        <Text style={styles.changeText}>Change</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {Platform.OS === 'android' && mode ? (
        <DateTimePicker
          value={current}
          mode={mode}
          is24Hour={false}
          onChange={handleChange}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={Boolean(mode)}
          transparent
          animationType="slide"
          onRequestClose={() => setMode(null)}
        >
          <View style={styles.modalRoot}>
            <Pressable style={styles.modalScrim} onPress={() => setMode(null)} />
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{label}</Text>
                <Pressable onPress={() => setMode(null)} style={styles.closeButton}>
                  <Ionicons name="close" size={19} color={colors.ink2} />
                </Pressable>
              </View>
              <View style={styles.modeSeg}>
                <Pressable
                  onPress={() => setMode('date')}
                  style={[styles.modeButton, mode === 'date' && styles.modeButtonActive]}
                >
                  <Text style={[styles.modeText, mode === 'date' && styles.modeTextActive]}>
                    Date
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setMode('time')}
                  style={[styles.modeButton, mode === 'time' && styles.modeButtonActive]}
                >
                  <Text style={[styles.modeText, mode === 'time' && styles.modeTextActive]}>
                    Time
                  </Text>
                </Pressable>
              </View>
              {mode ? (
                <DateTimePicker
                  value={current}
                  mode={mode}
                  display="spinner"
                  onChange={handleChange}
                  style={styles.picker}
                />
              ) : null}
              <Button label="Done" fullWidth onPress={() => setMode(null)} />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  required: { color: colors.accentStrong },
  trigger: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
    shadowColor: colors.ink,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  triggerError: { borderColor: colors.badInk },
  valueText: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.ink },
  placeholder: { color: colors.ink4, fontWeight: '400' },
  changeText: { fontSize: 11, fontWeight: '700', color: colors.brandStrong },
  error: { fontSize: 11.5, color: colors.badInk },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalScrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8,17,13,0.5)' },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: colors.ink },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSeg: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radii.md,
    backgroundColor: colors.surface3,
    gap: 4,
  },
  modeButton: {
    flex: 1,
    height: 36,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeButtonActive: { backgroundColor: colors.surface },
  modeText: { fontSize: 12, fontWeight: '600', color: colors.ink3 },
  modeTextActive: { color: colors.ink, fontWeight: '700' },
  picker: { height: 190 },
});
