import { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { GlassModal } from './GlassModal';
import { PressableScale } from './PressableScale';
import { TextField } from './TextField';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';

interface DateTimeFieldProps {
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  error?: string;
  required?: boolean;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const HOURS = Array.from({ length: 24 }, (_, index) => index);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const ITEM_HEIGHT = 44;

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

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

interface CalendarCell {
  date: Date;
  inMonth: boolean;
}

function buildMonthCells(month: Date): CalendarCell[] {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const first = new Date(year, monthIndex, 1);
  const start = new Date(year, monthIndex, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return { date, inMonth: date.getMonth() === monthIndex };
  });
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  return `${hour % 12 || 12}:00 ${suffix}`;
}

function formatMinute(minute: number): string {
  return `:${pad(minute)}`;
}

export function DateTimeField({
  label,
  value,
  onChange,
  error,
  required = false,
}: DateTimeFieldProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'date' | 'time'>('date');
  const [draft, setDraft] = useState<Date>(() => value ?? new Date());
  const [calendarMonth, setCalendarMonth] = useState<Date>(() =>
    startOfMonth(value ?? new Date()),
  );
  const [webText, setWebText] = useState(() => toInputValue(value));
  const [webError, setWebError] = useState<string | null>(null);

  const cells = useMemo(() => buildMonthCells(calendarMonth), [calendarMonth]);
  const rows = useMemo(() => {
    const result: CalendarCell[][] = [];
    for (let index = 0; index < cells.length; index += 7) {
      result.push(cells.slice(index, index + 7));
    }
    return result;
  }, [cells]);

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

  const openPicker = () => {
    const base = value ?? new Date();
    setDraft(new Date(base));
    setCalendarMonth(startOfMonth(base));
    setMode('date');
    setOpen(true);
  };

  const moveMonth = (delta: number) => {
    setCalendarMonth(
      (current) => new Date(current.getFullYear(), current.getMonth() + delta, 1),
    );
  };

  const selectDate = (date: Date) => {
    setDraft((current) => {
      const next = new Date(current);
      next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
      return next;
    });
  };

  const selectHour = (hour: number) => {
    setDraft((current) => {
      const next = new Date(current);
      next.setHours(hour, current.getMinutes(), 0, 0);
      return next;
    });
  };

  const selectMinute = (minute: number) => {
    setDraft((current) => {
      const next = new Date(current);
      next.setHours(current.getHours(), minute, 0, 0);
      return next;
    });
  };

  const apply = () => {
    onChange(draft);
    setOpen(false);
  };

  const today = new Date();

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <PressableScale
        pressedScale={0.985}
        onPress={openPicker}
        style={[styles.trigger, error ? styles.triggerError : null]}
        accessibilityRole="button"
        accessibilityLabel={`Choose ${label}`}
      >
        <View style={styles.triggerIcon}>
          <Ionicons name="calendar-outline" size={17} color={colors.brandStrong} />
        </View>
        <Text style={[styles.valueText, !value && styles.placeholder]}>
          {value ? formatDateTime(value) : 'Select date & time'}
        </Text>
        <View style={styles.changePill}>
          <Text style={styles.changeText}>Change</Text>
        </View>
      </PressableScale>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <GlassModal
        visible={open}
        onClose={() => setOpen(false)}
        variant="sheet"
        closeOnBackdrop
      >
        <View style={styles.modalHeader}>
          <View style={styles.modalIcon}>
            <Ionicons name="calendar-outline" size={20} color={colors.brandStrong} />
          </View>
          <View style={styles.modalHeaderCopy}>
            <Text style={styles.modalTitle}>{label}</Text>
            <Text style={styles.modalSub}>Pick a date and time</Text>
          </View>
          <PressableScale
            pressedScale={0.9}
            onPress={() => setOpen(false)}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={19} color={colors.ink2} />
          </PressableScale>
        </View>

        <View style={styles.preview}>
          <View style={styles.previewCopy}>
            <Text style={styles.previewLabel}>SELECTED</Text>
            <Text style={styles.previewValue}>{formatDateTime(draft)}</Text>
          </View>
          <View style={styles.previewTime}>
            <Ionicons name="time-outline" size={14} color={colors.brandStrong} />
            <Text style={styles.previewTimeText}>
              {pad(draft.getHours())}:{pad(draft.getMinutes())}
            </Text>
          </View>
        </View>

        <View style={styles.segment}>
          {(['date', 'time'] as const).map((option) => {
            const active = mode === option;
            return (
              <PressableScale
                key={option}
                pressedScale={0.96}
                onPress={() => setMode(option)}
                style={[styles.segmentButton, active && styles.segmentButtonActive]}
              >
                <Ionicons
                  name={option === 'date' ? 'calendar-outline' : 'time-outline'}
                  size={15}
                  color={active ? '#FFFFFF' : colors.ink3}
                />
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {option === 'date' ? 'Date' : 'Time'}
                </Text>
              </PressableScale>
            );
          })}
        </View>

        {mode === 'date' ? (
          <View style={styles.calendar}>
            <View style={styles.calendarHeader}>
              <PressableScale
                pressedScale={0.9}
                onPress={() => moveMonth(-1)}
                style={styles.monthButton}
                accessibilityLabel="Previous month"
              >
                <Ionicons name="chevron-back" size={18} color={colors.ink} />
              </PressableScale>
              <Text style={styles.monthTitle}>
                {MONTHS[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
              </Text>
              <PressableScale
                pressedScale={0.9}
                onPress={() => moveMonth(1)}
                style={styles.monthButton}
                accessibilityLabel="Next month"
              >
                <Ionicons name="chevron-forward" size={18} color={colors.ink} />
              </PressableScale>
            </View>
            <View style={styles.weekRow}>
              {WEEKDAYS.map((day, index) => (
                <Text key={`${day}-${index}`} style={styles.weekday}>
                  {day}
                </Text>
              ))}
            </View>
            {rows.map((row, rowIndex) => (
              <View key={rowIndex} style={styles.dayRow}>
                {row.map((cell) => {
                  const selected = isSameDay(cell.date, draft);
                  const isToday = isSameDay(cell.date, today);
                  return (
                    <View key={cell.date.toISOString()} style={styles.dayCell}>
                      <Pressable
                        onPress={() => selectDate(cell.date)}
                        style={[
                          styles.dayButton,
                          isToday && !selected && styles.dayButtonToday,
                          selected && styles.dayButtonSelected,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={cell.date.toDateString()}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            !cell.inMonth && styles.dayTextMuted,
                            selected && styles.dayTextSelected,
                          ]}
                        >
                          {cell.date.getDate()}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.timeWrap}>
            <View style={styles.timeColumn}>
              <Text style={styles.timeColumnLabel}>Hour</Text>
              <FlatList
                data={HOURS}
                keyExtractor={(item) => `h-${item}`}
                showsVerticalScrollIndicator={false}
                initialScrollIndex={Math.max(0, draft.getHours() - 2)}
                getItemLayout={(_, index) => ({
                  length: ITEM_HEIGHT,
                  offset: ITEM_HEIGHT * index,
                  index,
                })}
                style={styles.timeList}
                renderItem={({ item }) => {
                  const selected = item === draft.getHours();
                  return (
                    <Pressable
                      onPress={() => selectHour(item)}
                      style={[styles.timeItem, selected && styles.timeItemSelected]}
                    >
                      <Text
                        style={[styles.timeItemText, selected && styles.timeItemTextSelected]}
                      >
                        {formatHour(item)}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
            <View style={styles.timeColumn}>
              <Text style={styles.timeColumnLabel}>Minute</Text>
              <FlatList
                data={MINUTES}
                keyExtractor={(item) => `m-${item}`}
                showsVerticalScrollIndicator={false}
                initialScrollIndex={Math.max(0, draft.getMinutes() - 2)}
                getItemLayout={(_, index) => ({
                  length: ITEM_HEIGHT,
                  offset: ITEM_HEIGHT * index,
                  index,
                })}
                style={styles.timeList}
                renderItem={({ item }) => {
                  const selected = item === draft.getMinutes();
                  return (
                    <Pressable
                      onPress={() => selectMinute(item)}
                      style={[styles.timeItem, selected && styles.timeItemSelected]}
                    >
                      <Text
                        style={[styles.timeItemText, selected && styles.timeItemTextSelected]}
                      >
                        {formatMinute(item)}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          </View>
        )}

        <View style={styles.actions}>
          <Button
            label="Cancel"
            variant="secondary"
            onPress={() => setOpen(false)}
            style={styles.actionButton}
          />
          <Button
            label="Apply"
            onPress={apply}
            icon="checkmark-outline"
            style={styles.actionButton}
          />
        </View>
      </GlassModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  required: { color: colors.accentStrong },
  trigger: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
  },
  triggerError: { borderColor: colors.badInk },
  triggerIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  valueText: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.ink },
  placeholder: { color: colors.ink4, fontWeight: '400' },
  changePill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
  },
  changeText: { fontSize: 10.5, fontWeight: '800', color: colors.brandStrong },
  error: { fontSize: 11.5, color: colors.badInk },

  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  modalIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  modalHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: colors.ink,
  },
  modalSub: { fontSize: 11.5, color: colors.ink3 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  previewCopy: { flex: 1, minWidth: 0, gap: 2 },
  previewLabel: {
    fontFamily: fonts.bold,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: colors.brandStrong,
  },
  previewValue: { fontSize: 13, fontWeight: '700', color: colors.ink },
  previewTime: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  previewTimeText: { fontSize: 11.5, fontWeight: '800', color: colors.brandStrong },
  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: radii.lg,
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
  },
  segmentButton: {
    flex: 1,
    height: 38,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentButtonActive: { backgroundColor: colors.brandInk },
  segmentText: { fontSize: 12, fontWeight: '700', color: colors.ink3 },
  segmentTextActive: { color: '#FFFFFF' },
  calendar: {
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    gap: 4,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  monthButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  monthTitle: { fontSize: 13, fontWeight: '800', color: colors.ink },
  weekRow: { flexDirection: 'row', marginBottom: 2 },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.ink4,
  },
  dayRow: { flexDirection: 'row' },
  dayCell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  dayButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayButtonToday: {
    borderWidth: 1,
    borderColor: colors.brand,
  },
  dayButtonSelected: { backgroundColor: colors.brandInk },
  dayText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  dayTextMuted: { color: colors.ink4, opacity: 0.5 },
  dayTextSelected: { color: '#FFFFFF', fontWeight: '800' },
  timeWrap: { flexDirection: 'row', gap: spacing.sm },
  timeColumn: {
    flex: 1,
    padding: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    gap: 4,
  },
  timeColumnLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.ink3,
    paddingHorizontal: 6,
  },
  timeList: { height: ITEM_HEIGHT * 4.4 },
  timeItem: {
    height: ITEM_HEIGHT,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeItemSelected: {
    backgroundColor: colors.brandInk,
  },
  timeItemText: { fontSize: 12.5, fontWeight: '600', color: colors.ink2 },
  timeItemTextSelected: { color: '#FFFFFF', fontWeight: '800' },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  actionButton: { flex: 1 },
});
