import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ticketsApi } from '@/api/endpoints';
import { toApiError } from '@/api/errors';
import type { RegistrationSummary } from '@/types/api';

/**
 * Entry passes kept in the device keystore so they open without a connection.
 * One entry per ticket keeps every value well under the keystore's size limit.
 */
export interface OfflineTicket {
  registrationId: string;
  title: string;
  startAt: string | null;
  venue: string | null;
  qrPayload: string;
}

const INDEX_KEY = 'kyau.offlineTickets';
const MAX_TICKETS = 5;
const RESYNC_MS = 10 * 60_000;
const ticketKey = (registrationId: string) => `kyau.offlineTicket.${registrationId}`;

// Bumped on sign-out so a sync already in flight cannot write tickets back.
let generation = 0;
let lastSync: { signature: string; at: number } | null = null;

async function readIndex(): Promise<string[]> {
  if (Platform.OS === 'web') return [];
  try {
    const parsed = JSON.parse((await SecureStore.getItemAsync(INDEX_KEY)) ?? '[]');
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function listOfflineTickets(): Promise<OfflineTicket[]> {
  const tickets: OfflineTicket[] = [];
  for (const id of await readIndex()) {
    try {
      const raw = await SecureStore.getItemAsync(ticketKey(id));
      if (raw) tickets.push(JSON.parse(raw) as OfflineTicket);
    } catch {
      // Skip an unreadable entry; the next sync rewrites it.
    }
  }
  return tickets.sort((a, b) => (a.startAt ?? '').localeCompare(b.startAt ?? ''));
}

async function removeEntries(ids: string[]): Promise<void> {
  for (const id of ids) await SecureStore.deleteItemAsync(ticketKey(id)).catch(() => {});
}

export async function clearOfflineTickets(): Promise<void> {
  generation += 1;
  lastSync = null;
  if (Platform.OS === 'web') return;
  const ids = await readIndex();
  await SecureStore.deleteItemAsync(INDEX_KEY).catch(() => {});
  await removeEntries(ids);
}

/** Save the next few confirmed tickets and drop the ones no longer needed. */
export async function syncOfflineTickets(registrations: RegistrationSummary[]): Promise<void> {
  if (Platform.OS === 'web') return;
  const now = Date.now();
  const upcoming = registrations
    .filter((item) => {
      const end = item.event?.endAt ?? item.event?.startAt;
      return item.status === 'CONFIRMED' && Boolean(end) && new Date(end!).getTime() > now;
    })
    .sort((a, b) => (a.event?.startAt ?? '').localeCompare(b.event?.startAt ?? ''))
    .slice(0, MAX_TICKETS);

  const signature = upcoming.map((item) => item.id).join(',');
  if (lastSync?.signature === signature && now - lastSync.at < RESYNC_MS) return;
  lastSync = { signature, at: now };

  const started = generation;
  const previous = await readIndex();
  const kept: string[] = [];
  for (const item of upcoming) {
    try {
      const ticket = await ticketsApi.get(item.id);
      if (generation !== started) break;
      const entry: OfflineTicket = {
        registrationId: item.id,
        title: (item.event?.title ?? 'Event ticket').slice(0, 120),
        startAt: item.event?.startAt ?? null,
        venue: (item.event?.venueRef?.name ?? item.event?.venue ?? null)?.slice(0, 120) ?? null,
        qrPayload: ticket.qrPayload,
      };
      await SecureStore.setItemAsync(ticketKey(item.id), JSON.stringify(entry));
      kept.push(item.id);
    } catch (error) {
      // A used or revoked ticket is dropped; on any other failure keep the copy.
      const { status } = toApiError(error);
      if (status !== 404 && status !== 409 && previous.includes(item.id)) kept.push(item.id);
      lastSync = null;
    }
  }
  if (generation !== started) {
    await removeEntries(kept);
    return;
  }
  await SecureStore.setItemAsync(INDEX_KEY, JSON.stringify(kept)).catch(() => {});
  await removeEntries(previous.filter((id) => !kept.includes(id)));
}
