import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { eventsApi } from '@/api/endpoints';
import { useAuth } from '@/auth/context';
import { isSuperAdminUser } from '@/permissions';
import { EventForm } from '@/components/events/EventForm';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, ErrorState } from '@/components/ui/States';
import { SkeletonForm } from '@/components/ui/Skeleton';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const { me, canForEvent } = useAuth();

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });

  if (eventQuery.isLoading) {
    return (
      <Screen>
        <SkeletonForm />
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

  const event = eventQuery.data;
  if (!canForEvent('event:update', event.id, event.departmentId)) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Editing is not available to you"
            message={
              isSuperAdminUser(me)
                ? 'A Super Admin can approve or reject this event. Only its own team can edit it.'
                : 'Editing this event requires the event:update permission for its department or assignment.'
            }
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <EventForm
      mode="edit"
      initial={event}
      onSaved={(savedId) => router.replace(`/manage/event/${savedId}` as never)}
    />
  );
}
