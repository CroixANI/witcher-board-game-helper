// Индикатор готовности offline-кэша в футере (SPEC 12.5, ROADMAP R6.1).
// Показывается только когда Service Worker активирован (precache завершён).

export const OFFLINE_READY_TEXT = 'Работает offline ✓';
export const OFFLINE_ACTIVE_TEXT = 'Работает offline ✓ · без сети';

export interface OfflineStatusEnv {
  readonly serviceWorker?:
    | {
        readonly ready: Promise<Pick<ServiceWorkerRegistration, 'active'>>;
      }
    | undefined;
  readonly isOnline: () => boolean;
  readonly onNetworkChange: (handler: () => void) => () => void;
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
};

/**
 * Показывает индикатор offline-готовности в элементе футера, как только SW активен,
 * и обновляет его при потере/восстановлении сети. Возвращает функцию отписки.
 */
export function initOfflineStatus(
  el: HTMLElement | null,
  env: OfflineStatusEnv = browserEnv,
): () => void {
  if (!el || !env.serviceWorker) return () => {};

  let disposed = false;
  let unsubscribe: (() => void) | undefined;

  const render = () => {
    const online = env.isOnline();
    el.textContent = online ? OFFLINE_READY_TEXT : OFFLINE_ACTIVE_TEXT;
    el.dataset['offlineState'] = online ? 'ready' : 'offline';
    el.hidden = false;
  };

  void env.serviceWorker.ready
    .then((registration) => {
      if (disposed || !registration.active) return;
      render();
      unsubscribe = env.onNetworkChange(render);
    })
    .catch(() => {
      // SW отключён политикой браузера или недоступен — индикатор остаётся скрытым.
    });

  return () => {
    disposed = true;
    unsubscribe?.();
  };
}
