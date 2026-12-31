// Индикатор готовности offline-кэша в футере (SPEC 12.5, ROADMAP R6.1).
// Показывается только когда Service Worker активирован (precache завершён).
// Тексты — из атрибутов `data-text-ready` / `data-text-offline` элемента: их заполняет словарь
// интерфейса (src/lib/ui-locale.ts), при смене языка индикатор перерисовывается.
import { UI_LOCALE_EVENT } from './ui-locale-event';

export interface OfflineStatusEnv {
  readonly serviceWorker?:
    | {
        readonly ready: Promise<Pick<ServiceWorkerRegistration, 'active'>>;
      }
    | undefined;
  readonly isOnline: () => boolean;
  readonly onNetworkChange: (handler: () => void) => () => void;
  /** Смена языка интерфейса (атрибуты с текстами уже обновлены). */
  readonly onLocaleChange?: ((handler: () => void) => () => void) | undefined;
}

const browserEnv: OfflineStatusEnv = {
  get serviceWorker() {
    return typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  },
  isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
  onNetworkChange: (handler) => {
    window.addEventListener('online', handler);
    window.addEventListener('offline', handler);
    return () => {
      window.removeEventListener('online', handler);
      window.removeEventListener('offline', handler);
    };
  },
  onLocaleChange: (handler) => {
    document.addEventListener(UI_LOCALE_EVENT, handler);
    return () => document.removeEventListener(UI_LOCALE_EVENT, handler);
  },
};

/**
 * Показывает индикатор offline-готовности в элементе футера, как только SW активен,
 * и обновляет его при потере/восстановлении сети и смене языка. Возвращает функцию отписки.
 */
export function initOfflineStatus(
  el: HTMLElement | null,
  env: OfflineStatusEnv = browserEnv,
): () => void {
  if (!el || !env.serviceWorker) return () => {};

  let disposed = false;
  const unsubscribe: Array<() => void> = [];

  const render = () => {
    const online = env.isOnline();
    el.textContent = (online ? el.dataset['textReady'] : el.dataset['textOffline']) ?? '';
    el.dataset['offlineState'] = online ? 'ready' : 'offline';
    el.hidden = false;
  };

  void env.serviceWorker.ready
    .then((registration) => {
      if (disposed || !registration.active) return;
      render();
      unsubscribe.push(env.onNetworkChange(render));
      if (env.onLocaleChange) unsubscribe.push(env.onLocaleChange(render));
    })
    .catch(() => {
      // SW отключён политикой браузера или недоступен — индикатор остаётся скрытым.
    });

  return () => {
    disposed = true;
    for (const stop of unsubscribe.splice(0)) stop();
  };
}
