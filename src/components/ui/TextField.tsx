import { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radii, spacing } from '@/theme';

interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  right?: ReactNode;
  required?: boolean;
}

export function TextField({
  label,
  error,
  hint,
  icon,
  right,
  required = false,
  secureTextEntry,
  multiline,
  ...inputProps
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(Boolean(secureTextEntry));

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          multiline && styles.inputWrapMultiline,
          focused && styles.inputWrapFocused,
          error ? styles.inputWrapError : null,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={17}
            color={colors.ink3}
            style={multiline ? styles.multilineIcon : undefined}
          />
        ) : null}
        <TextInput
          {...inputProps}
          multiline={multiline}
          secureTextEntry={secureTextEntry ? hidden : false}
          placeholderTextColor={colors.ink4}
          style={[styles.input, multiline && styles.inputMultiline]}
          onFocus={(event) => {
            setFocused(true);
            inputProps.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            inputProps.onBlur?.(event);
          }}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={18} color={colors.ink3} />
          </Pressable>
        ) : (
          right
        )}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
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
  inputWrap: {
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
  inputWrapMultiline: {
    alignItems: 'flex-start',
    minHeight: 108,
    paddingVertical: 4,
  },
  inputWrapFocused: {
    borderColor: colors.brand,
    backgroundColor: '#FFFFFF',
  },
  inputWrapError: { borderColor: colors.badInk },
  multilineIcon: { marginTop: 13 },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.ink,
  },
  inputMultiline: {
    minHeight: 98,
    textAlignVertical: 'top',
    paddingTop: 12,
    lineHeight: 21,
  },
  error: { fontSize: 11.5, color: colors.badInk },
  hint: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
});
