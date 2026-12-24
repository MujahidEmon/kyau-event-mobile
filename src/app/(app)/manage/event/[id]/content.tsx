import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { GlassModal } from '@/components/ui/GlassModal';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';

export default function EventContentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { canForEvent } = useAuth();

  const [sessionModal, setSessionModal] = useState<{ open: boolean; session: any | null }>({
    open: false,
    session: null,
  });
  const [speakerModal, setSpeakerModal] = useState<{ open: boolean; speaker: any | null }>({
    open: false,
    speaker: null,
  });
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [posting, setPosting] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const sessionsQuery = useQuery({
    queryKey: ['event-sessions', eventId],
    queryFn: () => eventsApi.sessions(String(eventId)),
    enabled: Boolean(eventId),
  });
  const speakersQuery = useQuery({
    queryKey: ['event-speakers', eventId],
    queryFn: () => eventsApi.speakers(String(eventId)),
    enabled: Boolean(eventId),
  });
  const announcementsQuery = useQuery({
    queryKey: ['event-announcements', eventId],
    queryFn: () => eventsApi.announcements(String(eventId)),
    enabled: Boolean(eventId),
  });

  const departmentId = eventQuery.data?.departmentId ?? null;
  const canManage = canForEvent('event:update', eventId, departmentId);
  const sessions = sessionsQuery.data?.data ?? [];
  const speakers = speakersQuery.data?.data ?? [];
  const announcements = announcementsQuery.data?.data ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['event-sessions', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['event-speakers', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['event-announcements', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const deleteSession = async (session: any) => {
    const ok = await confirm({
      title: 'Remove session',
      message: `Remove "${session.title}" from this event?`,
      confirmLabel: 'Remove',
      danger: true,
      icon: 'trash-outline',
    });
    if (!ok) return;
    try {
      await eventsApi.deleteSession(String(eventId), session.id);
      toast.ok('Session removed.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the session.'));
    }
  };

  const deleteSpeaker = async (speaker: any) => {
    const ok = await confirm({
      title: 'Remove speaker',
      message: `Remove ${speaker.name} from this event?`,
      confirmLabel: 'Remove',
      danger: true,
      icon: 'trash-outline',
    });
    if (!ok) return;
    try {
      await eventsApi.deleteSpeaker(String(eventId), speaker.id);
      toast.ok('Speaker removed.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the speaker.'));
    }
  };

  const postAnnouncement = async () => {
    if (posting) return;
    const title = announcementTitle.trim();
    const body = announcementBody.trim();
    if (title.length < 2) {
      toast.error('Add an announcement title (2+ characters).');
      return;
    }
    if (!body) {
      toast.error('Add a message for participants.');
      return;
    }
    setPosting(true);
    try {
      const result = await eventsApi.postAnnouncement(String(eventId), { title, body });
      toast.ok(
        result?.notified
          ? `Announcement sent to ${result.notified} confirmed registrant${result.notified === 1 ? '' : 's'}.`
          : 'Announcement posted.',
      );
      setAnnouncementTitle('');
      setAnnouncementBody('');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not post the announcement.'));
    } finally {
      setPosting(false);
    }
  };

  const refreshing =
    sessionsQuery.isRefetching || speakersQuery.isRefetching || announcementsQuery.isRefetching;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        void eventQuery.refetch();
        void sessionsQuery.refetch();
        void speakersQuery.refetch();
        void announcementsQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Event content</Text>
        </View>
      </View>

      {eventQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : eventQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load this event."
            onRetry={() => void eventQuery.refetch()}
          />
        </Card>
      ) : (
        <>
          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="megaphone-outline" size={18} color={colors.brandStrong} />
                <Text style={styles.sectionTitle}>Announcements</Text>
              </View>
              <Badge label={`${announcements.length}`} tone="quiet" dot={false} />
            </View>
            {canManage ? (
              <View style={styles.composer}>
                <TextField
                  label="Title"
                  placeholder="e.g. Bus leaves at 7:00"
                  value={announcementTitle}
                  onChangeText={setAnnouncementTitle}
                />
                <TextField
                  label="Message"
                  placeholder="Write the update participants should see"
                  value={announcementBody}
                  onChangeText={setAnnouncementBody}
                  multiline
                />
                <Button
                  label={posting ? 'Sending…' : 'Send announcement'}
                  icon="send-outline"
                  loading={posting}
                  disabled={posting}
                  fullWidth
                  onPress={() => void postAnnouncement()}
                />
              </View>
            ) : null}
            {announcementsQuery.isLoading ? (
              <SkeletonList rows={2} />
            ) : announcementsQuery.isError ? (
              <ErrorState
                message="Could not load announcements."
                onRetry={() => void announcementsQuery.refetch()}
              />
            ) : announcements.length === 0 ? (
              <Text style={styles.muted}>No announcements yet.</Text>
            ) : (
              <View style={styles.itemList}>
                {announcements.map((item: any) => (
                  <View key={item.id} style={styles.subCard}>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.itemBody}>{item.body}</Text>
                    <Text style={styles.itemMeta}>
                      {formatDateTime(item.createdAt)}
                      {item.createdBy?.fullName ? ` · ${item.createdBy.fullName}` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Card>

          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="time-outline" size={18} color={colors.brandStrong} />
                <Text style={styles.sectionTitle}>Sessions</Text>
              </View>
              {canManage ? (
                <Button
                  label="Add"
                  size="sm"
                  icon="add-outline"
                  onPress={() => setSessionModal({ open: true, session: null })}
                />
              ) : null}
            </View>
            {sessionsQuery.isLoading ? (
              <SkeletonList rows={2} />
            ) : sessionsQuery.isError ? (
              <ErrorState
                message="Could not load sessions."
                onRetry={() => void sessionsQuery.refetch()}
              />
            ) : sessions.length === 0 ? (
              <Text style={styles.muted}>No sessions scheduled yet.</Text>
            ) : (
              <View style={styles.itemList}>
                {sessions.map((session: any) => (
                  <View key={session.id} style={styles.subCard}>
                    <View style={styles.itemTop}>
                      <Text style={styles.itemTitle}>{session.title}</Text>
                      <Badge label="Session" tone="brand" dot={false} />
                    </View>
                    <Text style={styles.itemMeta}>
                      {formatDateTime(session.startAt)} → {formatDateTime(session.endAt)}
                      {session.venue ? ` · ${session.venue}` : ''}
                    </Text>
                    {session.description ? (
                      <Text style={styles.itemBody}>{session.description}</Text>
                    ) : null}
                    {session.speakers?.length ? (
                      <Text style={styles.itemMeta}>
                        Speakers: {session.speakers.map((speaker: any) => speaker.name).join(', ')}
                      </Text>
                    ) : null}
                    {canManage ? (
                      <View style={styles.actions}>
                        <Button
                          label="Edit"
                          size="sm"
                          variant="secondary"
                          icon="create-outline"
                          style={styles.actionButton}
                          onPress={() => setSessionModal({ open: true, session })}
                        />
                        <Button
                          label="Remove"
                          size="sm"
                          variant="danger"
                          icon="trash-outline"
                          style={styles.actionButton}
                          onPress={() => void deleteSession(session)}
                        />
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </Card>

          <Card style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="mic-outline" size={18} color={colors.brandStrong} />
                <Text style={styles.sectionTitle}>Speakers</Text>
              </View>
              {canManage ? (
                <Button
                  label="Add"
                  size="sm"
                  icon="add-outline"
                  onPress={() => setSpeakerModal({ open: true, speaker: null })}
                />
              ) : null}
            </View>
            {speakersQuery.isLoading ? (
              <SkeletonList rows={2} />
            ) : speakersQuery.isError ? (
              <ErrorState
                message="Could not load speakers."
                onRetry={() => void speakersQuery.refetch()}
              />
            ) : speakers.length === 0 ? (
              <Text style={styles.muted}>No speakers added yet.</Text>
            ) : (
              <View style={styles.itemList}>
                {speakers.map((speaker: any) => (
                  <View key={speaker.id} style={styles.subCard}>
                    <View style={styles.itemTop}>
                      <Text style={styles.itemTitle}>{speaker.name}</Text>
                      {speaker.sessionId ? (
                        <Badge
                          label={
                            sessions.find((session: any) => session.id === speaker.sessionId)
                              ?.title ?? 'Session'
                          }
                          tone="info"
                          dot={false}
                        />
                      ) : null}
                    </View>
                    {speaker.designation || speaker.organization ? (
                      <Text style={styles.itemMeta}>
                        {[speaker.designation, speaker.organization].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                    {speaker.bio ? <Text style={styles.itemBody}>{speaker.bio}</Text> : null}
                    {canManage ? (
                      <View style={styles.actions}>
                        <Button
                          label="Edit"
                          size="sm"
                          variant="secondary"
                          icon="create-outline"
                          style={styles.actionButton}
                          onPress={() => setSpeakerModal({ open: true, speaker })}
                        />
                        <Button
                          label="Remove"
                          size="sm"
                          variant="danger"
                          icon="trash-outline"
                          style={styles.actionButton}
                          onPress={() => void deleteSpeaker(speaker)}
                        />
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      )}

      {sessionModal.open ? (
        <SessionModal
          eventId={String(eventId)}
          session={sessionModal.session}
          eventStartAt={eventQuery.data?.startAt}
          eventEndAt={eventQuery.data?.endAt}
          onClose={() => setSessionModal({ open: false, session: null })}
          onSaved={() => {
            setSessionModal({ open: false, session: null });
            invalidate();
          }}
        />
      ) : null}

      {speakerModal.open ? (
        <SpeakerModal
          eventId={String(eventId)}
          speaker={speakerModal.speaker}
          sessions={sessions}
          onClose={() => setSpeakerModal({ open: false, speaker: null })}
          onSaved={() => {
            setSpeakerModal({ open: false, speaker: null });
            invalidate();
          }}
        />
      ) : null}
    </Screen>
  );
}

function SessionModal({
  eventId,
  session,
  eventStartAt,
  eventEndAt,
  onClose,
  onSaved,
}: {
  eventId: string;
  session: any | null;
  eventStartAt?: string;
  eventEndAt?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(session?.id);
  const fallbackStart = eventStartAt ? new Date(eventStartAt) : new Date();
  const fallbackEnd = eventEndAt ? new Date(eventEndAt) : new Date(fallbackStart.getTime() + 3600000);
  const oneHourAfter = new Date(fallbackStart.getTime() + 3600000);
  const [title, setTitle] = useState(session?.title ?? '');
  const [description, setDescription] = useState(session?.description ?? '');
  const [venue, setVenue] = useState(session?.venue ?? '');
  const [startAt, setStartAt] = useState<Date | null>(
    session?.startAt ? new Date(session.startAt) : fallbackStart,
  );
  const [endAt, setEndAt] = useState<Date | null>(
    session?.endAt
      ? new Date(session.endAt)
      : oneHourAfter <= fallbackEnd
        ? oneHourAfter
        : fallbackEnd,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (title.trim().length < 2) {
      setError('Session title must be at least 2 characters.');
      return;
    }
    if (!startAt || !endAt) {
      setError('Start and end times are required.');
      return;
    }
    if (endAt.getTime() <= startAt.getTime()) {
      setError('End time must be after start time.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        title: title.trim(),
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        ...(description.trim()
          ? { description: description.trim() }
          : editing
            ? { description: null }
            : {}),
        ...(venue.trim() ? { venue: venue.trim() } : editing ? { venue: null } : {}),
      };
      if (editing) {
        await eventsApi.updateSession(eventId, session.id, body);
      } else {
        await eventsApi.createSession(eventId, body);
      }
      toast.ok(editing ? 'Session updated.' : 'Session added.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save the session.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={contentStyles.modalHeader}>
        <View style={contentStyles.modalIcon}>
          <Ionicons name="time-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={contentStyles.modalHeaderText}>
          <Text style={contentStyles.modalTitle}>{editing ? 'Edit session' : 'Add session'}</Text>
          <Text style={contentStyles.modalSub}>Sessions must fall within the event window.</Text>
        </View>
        <Pressable onPress={onClose} style={contentStyles.modalClose}>
          <Ionicons name="close" size={18} color={colors.ink2} />
        </Pressable>
      </View>
      <ScrollView
        style={contentStyles.modalScroll}
        contentContainerStyle={contentStyles.modalForm}
        keyboardShouldPersistTaps="handled"
      >
        <TextField label="Title *" value={title} onChangeText={setTitle} placeholder="Opening keynote" />
        <TextField
          label="Room / venue"
          value={venue}
          onChangeText={setVenue}
          placeholder="e.g. Seminar Hall"
        />
        <DateTimeField label="Starts *" value={startAt} onChange={setStartAt} required />
        <DateTimeField label="Ends *" value={endAt} onChange={setEndAt} required />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="What happens in this session?"
        />
        {error ? <Text style={contentStyles.modalError}>{error}</Text> : null}
        <Button
          label={editing ? 'Save session' : 'Add session'}
          icon="checkmark-outline"
          loading={saving}
          disabled={saving}
          fullWidth
          onPress={() => void save()}
        />
      </ScrollView>
    </GlassModal>
  );
}

function SpeakerModal({
  eventId,
  speaker,
  sessions,
  onClose,
  onSaved,
}: {
  eventId: string;
  speaker: any | null;
  sessions: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(speaker?.id);
  const [name, setName] = useState(speaker?.name ?? '');
  const [designation, setDesignation] = useState(speaker?.designation ?? '');
  const [organization, setOrganization] = useState(speaker?.organization ?? '');
  const [bio, setBio] = useState(speaker?.bio ?? '');
  const [sessionId, setSessionId] = useState(speaker?.sessionId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (name.trim().length < 2) {
      setError('Speaker name must be at least 2 characters.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        ...(designation.trim()
          ? { designation: designation.trim() }
          : editing
            ? { designation: null }
            : {}),
        ...(organization.trim()
          ? { organization: organization.trim() }
          : editing
            ? { organization: null }
            : {}),
        ...(bio.trim() ? { bio: bio.trim() } : editing ? { bio: null } : {}),
        ...(sessionId ? { sessionId } : editing ? { sessionId: null } : {}),
      };
      if (editing) {
        await eventsApi.updateSpeaker(eventId, speaker.id, body);
      } else {
        await eventsApi.createSpeaker(eventId, body);
      }
      toast.ok(editing ? 'Speaker updated.' : 'Speaker added.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save the speaker.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={contentStyles.modalHeader}>
        <View style={contentStyles.modalIcon}>
          <Ionicons name="mic-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={contentStyles.modalHeaderText}>
          <Text style={contentStyles.modalTitle}>{editing ? 'Edit speaker' : 'Add speaker'}</Text>
          <Text style={contentStyles.modalSub}>Named speakers linked to this event.</Text>
        </View>
        <Pressable onPress={onClose} style={contentStyles.modalClose}>
          <Ionicons name="close" size={18} color={colors.ink2} />
        </Pressable>
      </View>
      <ScrollView
        style={contentStyles.modalScroll}
        contentContainerStyle={contentStyles.modalForm}
        keyboardShouldPersistTaps="handled"
      >
        <TextField label="Name *" value={name} onChangeText={setName} placeholder="Dr. Ayesha Rahman" />
        <TextField
          label="Designation"
          value={designation}
          onChangeText={setDesignation}
          placeholder="Professor"
        />
        <TextField
          label="Organization"
          value={organization}
          onChangeText={setOrganization}
          placeholder="Khwaja Yunus Ali University"
        />
        <ChipSelect
          label="Linked session"
          value={sessionId}
          onChange={setSessionId}
          options={[
            { value: '', label: 'Not linked' },
            ...sessions.map((session: any) => ({
              value: session.id,
              label: session.title ?? 'Session',
            })),
          ]}
        />
        <TextField label="Bio" value={bio} onChangeText={setBio} multiline />
        {error ? <Text style={contentStyles.modalError}>{error}</Text> : null}
        <Button
          label={editing ? 'Save speaker' : 'Add speaker'}
          icon="checkmark-outline"
          loading={saving}
          disabled={saving}
          fullWidth
          onPress={() => void save()}
        />
      </ScrollView>
    </GlassModal>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  section: { gap: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  composer: { gap: spacing.sm, marginBottom: spacing.sm },
  itemList: { gap: spacing.sm },
  subCard: {
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 4,
  },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  itemTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  itemMeta: { fontSize: 11.5, color: colors.ink3 },
  itemBody: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  actionButton: { flex: 1 },
  muted: { fontSize: 12, color: colors.ink3 },
});

const contentStyles = StyleSheet.create({
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  modalIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderText: { flex: 1, minWidth: 0, gap: 2 },
  modalTitle: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: colors.ink },
  modalSub: { fontSize: 11.5, color: colors.ink3 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  modalScroll: { maxHeight: '76%' },
  modalForm: { gap: spacing.md, paddingBottom: spacing.lg },
  modalError: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
});
