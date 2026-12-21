import { useRouter } from 'expo-router';
import { EventForm } from '@/components/events/EventForm';

export default function NewEventScreen() {
  const router = useRouter();
  return (
    <EventForm
      mode="create"
      onSaved={(eventId) => router.replace(`/manage/event/${eventId}` as never)}
    />
  );
}
