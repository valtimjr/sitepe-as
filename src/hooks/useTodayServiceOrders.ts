import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { useSession } from '@/components/SessionContextProvider';
import { useCompany } from '@/context/CompanyContext';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import { useUserShift } from '@/hooks/useUserShift';
import { getDailyServiceOrders, type ServiceOrderData } from '@/services/partListService';
import { calculateDailyTimesAndGaps } from '@/services/shiftService';
import { getOperationalDate } from '@/lib/utils';

/** OS do dia operacional de hoje, com os totais e as esperas do turno (Início). */
export const useTodayServiceOrders = () => {
  const { user, session, isLoading: sessionLoading } = useSession();
  const { company } = useCompany();
  const shiftRef = useUserShift();
  const [date, setDate] = useState(() => getOperationalDate(new Date()));
  const [osList, setOsList] = useState<ServiceOrderData[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Visitante: as OS ficam salvas no aparelho sob a chave "visitor"
  const dateStr = session ? format(date, 'yyyy-MM-dd') : 'visitor';

  const load = useCallback(async () => {
    if (sessionLoading) return;
    setDate(getOperationalDate(new Date()));
    try {
      const data = await getDailyServiceOrders(user?.id, dateStr, company);
      setOsList(data);
    } catch (error) {
      console.error('Error loading today service orders:', error);
    } finally {
      setIsLoading(false);
    }
  }, [sessionLoading, user?.id, dateStr, company]);

  useEffect(() => {
    load();
  }, [load]);

  useAppRefresh(load);

  // Virada do dia operacional (07:00)
  useEffect(() => {
    const id = setInterval(() => {
      const now = getOperationalDate(new Date());
      setDate(prev => (prev.toDateString() === now.toDateString() ? prev : now));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  const dailyTimes = useMemo(() => calculateDailyTimesAndGaps(osList, date, shiftRef), [osList, date, shiftRef]);

  return { osList, dailyTimes, date, isLoading: isLoading || sessionLoading, isGuest: !session };
};
