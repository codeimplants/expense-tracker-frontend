const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const appEnv = require('./scripts/lib/app-env.cjs');

/** Each module runs when it is first used instead of at launch, so the app opens faster. */
module.exports = mergeConfig(getDefaultConfig(__dirname), {
  // The API's address is written into the code, so a new address must not reuse old compiled files.
  cacheVersion: `api:${JSON.stringify(appEnv(process.env.NODE_ENV === 'production').defines)}`,
  transformer: { getTransformOptions: async () => ({ transform: { experimentalImportSupport: false, inlineRequires: true } }) },
});
