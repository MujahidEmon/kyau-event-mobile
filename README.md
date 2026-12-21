# KYAU Events — Mobile App

Expo / React Native app for **all KYAU Events users** (students, faculty, organizers, verifiers, HODs, department admins and super admins), with push notifications and foldable-device layouts.

- **Stack:** Expo SDK 58, React Native, TypeScript, Expo Router, React Query, Axios, React Hook Form, Zod, Reanimated, `expo-notifications`.
- **Theme:** forest-green glass UI matching `kyau-event-web` (tokens in `src/theme/index.ts`).
- **Backend:** `kyau-event-backend` REST API (`/api/v1`). See `../kyau-event-backend`.

## Getting started

```bash
npm install
cp .env.example .env.local
npm start
```

Set `EXPO_PUBLIC_API_URL` in `.env.local` to the backend API (must end in `/api/v1`):

- Web / iOS simulator: `http://localhost:4002/api/v1`
- Android emulator: `http://10.0.2.2:4002/api/v1`
- Physical device: `http://<your-pc-lan-ip>:4002/api/v1` (backend must be reachable on your network)

Optional `EXPO_PUBLIC_API_URL_FALLBACK` is probed via `/health` when the primary URL is unreachable.

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | Start Expo dev server |
| `npm run android` | Start on Android device/emulator |
| `npm run web` | Start web preview |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Expo ESLint |
| `npm run doctor` | Expo dependency/config diagnostics |

## Current status

Implemented:
- Auth: login by email or student ID, refresh-token rotation (`expo-secure-store`), session restore, sign-out, `/auth/me` permissions/scopes.
- API client: primary/fallback health probing, 401 refresh retry, network retry, error mapping, multipart upload helper.
- Role-aware navigation: bottom nav with raised app-logo button, radial quick-action menu filtered by permissions, foldable navigation rail for expanded screens.
- Screens: role-aware Home dashboard + event discovery, Event detail, My Tickets (rotating QR fetched on demand), Alerts (mark read/all read), Profile, Manage hub (permission-filtered work areas).
- Registration flow: multi-step details → dynamic form fields (text, textarea, number, date, select, multiselect, checkbox, file upload) → manual payment (method, instructions, payment info/TXID, proof upload) → review/consent; idempotency keys; saved local drafts with a Home resume/discard banner.
- Registration detail: status/payment badges, payment resubmission form, payment history, ticket CTA when confirmed, answers summary, cancel registration.
- Certificates: certificate status card and authenticated PDF download + system share/preview sheet.
- Feedback: per-event feedback form with rating, text, single-choice and multi-choice questions; one submission per registration.
- Attendance history screen listing checked-in events (QR/manual).
- Push notifications: backend token registration/unregistration, Expo token refresh listener, notification deep links (event/registration/alerts), Android channel setup.
- Staff/admin operations (Phase 4A): role-scoped event picker, HOD/final event approvals queue, event registrations list with filters/search/approve/reject, payments configuration summary + submissions queue, payment review screen (proof preview, verify, reject, request resubmission, under-review, Send Ticket), QR check-in scanner with manual token entry, event reports with CSV export, and my committees with task status updates.
- Event management (Phase 4B): managed events list with search/status filters, create/edit event form with native date-time pickers, category/department selectors, registration/attendance toggles, manual payment configuration, lifecycle actions (submit, HOD/final approve/reject, publish, complete, cancel, archive), status history, and links to event operations.
- Certificate administration: per-event certificate config, eligible roster, single/bulk issue, download/share, revoke with reason, and reissue.
- Venues & allocations: catalogue list with booking state, allocation queue with approve/reject/cancel, and HOD room request flow.
- Administration: user directory/search with activate/deactivate, department list with status toggle, and category enable/disable.
- Foldable & responsive layouts: window size classes (compact/medium/expanded) switch between bottom tabs, navigation rail and two-pane master/detail; two-column event/committee/event-picker grids on unfolded screens; side-by-side scanner + controls layout on wide/flex displays.
- Native foldable bridge (`modules/foldable`): Android Jetpack WindowManager module exposes hinge bounds/ratio, fold state (FLAT/HALF_OPENED) and orientation; the scanner switches to a hinged split layout (row for vertical hinge, top/bottom for horizontal flex mode). Gracefully falls back to window-size classes in Expo Go.
- Navigation matched to the appnav reference while keeping the KYAU theme and first-version center button: opaque floating rounded tab bar lifted above the system navigation inset, #0AA06B active state and bottom indicator, raised center app-logo button (white ring, brand gradient, logo↔X morph), blurred/dimmed backdrop (`expo-blur`), and a swipeable circular quick-action spinner — icons orbit the arc around the center cursor as you drag, with the next icon entering while the previous exits; pager arrows spin one step, dots spring-animate, and labels use the app's deep-green pills. Gestures and spring snaps run on the UI thread (`react-native-gesture-handler` + worklets); wheel items are pre-mounted and memoized for instant open and smooth motion. Microinteractions include staggered arc entrances, momentum snap-back, dot spring transitions, tab icon/indicator springs, and haptics.
- Premium motion: Reanimated screen fade transitions, staggered event-card entrances, animated radial quick menu, spring press states and haptic feedback on buttons/tabs/quick actions.
- Brand assets/icons/splash and EAS build profiles (`eas.json`).

Planned next (see the mobile development plan):
- Phase 2: verify push delivery end-to-end on a development build (needs EAS/FCM/APNs credentials).
- Build a development client (`npx eas-cli@latest build --profile development --platform android`) to load the local foldable native module and test push notifications on a physical device.

## Push notifications setup

1. Create an Expo/EAS project and set `EXPO_PUBLIC_EAS_PROJECT_ID` (or run `npx eas-cli@latest init`).
2. Remote push on Android requires a **development build** (not Expo Go): `npx eas-cli@latest build --profile development --platform android`.
3. Add FCM v1 credentials for Android and APNs key for iOS in EAS.
4. Backend registers device tokens at `POST /api/v1/notifications/push-tokens` and dispatches through Expo Push Service (optional `EXPO_ACCESS_TOKEN`).

## Project structure

```
src/
  app/
    (auth)/login.tsx
    (app)/_layout.tsx          # auth guard + push bridge
    (app)/(shell)/             # home, tickets, manage, alerts, profile
    (app)/event/[id].tsx
  api/                         # axios client + endpoint modules
  auth/                        # auth context + secure token store
  components/                  # ui primitives, events, navigation
  config/env.ts                # EXPO_PUBLIC_API_URL config
  lib/                         # formatting/status helpers
  navigation/config.ts         # role-aware tabs + quick actions
  notifications/               # expo-notifications registration/deep links
  permissions/                 # permission matching + scoped checks
  theme/                       # design tokens
  types/                       # API types
```
