import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/onest';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Регистрируем сервис-воркер только в продакшен-сборке (на GitHub Pages / в предпросмотре сборки).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI).href;
    navigator.serviceWorker
      .register(swUrl, { updateViaCache: 'none' })
      .then((reg) => {
        // Проверяем обновление, когда пользователь возвращается в приложение.
        const checkUpdate = () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
        };
        document.addEventListener('visibilitychange', checkUpdate);
        window.addEventListener('focus', checkUpdate);
        window.addEventListener('online', checkUpdate);
      })
      .catch((error) => {
        console.warn('Сервис-воркер не зарегистрирован', error);
      });
  });

  // Когда новая версия service worker берёт управление, один раз перезагружаем страницу,
  // чтобы сразу показать свежую оболочку. На первом визите (без контроллера) не перезагружаем.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });
}
