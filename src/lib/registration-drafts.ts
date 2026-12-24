import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RegistrationFieldValues, UploadedFileRef } from './registration-fields';

export interface RegistrationDraft {
  eventId: string;
  eventTitle: string;
  step: number;
  values: RegistrationFieldValues;
  consent: boolean;
  paymentMethod: string;
  paymentInfo: string;
  /** Missing on drafts saved by older versions of the app. */
  paymentReference?: string;
  paymentProof: UploadedFileRef | null;
  updatedAt: number;
}

const storageKey = (userId: string) => `kyau:registration-drafts:${userId}`;

async function readAll(userId: string): Promise<Record<string, RegistrationDraft>> {
  if (!userId) return {};
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, RegistrationDraft>) : {};
  } catch {
    return {};
  }
}

async function writeAll(userId: string, drafts: Record<string, RegistrationDraft>): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(drafts));
  } catch {
    // Draft persistence is best effort; a storage failure must not block registration.
  }
}

export async function getRegistrationDraft(
  userId: string | undefined,
  eventId: string,
): Promise<RegistrationDraft | null> {
  if (!userId || !eventId) return null;
  const drafts = await readAll(userId);
  return drafts[eventId] ?? null;
}

export async function listRegistrationDrafts(userId: string | undefined): Promise<RegistrationDraft[]> {
  if (!userId) return [];
  const drafts = await readAll(userId);
  return Object.values(drafts).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveRegistrationDraft(
  userId: string | undefined,
  draft: RegistrationDraft,
): Promise<void> {
  if (!userId) return;
  const drafts = await readAll(userId);
  drafts[draft.eventId] = draft;
  await writeAll(userId, drafts);
}

export async function clearRegistrationDraft(
  userId: string | undefined,
  eventId: string,
): Promise<void> {
  if (!userId || !eventId) return;
  const drafts = await readAll(userId);
  if (!(eventId in drafts)) return;
  delete drafts[eventId];
  await writeAll(userId, drafts);
}
