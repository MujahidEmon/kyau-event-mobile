import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { describeError } from '@/api/errors';
import { pickDocumentFile, pickImageFile, type PickedFile } from '@/lib/pickers';
import type {
  RegistrationFieldType,
  RegistrationFormField,
  UploadedFileRef,
} from '@/lib/registration-fields';

interface FormFieldInputProps {
  field: RegistrationFormField;
  value: unknown;
  error?: string;
  uploading?: boolean;
  onChange: (field: RegistrationFormField, value: unknown) => void;
  onPickFile: (field: RegistrationFormField, file: PickedFile) => void;
  onClearFile: (field: RegistrationFormField) => void;
}

export function FormFieldInput({
  field,
  value,
  error,
  uploading = false,
  onChange,
  onPickFile,
  onClearFile,
}: FormFieldInputProps) {
  const toast = useToast();
  const label = `${field.label}${field.isRequired ? ' *' : ''}`;

  const chooseFile = async () => {
    try {
      const file = await pickDocumentFile();
      if (file) onPickFile(field, file);
    } catch {
      toast.error('Could not open the document picker.');
    }
  };

  const choosePhoto = async () => {
    try {
      const file = await pickImageFile();
      if (file) onPickFile(field, file);
    } catch (err) {
      toast.error(describeError(err, 'Could not open the photo picker.'));
    }
  };

  if (field.fieldType === 'CHECKBOX') {
    const checked = value === true;
    return (
      <View style={styles.wrap}>
        <Pressable
          onPress={() => onChange(field, !checked)}
          style={[styles.checkboxRow, error ? styles.boxError : null]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
        >
          <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
            {checked ? <Ionicons name="checkmark" size={15} color="#FFFFFF" /> : null}
          </View>
          <Text style={styles.checkboxLabel}>
            {field.label}
            {field.isRequired ? <Text style={styles.required}> *</Text> : null}
          </Text>
        </Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    );
  }

  if (field.fieldType === 'SELECT' || field.fieldType === 'MULTISELECT') {
    const options = field.options ?? [];
    const multiple = field.fieldType === 'MULTISELECT';
    const selectedValues = multiple
      ? Array.isArray(value)
        ? value.map(String)
        : []
      : value
        ? [String(value)]
        : [];

    const toggle = (option: string) => {
      if (multiple) {
        const next = selectedValues.includes(option)
          ? selectedValues.filter((item) => item !== option)
          : [...selectedValues, option];
        onChange(field, next);
      } else {
        onChange(field, option);
      }
    };

    return (
      <View style={styles.wrap}>
        <Text style={styles.label}>
          {label}
          {multiple ? <Text style={styles.multiHint}> (select all that apply)</Text> : null}
        </Text>
        <View style={styles.optionsWrap}>
          {options.map((option) => {
            const selected = selectedValues.includes(option);
            return (
              <Pressable
                key={option}
                onPress={() => toggle(option)}
                style={[styles.option, selected && styles.optionSelected]}
              >
                <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                  {option}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    );
  }

  if (field.fieldType === 'FILE') {
    const uploaded = value && typeof value === 'object' ? (value as UploadedFileRef) : null;
    return (
      <View style={styles.wrap}>
        <Text style={styles.label}>{label}</Text>
        {uploaded ? (
          <View style={styles.fileRow}>
            <View style={styles.fileIcon}>
              <Ionicons name="document-attach-outline" size={18} color={colors.brandStrong} />
            </View>
            <View style={styles.fileInfo}>
              <Text style={styles.fileName} numberOfLines={1}>
                {uploaded.name}
              </Text>
              <Text style={styles.fileStatus}>Uploaded ✓</Text>
            </View>
            <Pressable
              onPress={() => onClearFile(field)}
              style={styles.fileRemove}
              accessibilityLabel="Remove file"
            >
              <Ionicons name="close" size={17} color={colors.ink3} />
            </Pressable>
          </View>
        ) : uploading ? (
          <View style={styles.uploadRow}>
            <ActivityIndicator size="small" color={colors.brand} />
            <Text style={styles.uploadText}>Uploading…</Text>
          </View>
        ) : (
          <View style={styles.uploadChoices}>
            <Pressable
              onPress={() => void choosePhoto()}
              style={[styles.uploadRow, styles.uploadChoice, error ? styles.boxError : null]}
              accessibilityRole="button"
            >
              <Ionicons name="image-outline" size={19} color={colors.brandStrong} />
              <Text style={styles.uploadText}>Choose a photo</Text>
            </Pressable>
            <Pressable
              onPress={() => void chooseFile()}
              style={[styles.uploadRow, styles.uploadChoice, error ? styles.boxError : null]}
              accessibilityRole="button"
            >
              <Ionicons name="cloud-upload-outline" size={19} color={colors.brandStrong} />
              <Text style={styles.uploadText}>Choose a file</Text>
            </Pressable>
          </View>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    );
  }

  const inputConfig = getInputConfig(field.fieldType, label);
  return (
    <TextField
      label={inputConfig.label}
      placeholder={inputConfig.placeholder}
      keyboardType={inputConfig.keyboardType}
      multiline={inputConfig.multiline}
      value={typeof value === 'string' ? value : ''}
      onChangeText={(text) => onChange(field, text)}
      error={error}
    />
  );
}

function getInputConfig(type: RegistrationFieldType, label: string) {
  if (type === 'TEXTAREA') {
    return {
      label,
      placeholder: 'Write your answer',
      keyboardType: 'default' as const,
      multiline: true,
    };
  }
  if (type === 'NUMBER') {
    return {
      label,
      placeholder: 'Enter a number',
      keyboardType: 'numeric' as const,
      multiline: false,
    };
  }
  if (type === 'DATE') {
    return {
      label,
      placeholder: 'YYYY-MM-DD',
      keyboardType: 'default' as const,
      multiline: false,
    };
  }
  return {
    label,
    placeholder: 'Enter your answer',
    keyboardType: 'default' as const,
    multiline: false,
  };
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.ink2,
  },
  required: { color: colors.accentStrong },
  multiHint: { color: colors.ink3, fontWeight: '400' },
  optionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  option: {
    minHeight: 36,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionSelected: {
    backgroundColor: colors.brandInk,
    borderColor: colors.brandInk,
  },
  optionText: { fontSize: 12, fontWeight: '600', color: colors.ink2 },
  optionTextSelected: { color: '#FFFFFF' },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: glass.surface,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.line2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: colors.brand, borderColor: colors.brand },
  checkboxLabel: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.ink2 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: glass.surface,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  fileIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileInfo: { flex: 1, minWidth: 0, gap: 1 },
  fileName: { fontSize: 12.5, fontWeight: '600', color: colors.ink },
  fileStatus: { fontSize: 10.5, color: colors.okInk, fontWeight: '700' },
  fileRemove: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  uploadChoices: { flexDirection: 'row', gap: spacing.sm },
  uploadChoice: { flex: 1 },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line2,
  },
  uploadText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink2 },
  boxError: { borderColor: colors.badInk },
  error: { fontSize: 11.5, color: colors.badInk },
});
