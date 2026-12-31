import type { Profile } from '@app/contract';
import { Store } from './store';

export type SessionState = { status: 'loading' | 'signedOut'; profile: null } | { status: 'signedIn'; profile: Profile };
export const session = new Store<SessionState>({ status: 'loading', profile: null });
export const me = (): Profile | null => session.get().profile;
