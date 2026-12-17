import { FOUR_BY_TWO_HOURS, fourByTwoDayCode, isBeforeCutoff, opDateToDate, type OpDate } from '@/domain/schedule';
import { resolveShiftScheduleInfo, type ScheduleRef } from '@/services/shiftService';
import { vacationRange, type Vacation } from '@/types/vacation';

/** Seleção da página: a escala do usuário (histórico) ou uma chave 4x2. */
export type Selection = 'mine' | string;

/** D = Dia, N = Noite, I = Intermediário (6x1), F = Folga, V = Férias. */
export type CellCode = 'D' | 'N' | 'I' | 'F' | 'V';

/** Letra mostrada na célula (Férias não cabe em uma letra só). */
export const CELL_LETTER: Record<CellCode, string> = { D: 'D', N: 'N', I: 'I', F: 'F', V: 'Fé' };

export interface CellInfo {
  code: CellCode | null;
  label: string;
  hours?: string;
  /** Dia da 6x1 (antes do corte). */
  legacy?: boolean;
}

export const NONE: CellInfo = { code: null, label: 'Sem escala' };

/** Dia de férias: `hours` leva o período ("05/01 a 03/02"). */
export const vacationCell = (v: Vacation): CellInfo => ({ code: 'V', label: 'Férias', hours: vacationRange(v) });

const range = (entry: string, exit: string) => `${entry}–${exit}`;

const LEGACY_NAMES: Record<string, { code: CellCode; label: string }> = {
  Dia: { code: 'D', label: 'Dia' },
  Intermediario: { code: 'I', label: 'Intermediário' },
  Noite: { code: 'N', label: 'Noite' },
};

/** O que mostrar num dia do calendário. Toda regra vem do domínio. */
export const cellFor = (date: OpDate, selection: Selection, ref: ScheduleRef | null): CellInfo => {
  if (selection !== 'mine') {
    const code = fourByTwoDayCode(selection, date);
    if (!code) return NONE;
    if (code === 'F') return { code, label: 'Folga' };
    const h = FOUR_BY_TWO_HOURS[code === 'D' ? 'dia' : 'noite'];
    return { code, label: code === 'D' ? 'Dia' : 'Noite', hours: range(h.entry, h.exit) };
  }

  if (!ref) return NONE;
  const info = resolveShiftScheduleInfo(opDateToDate(date), ref);
  const legacy = isBeforeCutoff(date);
  if (info.status === 'Folga') return { code: 'F', label: 'Folga', legacy };
  if (!info.entry || !info.exit) return NONE;
  const hours = range(info.entry, info.exit);

  const known = legacy ? LEGACY_NAMES[info.shiftName] : undefined;
  if (known) return { ...known, hours, legacy: true };
  if (info.shiftName === 'Dia (4x2)') return { code: 'D', label: 'Dia', hours };
  if (info.shiftName === 'Noite (4x2)') return { code: 'N', label: 'Noite', hours };
  // Turno fixo
  const night = info.entry >= '18:00' || info.exit < info.entry;
  return { code: night ? 'N' : 'D', label: info.shiftName, hours, legacy };
};

/** Cores iguais às da planilha do site (Dia verde, Noite azul, Folga vermelha). */
export const CELL_STYLE: Record<CellCode | 'none', string> = {
  D: 'bg-emerald-500 text-white',
  N: 'bg-blue-600 text-white',
  I: 'bg-amber-500 text-white',
  F: 'bg-red-500 text-white',
  V: 'bg-violet-500 text-white',
  none: 'bg-muted/40 text-muted-foreground',
};
