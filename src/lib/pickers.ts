import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size?: number;
}

function guessMime(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'application/octet-stream';
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Pick a photo and let the user crop it. `aspect` fixes the crop shape; without
 * it the crop is free-form. iOS can only crop to a square, which would cut off
 * receipts and documents, so there a free-form photo is used as it is.
 */
export async function pickImageFile({
  aspect,
}: { aspect?: [number, number] } = {}): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Photo library permission is required to choose an image.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: Platform.OS !== 'ios' || Boolean(aspect),
    aspect,
    quality: 0.85,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const original = asset.fileName ?? `image-${Date.now()}.jpg`;
  const type = asset.mimeType ?? guessMime(original);
  // Cropping can change the format, and the server checks that the two agree.
  const extension = EXTENSIONS[type];
  const name = extension ? `${original.replace(/\.[^.]+$/, '')}.${extension}` : original;
  return {
    uri: asset.uri,
    name,
    type,
    size: asset.fileSize,
  };
}

export async function pickDocumentFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
    base64: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType ?? guessMime(asset.name),
    size: asset.size,
  };
}
