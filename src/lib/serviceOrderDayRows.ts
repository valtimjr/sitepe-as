import type { ServiceOrderData } from '@/types/supabase';

const TIME_REGEX = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

/** Minutos a partir das 07:00 (início do dia operacional). Horário inválido → null. */
export const toShiftMinutes = (time?: string | null): number | null => {
  if (!time || !TIME_REGEX.test(time)) return null;
  const [h, m] = time.split(':').map(Number);
  const adjustedH = h < 7 ? h + 24 : h;
  return (adjustedH - 7) * 60 + m;
};

/** Início e fim de uma OS em minutos do turno (fim passa da meia-noite se preciso). */
export const osSpan = (os: Pick<ServiceOrderData, 'hora_inicio' | 'hora_final'>): [number, number] | null => {
  const start = toShiftMinutes(os.hora_inicio);
  let end = toShiftMinutes(os.hora_final);
  if (start === null || end === null) return null;
  if (end <= start) end += 24 * 60;
  return [start, end];
};

export interface WaitingInterval {
  start: string;
  end: string;
  durationMinutes: number;
}

export type DayRow =
  | { kind: 'os'; os: ServiceOrderData }
  | { kind: 'waiting'; start: string; end: string; durationMinutes: number };

/** Junta OS, percursos e esperas em uma lista cronológica (na direção escolhida). */
export const buildDayRows = (
  sortedOsList: ServiceOrderData[],
  waitingIntervals: WaitingInterval[],
  sortDirection: 'asc' | 'desc',
): DayRow[] => {
  const missing = sortDirection === 'asc' ? Infinity : -Infinity;
  const keyed: Array<{ key: number; row: DayRow }> = [
    ...sortedOsList.map(os => ({ key: toShiftMinutes(os.hora_inicio) ?? missing, row: { kind: 'os' as const, os } })),
    ...waitingIntervals.map(w => ({
      key: toShiftMinutes(w.start) ?? missing,
      row: { kind: 'waiting' as const, start: w.start, end: w.end, durationMinutes: w.durationMinutes },
    })),
  ];
  // sort é estável: OS sem horário mantêm a ordem da lista
  return keyed
    .sort((a, b) => (sortDirection === 'asc' ? a.key - b.key : b.key - a.key) || 0)
    .map(k => k.row);
};
