import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { eventsApi } from '@/api/endpoints';
import { EventForm } from '@/components/events/EventForm';
import { Screen } from '@/components/ui/Screen';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { Button } from '@/components/ui/Button';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });

  if (eventQuery.isLoading) {
    return (
      <Screen>
        <LoadingState label="Loading event…" />
      </Screen>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Event unavailable"
          message="Could not load this event for editing."
          onRetry={() => void eventQuery.refetch()}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <EventForm
      mode="edit"
      initial={eventQuery.data}
      onSaved={(savedId) => router.replace(`/manage/event/${savedId}` as never)}
    />
  );
}
