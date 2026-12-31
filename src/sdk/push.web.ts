import type { PushAnswer, PushNews } from './push';

export type { PushAnswer, PushNews } from './push';
const never = () => () => {};
/** Browsers get their news inside the app. */
export const push = {
  supported: false,
  allowed: async (): Promise<boolean> => false,
  ask: async (): Promise<PushAnswer> => 'no',
  token: async (): Promise<string> => '',
  forget: async (): Promise<void> => {},
  onToken: never as (f: (token: string) => void) => () => void,
  onNews: never as (f: (n: PushNews) => void) => () => void,
  onOpen: never as (f: (n: PushNews) => void) => () => void,
};
