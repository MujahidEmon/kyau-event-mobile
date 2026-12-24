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

`.env.example` points to the live backend. For a local backend, change `EXPO_PUBLIC_API_URL` in `.env.local` (must end in `/api/v1`) and restart with `npx expo start --clear`:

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
- Screens: role-aware Home dashboard + event discovery, Event detail, My Tickets (fixed signed QR, same QR as the ticket email), Alerts (mark read/all read), Profile, Manage hub (permission-filtered work areas).
- Registration flow: multi-step details → dynamic form fields (text, textarea, number, date, select, multiselect, checkbox, file upload) → manual payment (method, instructions, payment info/TXID, proof upload) → review/consent; idempotency keys; saved local drafts with a Home resume/discard banner.
- Registration detail: status/payment badges, payment resubmission form, payment history, ticket CTA when confirmed, answers summary, cancel registration.
- Certificates: certificate status card and authenticated PDF download + system share/preview sheet.
- Feedback: per-event feedback form with rating, text, single-choice and multi-choice questions; one submission per registration.
- Attendance history screen listing checked-in events (QR/manual).
- Push notifications: backend token registration/unregistration, Expo token refresh listener, notification deep links (event/registration/alerts), Android channel setup.
- Staff/admin operations (Phase 4A): role-scoped event picker, HOD/final event approvals queue, event registrations list with filters/search/approve/reject, payments configuration summary + submissions queue with verify-all-pending bulk action and per-row Send Ticket, payment review screen (proof preview, verify-and-approve, reject, request resubmission, under-review, Send Ticket), QR check-in scanner with manual token entry, event reports with CSV export, and my committees with task status updates.
- Event management (Phase 4B): managed events list with search/status filters, create/edit event form with native date-time pickers, category/department selectors, registration/attendance toggles, manual payment configuration, lifecycle actions (submit, HOD/final approve/reject, publish, complete, cancel, archive), status history, and links to event operations.
- Certificate administration: per-event certificate config, eligible roster, single/bulk issue, download/share, revoke with reason, and reissue.
- Venues & allocations: catalogue list with booking state, allocation queue with approve/reject/cancel, and HOD room request flow.
- Administration: user directory/search with activate/deactivate, department list with status toggle, and category enable/disable.
- Foldable & responsive layouts: window size classes (compact/medium/expanded) switch between bottom tabs, navigation rail and two-pane master/detail; two-column event/committee/event-picker grids on unfolded screens; side-by-side scanner + controls layout on wide/flex displays.
- Native foldable bridge (`modules/foldable`): Android Jetpack WindowManager module exposes hinge bounds/ratio, fold state (FLAT/HALF_OPENED) and orientation; the scanner switches to a hinged split layout (row for vertical hinge, top/bottom for horizontal flex mode). Gracefully falls back to window-size classes in Expo Go.
- Visited tabs stay alive (`(app)/(shell)/_layout.tsx`): scroll position is kept, hidden tabs pause, and stale data is refetched on return. Every page in `(shell)` must be listed there or it will not show.
- Private photos load through `MediaImage` (`expo-image`, cached on the device, cleared at sign-out). Photo uploads open a crop step: square for profile pictures, 16:9 for event covers, free-form for payment proofs and registration photos. iOS can only crop to a square, so free-form photos are used uncropped there.
- Navigation matched to the appnav reference while keeping the KYAU theme and first-version center button: opaque floating rounded tab bar lifted above the system navigation inset, #0AA06B active state and bottom indicator, raised center app-logo button (white ring, brand gradient, logo↔X morph), blurred/dimmed backdrop (`expo-blur`), and a swipeable circular quick-action spinner — icons orbit the arc around the center cursor as you drag, with the next icon entering while the previous exits; pager arrows spin one step, dots spring-animate, and labels use the app's deep-green pills. Gestures and spring snaps run on the UI thread (`react-native-gesture-handler` + worklets); wheel items are pre-mounted and memoized for instant open and smooth motion. Microinteractions include staggered arc entrances, momentum snap-back, dot spring transitions, tab icon/indicator springs, and haptics.
- Premium motion: Reanimated screen fade transitions, staggered event-card entrances, animated radial quick menu, spring press states and haptic feedback on buttons/tabs/quick actions.
- Brand assets/icons/splash and EAS build profiles (`eas.json`).

Planned next (needs your Expo/EAS + Firebase accounts):
- Create/link the EAS project, configure FCM (Android) and APNs (iOS), then build the development client to verify push delivery and the native foldable module on a device.

## Push notifications + development build setup

`expo-dev-client` is already installed. `eas.json` contains `development`, `preview`, and `production` profiles.

1. Log in and link the Expo project:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init
   ```
   This writes `extra.eas.projectId` into `app.json`; also set `EXPO_PUBLIC_EAS_PROJECT_ID` in `.env.local` (or EAS environment) to the same id. Push tokens cannot be issued without it.
2. Firebase/FCM (Android): create a Firebase project, add an Android app with package `bd.edu.kyau.events`, download `google-services.json` into this directory (git-ignored), and configure **FCM V1** credentials in EAS (`npx eas-cli@latest credentials`). iOS (optional): add the iOS app with bundle id `bd.edu.kyau.events` and upload an APNs key in EAS credentials.
3. Point production/preview builds at the deployed API: replace `https://your-backend.example.com/api/v1` in `eas.json` with the Render/Hosted API URL (e.g. `https://kyau-event-api.onrender.com/api/v1`). `development` has no env override so the Metro dev server reads `.env.local`.
4. Build and run the Android development client (required for remote push and the native Android foldable module):
   ```bash
   npx eas-cli@latest build --profile development --platform android
   # install the APK on the phone, then:
   npx expo start --dev-client
   ```
5. Verify: sign in, allow notifications, confirm the token appears in backend `push_tokens`, trigger a notification and test tap deep links (`/alerts`, `/event/:id`, `/registration/:id`). Then build production with `npx eas-cli@latest build --profile production --platform android`.
6. Backend registers tokens at `POST /api/v1/notifications/push-tokens` and dispatches through Expo Push Service (optional `EXPO_ACCESS_TOKEN`).

Expo Go still works for UI development (window-size-class fallback for foldables), but Android remote push and the native hinge module require the development/production build.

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
