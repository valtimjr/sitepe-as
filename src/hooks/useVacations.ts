import { useCallback, useEffect, useState } from 'react';
import { listMyVacations, listVacations } from '@/services/vacationService';
import type { Vacation } from '@/types/vacation';

const EMPTY: Vacation[] = [];

/** Férias das pessoas da equipe. `list` é `null` enquanto carrega. */
export const useVacations = (personIds: readonly string[]) => {
  const key = [...personIds].sort().join(',');
  const [state, setState] = useState<{ key: string; list: Vacation[] | null } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    listVacations(key.split(','))
      .then(list => !cancelled && setState({ key, list }))
      .catch(err => {
        console.error('Erro ao carregar férias:', err);
        if (!cancelled) setState({ key, list: null });
      });
    return () => {
      cancelled = true;
    };
  }, [key, tick]);

  const current = state?.key === key ? state : null;
  const reload = useCallback(() => setTick(t => t + 1), []);

  return { list: key ? current?.list ?? null : EMPTY, error: !!key && !!current && !current.list, reload };
};

/** Férias do usuário logado (escala individual e folha de ponto). Lista vazia em caso de erro. */
export const useMyVacations = (userId: string | undefined) => {
  const [state, setState] = useState<{ userId: string; list: Vacation[] } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    listMyVacations(userId)
      .then(list => !cancelled && setState({ userId, list }))
      .catch(err => {
        console.error('Erro ao carregar minhas férias:', err);
        if (!cancelled) setState({ userId, list: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const loaded = !userId || state?.userId === userId;
  return { vacations: userId && state?.userId === userId ? state.list : EMPTY, loading: !loaded };
};
