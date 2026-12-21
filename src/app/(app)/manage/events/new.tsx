import { useRouter } from 'expo-router';
import { useAuth } from '@/auth/context';
import { EventForm } from '@/components/events/EventForm';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState } from '@/components/ui/States';

export default function NewEventScreen() {
  const router = useRouter();
  const { can } = useAuth();

  if (!can('event:create')) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Event creation is not available to you"
            message="Creating events requires the event:create permission."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <EventForm
      mode="create"
      onSaved={(eventId) => router.replace(`/manage/event/${eventId}` as never)}
    />
  );
}
