export interface DevCredential {
  role: string;
  name: string;
  email: string;
  password: string;
  note?: string;
  icon: 'shield-checkmark-outline' | 'business-outline' | 'people-outline' | 'school-outline' | 'person-outline';
}

export const DEV_CREDENTIALS: DevCredential[] = [
  {
    role: 'Super Admin',
    name: 'System Admin',
    email: 'admin@kyau.edu.bd',
    password: 'ChangeMe12345',
    note: 'Management only · full system access',
    icon: 'shield-checkmark-outline',
  },
  {
    role: 'Admin',
    name: 'University Admin',
    email: 'universityadmin@kyau.edu.bd',
    password: 'DevPass12345',
    note: 'Management only · university-wide events',
    icon: 'business-outline',
  },
  {
    role: 'HOD',
    name: 'CSE Head of Department',
    email: 'hod@kyau.edu.bd',
    password: 'DevPass12345',
    note: 'Department admin · CSE',
    icon: 'people-outline',
  },
  {
    role: 'Faculty',
    name: 'CSE Faculty',
    email: 'faculty@kyau.edu.bd',
    password: 'DevPass12345',
    note: 'Department staff · CSE',
    icon: 'school-outline',
  },
  {
    role: 'Student',
    name: 'Dev Student',
    email: 'student@kyau.edu.bd',
    password: 'DevPass12345',
    note: 'Participant · ID DEV-2021001',
    icon: 'person-outline',
  },
];
