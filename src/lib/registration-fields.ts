export type RegistrationFieldType =
  | 'TEXT'
  | 'TEXTAREA'
  | 'NUMBER'
  | 'DATE'
  | 'SELECT'
  | 'MULTISELECT'
  | 'CHECKBOX'
  | 'FILE';

export interface RegistrationFormField {
  id: string;
  label: string;
  fieldType: RegistrationFieldType;
  isRequired: boolean;
  options?: string[] | null;
  orderIndex?: number;
}

export interface UploadedFileRef {
  mediaId: string;
  name: string;
}

export type RegistrationFieldValues = Record<string, unknown>;

export function isFieldAnswered(field: RegistrationFormField, values: RegistrationFieldValues): boolean {
  const value = values[field.id];
  switch (field.fieldType) {
    case 'MULTISELECT':
      return Array.isArray(value) && value.length > 0;
    case 'CHECKBOX':
      return value === true;
    case 'FILE':
      return Boolean(value && typeof value === 'object' && 'mediaId' in value);
    default:
      return typeof value === 'string' && value.trim().length > 0;
  }
}

export function missingRequiredFields(
  fields: RegistrationFormField[],
  values: RegistrationFieldValues,
): RegistrationFormField[] {
  return fields.filter((field) => field.isRequired && !isFieldAnswered(field, values));
}

export function buildRegistrationPayload(
  fields: RegistrationFormField[],
  values: RegistrationFieldValues,
): { answers: { formFieldId: string; value?: string; valueJson?: unknown }[]; documentMediaIds: string[] } {
  const answers: { formFieldId: string; value?: string; valueJson?: unknown }[] = [];
  const documentMediaIds: string[] = [];

  for (const field of fields) {
    const value = values[field.id];

    if (field.fieldType === 'FILE') {
      if (value && typeof value === 'object' && 'mediaId' in value) {
        documentMediaIds.push(String((value as UploadedFileRef).mediaId));
      }
      continue;
    }

    if (field.fieldType === 'MULTISELECT') {
      if (Array.isArray(value) && value.length > 0) {
        answers.push({ formFieldId: field.id, valueJson: value.map(String) });
      }
      continue;
    }

    if (field.fieldType === 'CHECKBOX') {
      answers.push({ formFieldId: field.id, value: value ? 'true' : 'false' });
      continue;
    }

    if (value === null || value === undefined || value === '') continue;
    answers.push({ formFieldId: field.id, value: String(value).trim() });
  }

  return { answers, documentMediaIds };
}

export function answerDisplay(field: RegistrationFormField, values: RegistrationFieldValues): string {
  const value = values[field.id];
  if (field.fieldType === 'FILE') {
    if (value && typeof value === 'object' && 'name' in value) {
      return String((value as UploadedFileRef).name);
    }
    return '';
  }
  if (field.fieldType === 'MULTISELECT') {
    return Array.isArray(value) ? value.join(', ') : '';
  }
  if (field.fieldType === 'CHECKBOX') {
    return value === true ? 'Yes' : 'No';
  }
  if (value === null || value === undefined) return '';
  return String(value).trim();
}
