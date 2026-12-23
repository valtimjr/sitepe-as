import { assignmentFor } from './assignments';
import { FIXED_LUNCH_MINUTES } from './fixed';
import { FOUR_BY_TWO_HOURS, FOUR_BY_TWO_LUNCH_MINUTES, fourByTwoDayCode } from './fourByTwo';
import { getShiftSchedule } from './legacy/sixByOne';
import { resolveCustomDay } from './custom/cycle';
import { assertNever } from './custom/types';
import { isBeforeCutoff, opDateToDate, type Assignment, type DaySchedule, type OpDate, type ShiftDefinition, type Turn } from './types';

const turnOf = (entry: string, exit: string): Turn => (entry >= '18:00' || exit < entry ? 'noite' : 'dia');

const fromLegacy = (date: OpDate, name: string, lunchMinutes: number): DaySchedule => {
  const s = getShiftSchedule(opDateToDate(date), name);
  if (s.status === 'Folga') return { kind: 'off', label: s.shiftName };
  if (!s.entry || !s.exit) return { kind: 'none' };
  return { kind: 'work', entry: s.entry, exit: s.exit, lunchMinutes, turn: turnOf(s.entry, s.exit), label: s.shiftName };
};

/** Escala de um turno numa data (sem histórico). */
export const resolveShiftDay = (date: OpDate, shift: ShiftDefinition | null): DaySchedule => {
  if (!shift) {
    // Antes do corte, quem não tinha turno usava o padrão 07:00–17:00 nos cálculos (comportamento antigo).
    return isBeforeCutoff(date) ? fromLegacy(date, 'Turno Dia 07:00 - 17:00', 0) : { kind: 'none' };
  }

  switch (shift.type) {
    case 'fourByTwo': {
      const code = isBeforeCutoff(date) ? null : fourByTwoDayCode(shift.key, date);
      if (!code) return { kind: 'none' };
      if (code === 'F') return { kind: 'off', label: 'Folga' };
      const turn: Turn = code === 'D' ? 'dia' : 'noite';
      return {
        kind: 'work',
        ...FOUR_BY_TWO_HOURS[turn],
        lunchMinutes: FOUR_BY_TWO_LUNCH_MINUTES,
        turn,
        label: turn === 'dia' ? 'Dia (4x2)' : 'Noite (4x2)',
      };
    }
    case 'fixed':
      if (shift.sundayOff && opDateToDate(date).getDay() === 0) return { kind: 'off', label: 'Folga' };
      return { kind: 'work', entry: shift.entry, exit: shift.exit, lunchMinutes: FIXED_LUNCH_MINUTES, turn: turnOf(shift.entry, shift.exit), label: shift.name };
    case 'sixByOne':
      return isBeforeCutoff(date) ? fromLegacy(date, shift.turn, 0) : { kind: 'none' };
    case 'custom':
      return resolveCustomDay(shift.rotation, shift.groupId, date);
    default:
      return assertNever(shift);
  }
};

/** Interface única do módulo: a escala do funcionário na data, conforme o histórico. */
export const resolveDaySchedule = (date: OpDate, assignments: readonly Assignment[]): DaySchedule =>
  resolveShiftDay(date, assignmentFor(date, assignments)?.shift ?? null);
