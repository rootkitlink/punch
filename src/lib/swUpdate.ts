/**
 * Обновление service worker: новая версия не встаёт сама, а ждёт согласия пользователя.
 * Приложение узнаёт о готовом обновлении по событию SW_UPDATE_EVENT и показывает плашку.
 */
export const SW_UPDATE_EVENT = 'punch:sw-update';

let waitingWorker: ServiceWorker | null = null;
let lastNotified: ServiceWorker | null = null;

export function isUpdateAvailable(): boolean {
  return waitingWorker !== null;
}

function notify(available: boolean): void {
  window.dispatchEvent(new CustomEvent<boolean>(SW_UPDATE_EVENT, { detail: available }));
}

function markWaiting(worker: ServiceWorker): void {
  waitingWorker = worker;
  if (lastNotified === worker) return;
  lastNotified = worker;
  notify(true);
}

/** Отправляет новому воркеру команду взять управление; после controllerchange страница перезагрузится. */
export function applySwUpdate(): void {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    return;
  }
  window.location.reload();
}

export function initServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI).href;
    navigator.serviceWorker
      .register(swUrl, { updateViaCache: 'none' })
      .then((reg) => {
        const syncWaiting = () => {
          if (navigator.serviceWorker.controller && reg.waiting) markWaiting(reg.waiting);
        };

        const watchWorker = (worker: ServiceWorker | null) => {
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) markWaiting(worker);
          });
        };

        reg.addEventListener('updatefound', () => watchWorker(reg.installing));
        watchWorker(reg.installing);
        // register() мог разрешиться уже после события updatefound — проверяем состояние вручную.
        syncWaiting();
        window.setTimeout(syncWaiting, 800);
        window.setTimeout(syncWaiting, 2500);

        // Проверяем обновление, когда пользователь возвращается в приложение, и раз в минуту.
        const checkUpdate = () => {
          if (document.visibilityState !== 'visible') return;
          reg.update()
            .then(syncWaiting)
            .catch(() => undefined);
        };
        document.addEventListener('visibilitychange', checkUpdate);
        window.addEventListener('focus', checkUpdate);
        window.addEventListener('online', checkUpdate);
        window.setInterval(checkUpdate, 60_000);
      })
      .catch((error) => {
        console.warn('Сервис-воркер не зарегистрирован', error);
      });
  });
}
