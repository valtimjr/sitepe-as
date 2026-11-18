import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { getCatalogState, subscribeCatalog, syncPartsCatalog } from '@/services/partsCatalog';
import type { CompanyType } from '@/types/company';

const FIVE_MINUTES = 5 * 60 * 1000;

/** Estado do catálogo no aparelho (status, progresso do download e revisão do índice). */
export const useCatalogState = (company: CompanyType) => {
  const subscribe = useCallback((cb: () => void) => subscribeCatalog(company, cb), [company]);
  const getSnapshot = useCallback(() => getCatalogState(company), [company]);
  return useSyncExternalStore(subscribe, getSnapshot);
};

/** Sincroniza o catálogo de peças em segundo plano: ao abrir, ao voltar para a aba e ao reconectar. */
export const usePartsCatalogSync = (company: CompanyType) => {
  useEffect(() => {
    const idle = (cb: () => void) => {
      if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(cb, { timeout: 3000 });
        return () => window.cancelIdleCallback(id);
      }
      const id = window.setTimeout(cb, 500);
      return () => window.clearTimeout(id);
    };

    const cancel = idle(() => {
      syncPartsCatalog(company);
    });

    const onVisible = () => {
      if (document.visibilityState === 'visible') syncPartsCatalog(company, { minIntervalMs: FIVE_MINUTES });
    };
    const onOnline = () => syncPartsCatalog(company);

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      cancel();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [company]);
};
