import { useCallback, useEffect, useState } from 'react';
import { useCompany } from '@/context/CompanyContext';
import { countPeopleByTemplate, listTemplates, type ScheduleTemplate } from '@/services/scheduleTemplateService';
import type { TemplateId } from '@/domain/schedule';

/** Escalas personalizadas da empresa e quantas pessoas usam cada uma. */
export const useScheduleTemplates = () => {
  const { company } = useCompany();
  const [templates, setTemplates] = useState<ScheduleTemplate[] | null>(null);
  const [people, setPeople] = useState<Map<TemplateId, number>>(new Map());
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    listTemplates(company)
      .then(async list => {
        if (cancelled) return;
        setTemplates(list);
        const counts = await countPeopleByTemplate(company, list).catch(() => new Map<TemplateId, number>());
        if (!cancelled) setPeople(counts);
      })
      .catch(err => {
        console.error('Erro ao carregar escalas:', err);
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [company, tick]);

  const reload = useCallback(() => setTick(t => t + 1), []);

  return { templates, people, error, reload };
};
