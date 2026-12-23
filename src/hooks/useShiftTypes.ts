import { useCallback, useEffect, useState } from 'react';
import { useCompany } from '@/context/CompanyContext';
import { listShiftTypes, type ShiftType } from '@/services/scheduleTemplateService';

/** Biblioteca de horários da empresa. `shiftTypes` é `null` enquanto carrega. */
export const useShiftTypes = () => {
  const { company } = useCompany();
  const [shiftTypes, setShiftTypes] = useState<ShiftType[] | null>(null);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    listShiftTypes(company)
      .then(list => !cancelled && setShiftTypes(list))
      .catch(err => {
        console.error('Erro ao carregar horários:', err);
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [company, tick]);

  /** Coloca na lista um horário já gravado. */
  const put = useCallback((saved: ShiftType) => {
    setShiftTypes(list => [...(list ?? []).filter(t => t.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
  }, []);

  const reload = useCallback(() => setTick(t => t + 1), []);

  return { shiftTypes, error, reload, put };
};
