import { lazyScreen, type LazyScreen } from '@/nav/lazy';

/** Every page loads on its own, so the app opens with only the code of its first page. */
export const screens: Record<string, LazyScreen> = {
  Groups: lazyScreen(() => import('@/screens/groups')),
  Settle: lazyScreen(() => import('@/screens/settle')),
  Khata: lazyScreen(() => import('@/screens/khata')),
  KhataPage: lazyScreen(() => import('@/screens/khata-page')),
  KhataNew: lazyScreen(() => import('@/screens/khata-new')),
  KhatasDeleted: lazyScreen(() => import('@/screens/khatas-deleted')),
  KhataEdit: lazyScreen(() => import('@/screens/khata-edit')),
  Friends: lazyScreen(() => import('@/screens/friends')),
  Activity: lazyScreen(() => import('@/screens/activity')),
  Account: lazyScreen(() => import('@/screens/account')),
  SignIn: lazyScreen(() => import('@/screens/sign-in')),
  SignInPhone: lazyScreen(() => import('@/screens/sign-in-phone')),
  SignUp: lazyScreen(() => import('@/screens/sign-in-phone')),
  Forgot: lazyScreen(() => import('@/screens/sign-in-phone')),
  ResetPassword: lazyScreen(() => import('@/screens/sign-in-phone')),
  SignedIn: lazyScreen(() => import('@/screens/signed-in')),
  Join: lazyScreen(() => import('@/screens/join')),
  Bill: lazyScreen(() => import('@/screens/bill')),
  ExpenseNew: lazyScreen(() => import('@/screens/expense-new')),
  Expense: lazyScreen(() => import('@/screens/expense')),
  ExpenseEdit: lazyScreen(() => import('@/screens/expense-edit')),
  Explain: lazyScreen(() => import('@/screens/explain')),
  FriendNew: lazyScreen(() => import('@/screens/friend-new')),
  Friend: lazyScreen(() => import('@/screens/friend')),
  FriendEdit: lazyScreen(() => import('@/screens/friend-edit')),
  FriendSettle: lazyScreen(() => import('@/screens/friend-settle')),
  GroupNew: lazyScreen(() => import('@/screens/group-new')),
  GroupsDeleted: lazyScreen(() => import('@/screens/groups-deleted')),
  Group: lazyScreen(() => import('@/screens/group')),
  GroupBalances: lazyScreen(() => import('@/screens/group-balances')),
  GroupCategories: lazyScreen(() => import('@/screens/group-categories')),
  GroupConvert: lazyScreen(() => import('@/screens/group-convert')),
  GroupEdit: lazyScreen(() => import('@/screens/group-edit')),
  GroupHistory: lazyScreen(() => import('@/screens/group-history')),
  GroupImport: lazyScreen(() => import('@/screens/group-import')),
  GroupInvite: lazyScreen(() => import('@/screens/group-invite')),
  GroupMember: lazyScreen(() => import('@/screens/group-member')),
  GroupMembers: lazyScreen(() => import('@/screens/group-members')),
  GroupNotes: lazyScreen(() => import('@/screens/group-notes')),
  GroupRates: lazyScreen(() => import('@/screens/group-rates')),
  GroupRecurring: lazyScreen(() => import('@/screens/group-recurring')),
  GroupSettings: lazyScreen(() => import('@/screens/group-settings')),
  GroupSettle: lazyScreen(() => import('@/screens/group-settle')),
  GroupTotals: lazyScreen(() => import('@/screens/group-totals')),
  Live: lazyScreen(() => import('@/screens/live')),
  Notifications: lazyScreen(() => import('@/screens/notifications')),
  Profile: lazyScreen(() => import('@/screens/profile')),
  Security: lazyScreen(() => import('@/screens/security')),
  Remind: lazyScreen(() => import('@/screens/remind')),
  Ask: lazyScreen(() => import('@/screens/ask')),
  Spending: lazyScreen(() => import('@/screens/spending')),
  Search: lazyScreen(() => import('@/screens/search')),
  Sync: lazyScreen(() => import('@/screens/sync')),
  DeleteAccount: lazyScreen(() => import('@/screens/delete-account')),
  NotFound: lazyScreen(() => import('@/screens/not-found')),
};

/** Once the app is idle, the other pages load one after another, so opening one never waits and works offline. */
export function preloadScreens(first: readonly string[]): () => void {
  let stop = false;
  const order = [...first, ...Object.keys(screens).filter((k) => !first.includes(k))];
  const t = setTimeout(() => void (async () => {
    for (const name of order) {
      if (stop) return;
      await screens[name]?.preload().catch(() => {});
    }
  })(), 1500);
  return () => { stop = true; clearTimeout(t); };
}
