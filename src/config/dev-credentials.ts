import { parseTestAccounts } from './test-accounts';

export interface DevCredential {
  role: string;
  name?: string;
  /** Email or student ID. */
  login: string;
  password: string;
  note?: string;
  icon: 'shield-checkmark-outline' | 'business-outline' | 'people-outline' | 'school-outline' | 'person-outline';
}

const ROLE_ICONS: Record<string, DevCredential['icon']> = {
  'super admin': 'shield-checkmark-outline',
  admin: 'business-outline',
  hod: 'people-outline',
  faculty: 'school-outline',
};

// Accounts for a test build against the live server. They come from the
// environment, never from the code, because the repository is public.
const configured: DevCredential[] = parseTestAccounts(
  process.env.EXPO_PUBLIC_TEST_ACCOUNTS,
).map((account) => ({
  ...account,
  icon: ROLE_ICONS[account.role.toLowerCase()] ?? 'person-outline',
}));

// Local database accounts: left out of release builds.
const local: DevCredential[] = __DEV__
  ? [
      {
        role: 'Super Admin',
        name: 'System Admin',
        login: 'admin@kyau.edu.bd',
        password: 'ChangeMe12345',
        note: 'Management only · full system access',
        icon: 'shield-checkmark-outline',
      },
      {
        role: 'Admin',
        name: 'University Admin',
        login: 'universityadmin@kyau.edu.bd',
        password: 'DevPass12345',
        note: 'Management only · university-wide events',
        icon: 'business-outline',
      },
      {
        role: 'HOD',
        name: 'CSE Head of Department',
        login: 'hod@kyau.edu.bd',
        password: 'DevPass12345',
        note: 'Department admin · CSE',
        icon: 'people-outline',
      },
      {
        role: 'Faculty',
        name: 'CSE Faculty',
        login: 'faculty@kyau.edu.bd',
        password: 'DevPass12345',
        note: 'Department staff · CSE',
        icon: 'school-outline',
      },
      {
        role: 'Student',
        name: 'Dev Student',
        login: 'student@kyau.edu.bd',
        password: 'DevPass12345',
        note: 'Participant · ID DEV-2021001',
        icon: 'person-outline',
      },
    ]
  : [];

export const DEV_CREDENTIALS = configured.length ? configured : local;
