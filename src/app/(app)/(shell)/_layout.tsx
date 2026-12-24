import { Tabs } from 'expo-router/js-tabs';
import { GlassBackdrop } from '@/components/ui/GlassBackdrop';

// Every page in this folder must be listed: the navigator does not show others.
const SCREENS = [
  'index',
  'manage',
  'manage/events/index',
  'events',
  'dashboard',
  'profile',
  'alerts',
  'certificates',
  'my-roles',
  'tickets',
  'venues',
];

/**
 * Keeps visited tabs alive, so switching is instant and scroll position stays.
 * `activityEnabled` pauses hidden tabs: their timers and queries stop, and stale
 * data is refetched when they reopen. AppChrome draws the visible tab bar.
 */
export default function ShellLayout() {
  return (
    <Tabs
      activityEnabled
      backBehavior="history"
      tabBar={() => null}
      // Pages are see-through, so each tab needs its own backdrop over the others.
      screenLayout={({ children }) => (
        <>
          <GlassBackdrop />
          {children}
        </>
      )}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      {SCREENS.map((name) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}
