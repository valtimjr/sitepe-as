import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '@/integrations/supabase/client';
import { useSession } from '@/components/SessionContextProvider';
import { useCompany } from '@/context/CompanyContext';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import {
  Apontamento,
  deleteApontamento,
  deleteApontamentosByMonth,
  getApontamentos,
  getLocalMonthlyApontamentoService,
  syncMonthlyApontamentoToSupabase,
  updateApontamento,
} from '@/services/partListService';
import { ALL_TURNS, ShiftTurn, generateMonthlyApontamentos } from '@/services/shiftService';
import { MonthlyApontamento } from '@/types/supabase';
import { dismissToast, showError, showLoading, showSuccess } from '@/utils/toast';
import { lazyGenerateTimeTrackingPdf } from '@/utils/pdfExportUtils';
import { DaySchedule, ShiftInfo, formatListText, getScheduleForDay, sortMonthApontamentos, summarizeMonth } from '@/lib/timesheet';

const isEmpty = (a: Apontamento) => !a.entry_time && !a.exit_time && !a.status;

const replaceDay = (list: Apontamento[], date: string, next: Apontamento | null | undefined) => {
  const rest = list.filter(a => a.date !== date);
  return next ? [...rest, next] : rest;
};

/** Estado e ações do apontamento de um mês, compartilhado pelos layouts de celular e computador. */
export const useTimesheet = (currentDate: Date) => {
  const { user, profile, isLoading: isSessionLoading } = useSession();
  const { company, branding } = useCompany();
  const userId = user?.id;
  const monthYear = format(currentDate, 'yyyy-MM');

  const [apontamentos, setApontamentos] = useState<Apontamento[]>([]);
  const [loadedMonth, setLoadedMonth] = useState<string | null>(null);
  const [savingDates, setSavingDates] = useState<Set<string>>(new Set());
  const [userShift, setUserShift] = useState<ShiftInfo | null>(null);
  const [autoFill, setAutoFillState] = useState(false);
  const [isSavingAutoFill, setIsSavingAutoFill] = useState(false);
  const [selectedTurn, setSelectedTurn] = useState<ShiftTurn>(() => {
    const saved = localStorage.getItem('selectedShiftTurn') as ShiftTurn | null;
    return saved && ALL_TURNS.includes(saved) ? saved : ALL_TURNS[0];
  });
  const [isGenerating, setIsGenerating] = useState(false);

  const monthRef = useRef(monthYear);
  monthRef.current = monthYear;
  const listRef = useRef(apontamentos);
  listRef.current = apontamentos;
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const load = useCallback(async () => {
    const target = monthYear;
    if (!userId) {
      if (!isSessionLoading) {
        setApontamentos([]);
        setLoadedMonth(target);
      }
      return;
    }
    try {
      const data = await getApontamentos(userId, target, company);
      // Resposta atrasada de outro mês: descarta
      if (monthRef.current !== target) return;
      setApontamentos(data);
    } catch {
      if (monthRef.current === target) showError('Erro ao carregar apontamentos.');
    } finally {
      if (monthRef.current === target) setLoadedMonth(target);
    }
  }, [userId, monthYear, company, isSessionLoading]);

  useEffect(() => {
    load();
  }, [load]);

  useAppRefresh(load);

  useEffect(() => {
    setAutoFillState(!!profile?.auto_fill_timesheet);
  }, [profile?.auto_fill_timesheet]);

  useEffect(() => {
    if (!profile?.shift_code) {
      setUserShift(null);
      return;
    }
    let cancelled = false;
    supabase
      .from('shifts')
      .select('id, name, ref_code, entry_time, exit_time')
      .eq('ref_code', profile.shift_code)
      .eq('company', company)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        setUserShift(data as ShiftInfo);
        // A escala já vem com o turno do perfil
        if (ALL_TURNS.includes(data.name as ShiftTurn)) setSelectedTurn(data.name as ShiftTurn);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.shift_code, company]);

  const byDate = useMemo(() => new Map(apontamentos.map(a => [a.date, a])), [apontamentos]);
  const getDay = useCallback((date: string) => byDate.get(date), [byDate]);

  /** Salvamentos em fila: `updateApontamento` reescreve o mês inteiro. */
  const enqueue = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const run = queueRef.current.then(fn, fn);
    queueRef.current = run.catch(() => undefined);
    return run;
  }, []);

  const saveDay = useCallback(
    async (date: string, next: Apontamento | null, successMessage?: string): Promise<boolean> => {
      if (!userId) {
        showError('Faça login para salvar o apontamento.');
        return false;
      }
      const dayMonth = date.slice(0, 7);
      const previous = listRef.current.find(a => a.date === date);
      const value = next && !isEmpty(next) ? { ...next, created_at: next.created_at ?? previous?.created_at ?? new Date().toISOString() } : null;
      if (!value && !previous) return true;

      setApontamentos(list => replaceDay(list, date, value));
      setSavingDates(s => new Set(s).add(date));
      try {
        await enqueue<unknown>(() => (value ? updateApontamento(userId, dayMonth, value, company) : deleteApontamento(userId, dayMonth, date, company)));
        if (successMessage) showSuccess(successMessage);
        return true;
      } catch {
        if (monthRef.current === dayMonth) setApontamentos(list => replaceDay(list, date, previous));
        showError('Erro ao salvar apontamento.');
        return false;
      } finally {
        setSavingDates(s => {
          const copy = new Set(s);
          copy.delete(date);
          return copy;
        });
      }
    },
    [userId, company, enqueue],
  );

  const hasShift = !!profile?.shift_code;

  /** Horário do turno do perfil para o dia; avisa e retorna null se não houver. */
  const getShiftScheduleFor = useCallback(
    (day: Date): DaySchedule | null => {
      if (!hasShift) {
        showError('Nenhum turno no seu perfil. Configure seu turno nas Configurações de Usuário.');
        return null;
      }
      if (!userShift) {
        showError('Carregando informações do seu turno. Tente novamente em instantes.');
        return null;
      }
      return getScheduleForDay(day, userShift);
    },
    [hasShift, userShift],
  );

  const fillFromShift = useCallback(
    async (day: Date) => {
      const schedule = getShiftScheduleFor(day);
      if (!schedule) return false;
      const date = format(day, 'yyyy-MM-dd');
      return saveDay(
        date,
        { date, entry_time: schedule.entry, exit_time: schedule.exit, status: schedule.status },
        `Horário do turno preenchido em ${format(day, 'dd/MM')}.`,
      );
    },
    [getShiftScheduleFor, saveDay],
  );

  const setAutoFill = useCallback(
    async (checked: boolean) => {
      if (!userId) return;
      setAutoFillState(checked);
      setIsSavingAutoFill(true);
      const { error } = await supabase.from('profiles').update({ auto_fill_timesheet: checked }).eq('id', userId);
      setIsSavingAutoFill(false);
      if (error) {
        setAutoFillState(!checked);
        showError('Erro ao atualizar preferência.');
        return;
      }
      showSuccess(`Preenchimento automático ${checked ? 'ativado' : 'desativado'}.`);
    },
    [userId],
  );

  const changeTurn = useCallback((turn: ShiftTurn) => {
    setSelectedTurn(turn);
    localStorage.setItem('selectedShiftTurn', turn);
  }, []);

  const generateSchedule = useCallback(async () => {
    if (!userId) {
      showError('Faça login para gerar a escala.');
      return;
    }
    setIsGenerating(true);
    const toastId = showLoading('Gerando escala e sincronizando...');
    try {
      const days = generateMonthlyApontamentos(currentDate, selectedTurn, userId);
      const existing = await enqueue(() => getLocalMonthlyApontamentoService(userId, monthYear, company));
      const monthly: MonthlyApontamento = {
        id: existing?.id || uuidv4(),
        user_id: userId,
        month_year: monthYear,
        data: days,
        company,
        created_at: existing?.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await enqueue(() => syncMonthlyApontamentoToSupabase(monthly));
      if (monthRef.current === monthYear) setApontamentos(days);
      showSuccess(`${days.length} dias da escala do ${selectedTurn} foram preenchidos.`);
    } catch {
      showError('Erro ao gerar a escala de horários.');
    } finally {
      dismissToast(toastId);
      setIsGenerating(false);
    }
  }, [userId, currentDate, selectedTurn, monthYear, company, enqueue]);

  const clearMonth = useCallback(async () => {
    if (!userId) return;
    const toastId = showLoading('Limpando apontamentos do mês...');
    try {
      const count = await enqueue(() => deleteApontamentosByMonth(userId, monthYear, company));
      if (monthRef.current === monthYear) setApontamentos([]);
      showSuccess(count > 0 ? `Apontamentos de ${format(currentDate, 'MMMM yyyy', { locale: ptBR })} removidos.` : 'Nenhum apontamento para limpar neste mês.');
    } catch {
      showError('Erro ao limpar apontamentos do mês.');
    } finally {
      dismissToast(toastId);
    }
  }, [userId, monthYear, company, currentDate, enqueue]);

  const employeeHeader = useMemo(() => {
    const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();
    return profile?.badge && fullName ? `${profile.badge} - ${fullName}` : fullName || 'Usuário Não Identificado';
  }, [profile]);

  const monthApontamentos = useMemo(() => sortMonthApontamentos(apontamentos, monthYear), [apontamentos, monthYear]);
  const summary = useMemo(() => summarizeMonth(apontamentos, monthYear), [apontamentos, monthYear]);
  const monthTitle = format(currentDate, 'MMMM yyyy', { locale: ptBR });

  const copyText = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(formatListText(apontamentos, currentDate, branding.name, employeeHeader));
      showSuccess('Apontamentos copiados para a área de transferência!');
    } catch {
      showError('Erro ao copiar o texto.');
    }
  }, [apontamentos, currentDate, branding.name, employeeHeader]);

  const shareWhatsApp = useCallback(() => {
    const text = formatListText(apontamentos, currentDate, branding.name, employeeHeader);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  }, [apontamentos, currentDate, branding.name, employeeHeader]);

  const exportPdf = useCallback(async () => {
    if (monthApontamentos.length === 0) {
      showError('Nenhum apontamento para exportar neste mês.');
      return;
    }
    await lazyGenerateTimeTrackingPdf(monthApontamentos, `Apontamento de Horas (${branding.name}) - ${monthTitle}\n${employeeHeader}`);
    showSuccess('PDF gerado com sucesso!');
  }, [monthApontamentos, branding.name, monthTitle, employeeHeader]);

  return {
    userId,
    isLoading: loadedMonth !== monthYear,
    apontamentos,
    monthApontamentos,
    summary,
    getDay,
    savingDates,
    saveDay,
    deleteDay: (date: string) => saveDay(date, null, 'Apontamento excluído.'),
    fillFromShift,
    getShiftScheduleFor,
    hasShift,
    userShift,
    autoFill,
    isSavingAutoFill,
    setAutoFill,
    selectedTurn,
    changeTurn,
    isGenerating,
    generateSchedule,
    clearMonth,
    copyText,
    shareWhatsApp,
    exportPdf,
    employeeHeader,
    monthTitle,
    brandingName: branding.name,
  };
};

export type Timesheet = ReturnType<typeof useTimesheet>;
