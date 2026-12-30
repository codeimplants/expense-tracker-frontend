// Which server a build talks to. The Babel, Metro and webpack settings all ask here, so they cannot disagree.
// `node scripts/lib/app-env.cjs dev` prints the address written in src/config.
const fs = require('node:fs');
const path = require('node:path');

const FILES = { dev: 'development', prod: 'production' };
function addressOf(name) {
  const file = path.join(__dirname, '../../src/config/environments', `${FILES[name]}.ts`);
  const found = /^\s*API_BASE_URL:[^'"\n]*(['"])(.*?)\1/m.exec(fs.readFileSync(file, 'utf8'));
  if (!found) throw new Error(`${file} must have a line like: API_BASE_URL: 'https://api.example.com',`);
  if (found[2].endsWith('/')) throw new Error(`Take the last "/" off API_BASE_URL in ${file}.`);
  return found[2];
}

/** APP_ENV picks one. LOCAL_API_URL makes dev use the API on this computer. */
module.exports = function appEnv(production, chosen = process.env.APP_ENV, local = process.env.LOCAL_API_URL) {
  const name = chosen || (production ? 'prod' : 'dev');
  if (!Object.hasOwn(FILES, name)) throw new Error(`APP_ENV must be dev or prod (got "${name}").`);
  const localUrl = name === 'dev' ? (local ?? '').replace(/\/$/, '') : '';
  const apiUrl = localUrl || addressOf(name);
  if (production && chosen && !apiUrl) throw new Error(`Set API_BASE_URL in src/config/environments/${FILES[name]}.ts first.`);
  return { name, apiUrl, local: !!localUrl, defines: { __APP_ENV__: name, __LOCAL_API_URL__: localUrl, __BUILD_MARK__: `app-env:${name};` } };
};
if (require.main === module) process.stdout.write(addressOf(process.argv[2]));
