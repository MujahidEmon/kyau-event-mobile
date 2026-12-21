import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Write a downloaded PDF into the cache directory and hand it to the system
 * share/preview sheet. File writes use the SDK 58 File/Paths API.
 */
export async function saveAndSharePdf(
  bytes: ArrayBuffer,
  filename: string,
  dialogTitle = 'Share certificate',
): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('Certificate download is available in the mobile app.');
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create({ overwrite: true });
  await file.write(new Uint8Array(bytes));

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle,
    });
  } else {
    await File.preview(file);
  }
}
