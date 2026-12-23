/**
 * Tipos do domínio de escalas. Sem dependência de React, Supabase ou do resto do app.
 */
import type { CustomRotation, DayStyle, GroupId } from './custom/types';

/** Data operacional `yyyy-MM-dd` (o dia operacional vai das 07:00 às 06:59 do dia seguinte). */
export type OpDate = string & { readonly __brand: 'OpDate' };

const OP_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Converte `Date` (horário local) ou `yyyy-MM-dd` em `OpDate`. Nunca usa `toISOString()`. */
export const toOpDate = (value: Date | string): OpDate => {
  if (typeof value === 'string') {
    const s = value.slice(0, 10);
    if (!OP_DATE_RE.test(s)) throw new Error(`Data inválida: ${value}`);
    return s as OpDate;
  }
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}` as OpDate;
};

/** `OpDate` → `Date` local à meia-noite. */
export const opDateToDate = (date: OpDate): Date => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Dias entre duas datas operacionais (b - a), imune a horário de verão. */
export const daysBetween = (a: OpDate, b: OpDate): number => {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
};

export const addDays = (date: OpDate, days: number): OpDate => {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}` as OpDate;
};

/** Início da escala 4x2. Antes disso vale a 6x1 (legacy). */
export const SCHEDULE_CUTOFF = '2026-12-16' as OpDate;

export const isBeforeCutoff = (date: OpDate) => date < SCHEDULE_CUTOFF;

export type Turn = 'dia' | 'noite';

/** Código de um dia na escala: Dia, Noite ou Folga. */
export type DayCode = 'D' | 'N' | 'F';

/** Resultado do dia para um funcionário. `style` vem dos horários das escalas personalizadas. */
export type DaySchedule =
  | { kind: 'work'; entry: string; exit: string; lunchMinutes: number; turn: Turn; label: string; style?: DayStyle }
  | { kind: 'off'; label: string; style?: DayStyle }
  | { kind: 'none' };

export type FourByTwoModality = 'doze' | 'semanal';

/** Turno de um funcionário, como dado. */
export type ShiftDefinition =
  | { type: 'fourByTwo'; key: string }
  | { type: 'fixed'; name: string; entry: string; exit: string; /** Turnos com horário no banco folgam no domingo (regra atual). */ sundayOff?: boolean }
  | { type: 'sixByOne'; turn: 'Turno A' | 'Turno B' | 'Turno C' }
  | { type: 'custom'; groupId: GroupId; rotation: CustomRotation | null };

/** Entrada do histórico de turnos: vale a partir de `validFrom` (inclusive). `shift: null` = sem escala. */
export interface Assignment {
  validFrom: OpDate;
  shift: ShiftDefinition | null;
}
