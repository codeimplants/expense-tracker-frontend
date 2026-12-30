import type { AppConfig } from '../types';

/** Filled in at build time when the API on this computer is used instead of the dev server. */
declare const __LOCAL_API_URL__: string;

export const development: AppConfig = {
  APP_ENV: 'dev',
  // The dev server, such as 'https://dev.api.example.com'. While it is empty, the API on this computer is used.
  // The build scripts read this line too, so only change the text between the quotes.
  API_BASE_URL: __LOCAL_API_URL__ || '',
  NEXUS_API_URL: '',
  NEXUS_API_KEY: '',
  SUPPORT_EMAIL: '',
  SUPPORT_PHONE: '',
  SUPPORT_WHATSAPP: '',
  PLAY_STORE_URL: '',
  APP_STORE_URL: '',
};
