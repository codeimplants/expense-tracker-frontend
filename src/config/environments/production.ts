import type { AppConfig } from '../types';

export const production: AppConfig = {
  APP_ENV: 'prod',
  // The real server, such as 'https://api.example.com'.
  // The build scripts read this line too, so only change the text between the quotes.
  API_BASE_URL: '',
  NEXUS_API_URL: '',
  NEXUS_API_KEY: '',
  SUPPORT_EMAIL: '',
  SUPPORT_PHONE: '',
  SUPPORT_WHATSAPP: '',
  PLAY_STORE_URL: '',
  APP_STORE_URL: '',
};
