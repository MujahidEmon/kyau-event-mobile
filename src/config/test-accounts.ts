export interface TestAccount {
  role: string;
  login: string;
  password: string;
}

/**
 * Parse the login screen's test accounts from one setting:
 *   Role|email or student ID|password;Role|email or student ID|password
 * Incomplete entries are skipped. A password can't contain "|" or ";".
 */
export function parseTestAccounts(raw: string | undefined): TestAccount[] {
  return (raw ?? '')
    .split(';')
    .map((entry) => entry.split('|').map((part) => part.trim()))
    .filter((parts) => parts.length === 3 && parts.every(Boolean))
    .map(([role, login, password]) => ({ role, login, password }));
}
