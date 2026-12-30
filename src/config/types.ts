export type AppEnv = 'dev' | 'prod';

/** Everything the app needs to know about its surroundings. An empty value means "not set". */
export interface AppConfig {
  APP_ENV: AppEnv;
  /** Where the API is: https, and without a slash at the end. */
  API_BASE_URL: string;

  // Nexus: version checks, maintenance messages and usage figures. Empty: the API's own settings are used.
  NEXUS_API_URL: string;
  /** The SDK key of this app in Nexus. It is inside every copy of the app, so it is not a secret. */
  NEXUS_API_KEY: string;

  // Shown under Help and support. Empty: the API's own settings are used, and without those the row is left out.
  SUPPORT_EMAIL: string;
  /** With the country code, such as +919876543210. */
  SUPPORT_PHONE: string;
  /** With the country code and only digits, such as 919876543210. */
  SUPPORT_WHATSAPP: string;

  // Where "Update" sends people. Empty: the address from Nexus, or this app's page in Google Play.
  PLAY_STORE_URL: string;
  APP_STORE_URL: string;
}
