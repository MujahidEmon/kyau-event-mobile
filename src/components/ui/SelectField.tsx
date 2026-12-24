import { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassModal } from './GlassModal';
import { PressableScale } from './PressableScale';
import { colors, fonts, radii, spacing } from '@/theme';

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface SelectFieldProps {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  searchable?: boolean;
  modalTitle?: string;
  required?: boolean;
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  error,
  hint,
  icon,
  disabled = false,
  searchable = false,
  modalTitle,
  required = false,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { height } = useWindowDimensions();
  const selected = options.find((option) => option.value === value) ?? null;

  const filtered = useMemo(() => {
    if (!searchable) return options;
    const needle = search.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) =>
      [option.label, option.hint].filter(Boolean).join(' ').toLowerCase().includes(needle),
    );
  }, [options, search, searchable]);

  const openSheet = () => {
    if (disabled) return;
    setSearch('');
    setOpen(true);
  };

  const choose = (option: SelectOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}
      <PressableScale
        pressedScale={0.988}
        onPress={openSheet}
        disabled={disabled}
        style={[
          styles.trigger,
          open && styles.triggerOpen,
          error ? styles.triggerError : null,
          disabled && styles.triggerDisabled,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${selected?.label ?? placeholder}` : undefined}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={disabled ? colors.ink4 : colors.brandStrong}
          />
        ) : null}
        <Text
          style={[
            styles.valueText,
            !selected && styles.placeholder,
            disabled && styles.valueDisabled,
          ]}
          numberOfLines={1}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons
          name={disabled ? 'lock-closed-outline' : 'chevron-down'}
          size={17}
          color={colors.ink4}
        />
      </PressableScale>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}

      <GlassModal visible={open} onClose={() => setOpen(false)} variant="sheet">
        <View style={styles.sheetHeader}>
          <View style={styles.sheetIcon}>
            <Ionicons name={icon ?? 'list-outline'} size={19} color={colors.brandStrong} />
          </View>
          <View style={styles.sheetHeaderCopy}>
            <Text style={styles.sheetTitle}>{modalTitle ?? label ?? 'Choose an option'}</Text>
            <Text style={styles.sheetSub}>
              {selected ? `Selected: ${selected.label}` : 'Pick one option'}
            </Text>
          </View>
          <PressableScale
            pressedScale={0.9}
            onPress={() => setOpen(false)}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={18} color={colors.ink2} />
          </PressableScale>
        </View>

        {searchable ? (
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={17} color={colors.ink3} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search options"
              placeholderTextColor={colors.ink4}
              style={styles.searchInput}
              autoCorrect={false}
              returnKeyType="search"
            />
            {search ? (
              <PressableScale
                pressedScale={0.88}
                onPress={() => setSearch('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={18} color={colors.ink4} />
              </PressableScale>
            ) : null}
          </View>
        ) : null}

        <ScrollView
          style={{ maxHeight: Math.max(240, height * 0.5) }}
          contentContainerStyle={styles.optionList}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {filtered.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={22} color={colors.ink3} />
              <Text style={styles.emptyText}>No matching options</Text>
            </View>
          ) : (
            filtered.map((option) => {
              const active = option.value === value;
              return (
                <PressableScale
                  key={option.value || '__empty__'}
                  pressedScale={0.985}
                  disabled={option.disabled}
                  onPress={() => choose(option)}
                  style={[
                    styles.option,
                    active && styles.optionActive,
                    option.disabled && styles.optionDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected: active, disabled: Boolean(option.disabled) }}
                >
                  <View style={styles.optionBody}>
                    <Text
                      style={[styles.optionLabel, active && styles.optionLabelActive]}
                      numberOfLines={1}
                    >
                      {option.label}
                    </Text>
                    {option.hint ? (
                      <Text style={styles.optionHint} numberOfLines={2}>
                        {option.hint}
                      </Text>
                    ) : null}
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.brandStrong} />
                  ) : (
                    <View style={styles.optionDot} />
                  )}
                </PressableScale>
              );
            })
          )}
        </ScrollView>
      </GlassModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
  },
  required: { color: colors.accentStrong },
  trigger: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line2,
  },
  triggerOpen: {
    borderColor: colors.brand,
    backgroundColor: '#FFFFFF',
  },
  triggerError: { borderColor: colors.badInk },
  triggerDisabled: {
    backgroundColor: colors.surface2,
    borderColor: colors.line,
  },
  valueText: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  valueDisabled: { color: colors.ink3 },
  placeholder: { color: colors.ink4, fontWeight: '400' },
  error: { fontSize: 11.5, color: colors.badInk },
  hint: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },

  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sheetIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandWash,
    borderWidth: 1,
    borderColor: colors.brandBorder,
  },
  sheetHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  sheetTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    color: colors.ink,
  },
  sheetSub: { fontSize: 11.5, color: colors.ink3 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchWrap: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line2,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 9,
    fontSize: 13.5,
    color: colors.ink,
  },
  optionList: { gap: spacing.sm, paddingBottom: spacing.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    borderRadius: radii.lg,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line,
  },
  optionActive: {
    backgroundColor: colors.brandWashSolid,
    borderColor: colors.brandBorder,
  },
  optionDisabled: { opacity: 0.5 },
  optionBody: { flex: 1, minWidth: 0, gap: 2 },
  optionLabel: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.ink,
  },
  optionLabelActive: { color: colors.brandInk },
  optionHint: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
  optionDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.line2,
  },
  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: spacing.xl },
  emptyText: { fontSize: 12, color: colors.ink3 },
});
