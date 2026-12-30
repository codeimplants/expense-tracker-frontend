import { development } from './environments/development';
import { production } from './environments/production';
import type { AppConfig, AppEnv } from './types';

/** Filled in by babel.config.js and webpack.config.js from APP_ENV. Without it, a finished build is prod and everything else is dev. */
declare const __APP_ENV__: AppEnv;
/** The same name in a form the build scripts can find inside a finished app. */
declare const __BUILD_MARK__: string;

const configs: Record<AppEnv, AppConfig> = { dev: development, prod: production };

export const Config: AppConfig = configs[__APP_ENV__];
export const { APP_ENV, API_BASE_URL, NEXUS_API_URL, NEXUS_API_KEY, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_WHATSAPP, PLAY_STORE_URL, APP_STORE_URL } = Config;
export const BUILD_MARK: string = __BUILD_MARK__;
export default Config;
