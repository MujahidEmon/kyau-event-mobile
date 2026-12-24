import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Write downloaded bytes into the cache directory and hand the file to the
 * system share/preview sheet. Uses the SDK 58 File/Paths API.
 */
export async function saveAndShareFile(
  bytes: ArrayBuffer,
  filename: string,
  options: { mimeType: string; dialogTitle?: string; uti?: string },
): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('File download is available in the mobile app.');
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create({ overwrite: true });
  await file.write(new Uint8Array(bytes));

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: options.mimeType,
      UTI: options.uti,
      dialogTitle: options.dialogTitle,
    });
  } else {
    await File.preview(file);
  }
}

/** Open an HTML email in the system viewer; in-app browsers reject data: URLs. */
export async function previewHtml(html: string, filename: string): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('Email preview is available in the mobile app.');
  }
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(html);
  const options = { mimeType: 'text/html' };
  if (await File.canPreview(file, options)) await File.preview(file, options);
  else await Sharing.shareAsync(file.uri, options);
}

export function saveAndSharePdf(
  bytes: ArrayBuffer,
  filename: string,
  dialogTitle = 'Share certificate',
): Promise<void> {
  return saveAndShareFile(bytes, filename, {
    mimeType: 'application/pdf',
    uti: 'com.adobe.pdf',
    dialogTitle,
  });
}

export function saveAndShareCsv(
  bytes: ArrayBuffer,
  filename: string,
  dialogTitle = 'Export participants CSV',
): Promise<void> {
  return saveAndShareFile(bytes, filename, {
    mimeType: 'text/csv',
    uti: 'public.comma-separated-values-text',
    dialogTitle,
  });
}
