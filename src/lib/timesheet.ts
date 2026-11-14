import { format, getDay, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Ban, CheckCircle, Info, Syringe, XCircle, type LucideIcon } from 'lucide-react';
import type { Apontamento } from '@/services/partListService';
import { getShiftSchedule } from '@/services/shiftService';

export type StatusKey = 'Folga' | 'Falta' | 'Atestado' | 'Suspensao' | 'Outros';

export const STATUS_KEYS: StatusKey[] = ['Folga', 'Falta', 'Atestado', 'Suspensao', 'Outros'];

export const STATUS_MAP: Record<StatusKey, { icon: LucideIcon; color: string; bgColor: string; displayName: string }> = {
  Folga: {
    icon: CheckCircle,
    color: 'text-green-600 dark:text-green-400',
    bgColor: 'bg-green-50 dark:bg-green-900/20',
    displayName: 'Folga',
  },
  Falta: {
    icon: XCircle,
    color: 'text-red-600 dark:text-red-400',
    bgColor: 'bg-red-50 dark:bg-red-900/20',
    displayName: 'Falta',
  },
  Atestado: {
    icon: Syringe,
    color: 'text-blue-600 dark:text-blue-400',
    bgColor: 'bg-blue-50 dark:bg-blue-900/20',
    displayName: 'Atestado',
  },
  Suspensao: {
    icon: Ban,
    color: 'text-yellow-600 dark:text-yellow-400',
    bgColor: 'bg-yellow-50 dark:bg-yellow-900/20',
    displayName: 'Suspensão',
  },
  Outros: {
    icon: Info,
    color: 'text-blue-600 dark:text-blue-400',
    bgColor: 'bg-blue-50 dark:bg-blue-900/20',
    displayName: 'Outros',
  },
};

export const getStatusKey = (status?: string): StatusKey | null => {
  if (!status) return null;
  if (status.startsWith('Outros')) return 'Outros';
  if (status.startsWith('Atestado')) return 'Atestado';
  return (STATUS_KEYS as string[]).includes(status) ? (status as StatusKey) : 'Outros';
};

/** Texto depois de "Outros: ". */
export const getStatusDescription = (status?: string): string => {
  const idx = status?.indexOf(': ') ?? -1;
  return status && idx >= 0 ? status.slice(idx + 2) : '';
};

const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Minutos entre entrada e saída; turno que passa da meia-noite conta até o dia seguinte. */
export const calculateMinutes = (entry?: string, exit?: string): number | null => {
  if (!entry || !exit) return null;
  const start = toMinutes(entry);
  let end = toMinutes(exit);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  if (end < start) end += 24 * 60;
  return end - start;
};

/** 500 → "8h 20m"; 480 → "8h". */
export const formatDuration = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

export const isIncomplete = (a?: Apontamento) => !!a && !a.status && !!a.entry_time !== !!a.exit_time;

export interface ShiftInfo {
  name: string;
  entry_time?: string | null;
  exit_time?: string | null;
}

export interface DaySchedule {
  entry?: string;
  exit?: string;
  status?: string;
}

export const getScheduleForDay = (day: Date, shift: ShiftInfo | null): DaySchedule => {
  if (!shift) return {};
  if (['Turno A', 'Turno B', 'Turno C'].includes(shift.name)) {
    const { entry, exit, status } = getShiftSchedule(day, shift.name);
    return { entry, exit, status };
  }
  if (shift.entry_time && shift.exit_time) {
    // Domingo é folga nos turnos fixos com horário próprio
    if (getDay(day) === 0) return { status: 'Folga' };
    return { entry: shift.entry_time.slice(0, 5), exit: shift.exit_time.slice(0, 5) };
  }
  const { entry, exit, status } = getShiftSchedule(day, shift.name);
  return { entry, exit, status };
};

export interface MonthSummaryData {
  totalMinutes: number;
  workedDays: number;
  folgas: number;
  absences: number;
  breakdown: { Falta: number; Atestado: number; Suspensao: number };
}

/** Horas só com entrada e saída; ausências = Falta, Atestado e Suspensão; "Outros" não conta. */
export const summarizeMonth = (apontamentos: Apontamento[], monthYear: string): MonthSummaryData => {
  const summary: MonthSummaryData = { totalMinutes: 0, workedDays: 0, folgas: 0, absences: 0, breakdown: { Falta: 0, Atestado: 0, Suspensao: 0 } };
  for (const a of apontamentos) {
    if (!a.date.startsWith(monthYear)) continue;
    const key = getStatusKey(a.status);
    if (key) {
      if (key === 'Folga') summary.folgas++;
      else if (key !== 'Outros') {
        summary.absences++;
        summary.breakdown[key]++;
      }
      continue;
    }
    if (a.entry_time || a.exit_time) summary.workedDays++;
    summary.totalMinutes += calculateMinutes(a.entry_time, a.exit_time) ?? 0;
  }
  return summary;
};

export const sortMonthApontamentos = (apontamentos: Apontamento[], monthYear: string) =>
  apontamentos.filter(a => a.date.startsWith(monthYear)).sort((a, b) => a.date.localeCompare(b.date));

export const formatListText = (apontamentos: Apontamento[], monthDate: Date, brandingName: string, employeeHeader: string): string => {
  const monthName = format(monthDate, 'MMMM', { locale: ptBR });
  let text = `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} (${brandingName})\n${employeeHeader}\n`;

  for (const a of sortMonthApontamentos(apontamentos, format(monthDate, 'yyyy-MM'))) {
    const day = format(parseISO(a.date), 'dd/MM');
    if (a.status) {
      text += `${day} ${a.status.split(':')[0]}\n`;
      continue;
    }
    const entry = a.entry_time?.substring(0, 5) ?? '';
    const exit = a.exit_time?.substring(0, 5) ?? '';
    if (!entry && !exit) continue;
    text += `${day} ${entry} - ${exit}`.trimEnd() + '\n';
  }
  return text.trim();
};
