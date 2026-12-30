import { AppRegistry } from 'react-native';
import app from './app.json';
import Root from './src/app/root';

// Safari on iPhone zooms in on a field with small text. This stops that, and people can still zoom with two fingers there.
if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
  const view = document.querySelector('meta[name=viewport]');
  view?.setAttribute('content', `${view.content}, maximum-scale=1`);
}

AppRegistry.registerComponent(app.name, () => Root);
AppRegistry.runApplication(app.name, { rootTag: document.getElementById('root') });

// The offline copy is made after the first page is on screen, so it never slows down opening the app.
if (!__DEV__ && 'serviceWorker' in navigator) {
  const later = window.requestIdleCallback ?? ((run) => setTimeout(run, 2000));
  later(() => {
    navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then((worker) => {
      // The other pages follow, unless the visitor asked the browser to save data.
      if (!navigator.connection?.saveData) worker.active?.postMessage('keep-rest');
    }).catch(() => {});
  }, { timeout: 5000 });
}
