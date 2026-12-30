/** For the phone app. The web build has its own settings in webpack.config.js. */
const appEnv = require('./scripts/lib/app-env.cjs');

module.exports = (api) => {
  const production = api.env('production');
  const { name, apiUrl, local, defines } = appEnv(production);
  api.cache.using(() => `${production}|${name}|${apiUrl}`);
  // A phone app without the server's address could not do anything, so the build stops here.
  if (production && !(local ? /^https?:\/\/./ : /^https:\/\/./).test(apiUrl)) throw new Error(`This build needs the https address of the ${name} API. Set API_BASE_URL in src/config/environments.`);
  return {
    presets: ['module:@react-native/babel-preset'],
    plugins: [
      '@babel/plugin-transform-export-namespace-from', // zod uses "export * as", which the preset leaves as it is
      ['module-resolver', { alias: { '@app/contract': './src/shared/contract', '@app/money': './src/shared/money', '@app/data': './src/data', '@app/ui': './src/ui', '@app/nav': './src/nav', '@app/sdk': './src/sdk', '^@/(.+)': './src/\\1' } }],
      ({ types: t }) => ({ visitor: { Identifier(path) { if (Object.hasOwn(defines, path.node.name) && path.isReferencedIdentifier()) path.replaceWith(t.stringLiteral(defines[path.node.name])); } } }),
    ],
  };
};
