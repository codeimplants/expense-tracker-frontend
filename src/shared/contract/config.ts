/**
 * The app's own name lives here and in expense-frontend/app.json, android/ and ios/.
 * Web links and the app scheme are built from it.
 */
export const APP_NAME = 'Expense Manager';
export const APP_SCHEME = 'expensemanager';
export const APP_SLUG = 'expense-manager';
/** Must match the Android application ID and the app's package name in Nexus. */
export const APP_PACKAGE = 'com.codeimplants.expensemanager';

export const LIMITS = {
  attachmentBytes: 8 * 1024 * 1024,
  attachmentTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  groupMembers: 60,
  inviteDays: 14,
  /** How long somebody who was not let into a group waits before asking again. */
  askAgainHours: 24,
  /** How long a deleted group can be brought back. After that it is erased with everything in it. */
  restoreDays: 90,
  /** How long a deleted khata can be brought back. */
  khataRestoreDays: 30,
  liveSplitHours: 24,
  /** Rows in one page of a list. */
  page: 50,
  importRows: 500,
  batch: 200,
};
