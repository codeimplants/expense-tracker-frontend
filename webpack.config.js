const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const CompressionPlugin = require('compression-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const webpack = require('webpack');
const appEnv = require('./scripts/lib/app-env.cjs');

const at = (...parts) => path.resolve(__dirname, ...parts);
const PORT = 8083;

/** One version number for the phone app and the web app. */
const gradle = fs.readFileSync(at('android/app/build.gradle'), 'utf8');
const version = /versionName\s+"([^"]+)"/.exec(gradle)?.[1] ?? '0.0.0';
const build = /versionCode\s+(\d+)/.exec(gradle)?.[1] ?? '0';

const filesIn = (dir, under = '') => fs.readdirSync(path.join(dir, under), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? filesIn(dir, path.posix.join(under, f.name)) : [path.posix.join(under, f.name)]));
/** Copies public/ as it is, and writes the service worker with this build's list of files. */
class StaticFiles {
  apply(compiler) {
    const { Compilation, sources } = webpack;
    compiler.hooks.thisCompilation.tap('StaticFiles', (compilation) => {
      compilation.hooks.processAssets.tap({ name: 'StaticFiles', stage: Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL }, () => {
        for (const file of filesIn(at('public'))) if (file !== 'index.html') compilation.emitAsset(file, new sources.RawSource(fs.readFileSync(at('public', file))));
      });
      if (compiler.options.mode !== 'production') return;
      // After index.html is written, and before the files are compressed.
      compilation.hooks.processAssets.tap({ name: 'StaticFiles', stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_HASH + 1 }, () => {
        const entry = new Set([...compilation.entrypoints.values()].flatMap((e) => e.getFiles()));
        const names = Object.keys(compilation.assets).filter((f) => !/\.(map|txt|gz|br)$/.test(f) && f !== 'index.html');
        const first = names.filter((f) => entry.has(f) || f.startsWith('fonts/') || f === 'icons/icon-192.png');
        const later = names.filter((f) => !first.includes(f));
        const url = (f) => `/${f}`;
        const worker = fs.readFileSync(at('src/web/sw.js'), 'utf8')
          .replace("'__BUILD_ID__'", JSON.stringify(compilation.hash)).replace('__FIRST__', JSON.stringify(['/', ...first.map(url)])).replace('__LATER__', JSON.stringify(later.map(url)));
        compilation.emitAsset('sw.js', new sources.RawSource(worker));
      });
    });
  }
}

module.exports = (env, { mode = 'development' } = {}) => {
  const production = mode === 'production';
  // `--env app=dev` picks a file in src/config/environments, and `--env local` uses the API on this computer.
  // Without an address, a finished build uses the site it is on.
  const { defines } = appEnv(production, env?.app, env?.local ? 'http://localhost:4003' : undefined);
  return {
    mode,
    entry: at('index.web.js'),
    devtool: production ? (process.env.SOURCE_MAPS ? 'hidden-source-map' : false) : 'eval-cheap-module-source-map',
    output: {
      path: at('dist'), publicPath: '/', clean: true, hashFunction: 'xxhash64',
      // The name changes with the content, so browsers can keep these files for a year.
      filename: production ? 'static/js/[name].[contenthash:12].js' : 'static/js/[name].js', chunkFilename: production ? 'static/js/[name].[contenthash:12].js' : 'static/js/[name].js',
      // A page that doesn't arrive offers "Try again" after 20 seconds, instead of a spinner for two minutes.
      chunkLoadTimeout: 20_000,
    },
    cache: { type: 'filesystem', buildDependencies: { config: [__filename] }, version: mode },
    resolve: {
      extensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js', '.mjs', '.json'],
      alias: {
        '@app/contract$': at('src/shared/contract/index.ts'), '@app/money$': at('src/shared/money/index.ts'), '@app/data$': at('src/data/index.ts'), '@app/data': at('src/data'), '@app/ui$': at('src/ui/index.ts'), '@app/nav$': at('src/nav/index.tsx'),
        '@app/sdk$': at('src/sdk/index.ts'), '@': at('src'),
        'react-native$': 'react-native-web', react: at('node_modules/react'), 'react-dom': at('node_modules/react-dom'),
        // Parts of the CodeImplants packages that only work on a phone.
        '@react-native-firebase/analytics': at('src/web/firebase.js'), '@react-native-community/netinfo': false, '@react-native-async-storage/async-storage': false,
        'expo-application': false, 'expo-constants': false, 'react-native-device-info': false,
      },
    },
    module: {
      rules: [
        { test: /\.m?[jt]sx?$/, resolve: { fullySpecified: false }, type: 'javascript/auto' },
        { test: /\.(png|jpe?g|gif|webp)$/, type: 'asset', generator: { filename: 'static/media/[name].[contenthash:12][ext]' }, parser: { dataUrlCondition: { maxSize: 2048 } } },
        // These only define things, so what the web app does not use is left out.
        { test: /node_modules[\\/](@codeimplants|lucide-react-native|axios)[\\/]/, sideEffects: false },
        {
          test: /\.m?[jt]sx?$/, exclude: /node_modules[\\/](core-js|@babel[\\/]runtime|react-dom|react|scheduler|zod|qrcode)[\\/]/,
          use: {
            loader: 'babel-loader',
            options: {
              configFile: false, babelrc: false, cacheDirectory: true, sourceType: 'unambiguous',
              presets: [
                ['@babel/preset-env', { targets: { chrome: '87', edge: '88', firefox: '85', safari: '14.1', ios: '14.5', samsung: '14' }, bugfixes: true, modules: false }],
                ['@babel/preset-react', { runtime: 'automatic', development: !production }], ['@babel/preset-typescript', { onlyRemoveTypeImports: true }],
              ],
              plugins: ['react-native-web', '@babel/plugin-transform-runtime'],
            },
          },
        },
      ],
    },
    optimization: {
      ...(production ? { runtimeChunk: 'single', moduleIds: 'deterministic' } : {}),
      splitChunks: {
        chunks: 'all',
        cacheGroups: {
          // Libraries change less often than the app, so an update of the app leaves them as they are.
          react: { test: /[\\/]node_modules[\\/](react|react-dom|react-native-web|scheduler|styleq|inline-style-prefixer|css-in-js-utils|fbjs|@react-native)[\\/]/, name: 'react', chunks: 'initial', priority: 30 },
          libraries: { test: /[\\/]node_modules[\\/]/, name: 'libraries', chunks: 'initial', priority: 20 },
        },
      },
    },
    plugins: [
      new webpack.DefinePlugin({
        __DEV__: JSON.stringify(!production), ...Object.fromEntries(Object.entries(defines).map(([k, v]) => [k, JSON.stringify(v)])), __APP_VERSION__: JSON.stringify(version), __APP_BUILD__: JSON.stringify(build), 'process.env.EXPO_OS': JSON.stringify('web'),
      }),
      new webpack.ProvidePlugin({ process: 'process/browser' }),
      new HtmlWebpackPlugin({ template: at('public/index.html'), scriptLoading: 'defer', ...(production ? { minify: { collapseWhitespace: true, removeComments: true, minifyCSS: true } } : {}) }),
      new webpack.NormalModuleReplacementPlugin(/[\\/]createLucideIcon\.m?js$/, at('src/web/lucide-icon.js')),
      new StaticFiles(),
      ...(production ? [
        // nginx sends these ready-made files, which are smaller than what it would compress for each visitor.
        new CompressionPlugin({ test: /\.(js|html|webmanifest)$/, threshold: 1024, algorithm: 'gzip', compressionOptions: { level: 9 }, filename: '[path][base].gz' }),
        new CompressionPlugin({ test: /\.(js|html|webmanifest)$/, threshold: 1024, algorithm: 'brotliCompress', compressionOptions: { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }, filename: '[path][base].br' }),
      ] : []),
    ],
    performance: { hints: production ? 'warning' : false, maxEntrypointSize: 1_300_000, maxAssetSize: 800_000 },
    devServer: { port: PORT, hot: true, historyApiFallback: true, client: { overlay: { runtimeErrors: false } } },
  };
};
