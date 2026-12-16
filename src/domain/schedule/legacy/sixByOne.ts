/**
 * @deprecated Escala 6x1 (Turno A/B/C), válida até 15/12/2026.
 *
 * Código original movido de `services/shiftService.ts` e `lib/timesheet.ts` SEM alterações de regra.
 * Continua aqui só para datas anteriores a `SCHEDULE_CUTOFF` (relatórios antigos) e para os
 * turnos fixos, que mantêm exatamente o comportamento de antes. Não use para datas novas.
 */
import { format, parseISO, startOfDay, differenceInDays, getDay, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';

/** Apontamento diário (mesma forma de `Apontamento` em partListService). */
export interface LegacyApontamento {
  date: string;
  entry_time?: string;
  exit_time?: string;
  status?: string;
  created_at?: string;
}

// 1. Definição dos Horários de Trabalho por Escala (Dia da Semana: 0=Dom, 1=Seg, ..., 6=Sáb)
const SHIFT_SCHEDULES = {
  Dia: {
    0: { status: 'Folga' }, // Domingo folga
    1: { entry: '07:00', exit: '15:00' }, // Segunda
    2: { entry: '07:00', exit: '15:00' }, // Terça
    3: { entry: '07:00', exit: '15:00' }, // Quarta
    4: { entry: '07:00', exit: '15:00' }, // Quinta
    5: { entry: '07:00', exit: '19:00' }, // Sexta
    6: { entry: '07:00', exit: '19:00' }, // Sábado
  },
  Intermediario: {
    0: { entry: '19:00', exit: '07:00', overnight: true }, // Domingo
    1: { entry: '15:00', exit: '23:00' }, // Segunda
    2: { entry: '15:00', exit: '23:00' }, // Terça
    3: { entry: '15:00', exit: '23:00' }, // Quarta
    4: { entry: '15:00', exit: '23:00' }, // Quinta
    5: { status: 'Folga' }, // Sexta folga
    6: { entry: '19:00', exit: '07:00', overnight: true }, // Sábado
  },
  Noite: {
    0: { entry: '07:00', exit: '19:00' }, // Domingo: ALTERADO para 07:00 - 19:00
    1: { entry: '23:00', exit: '07:00', overnight: true }, // Segunda
    2: { entry: '23:00', exit: '07:00', overnight: true }, // Terça
    3: { entry: '23:00', exit: '07:00', overnight: true }, // Quarta
    4: { entry: '23:00', exit: '07:00', overnight: true }, // Quinta
    5: { entry: '19:00', exit: '07:00', overnight: true }, // Sexta
    6: { status: 'Folga' }, // Sábado (Folga)
  },
  // Turnos Fixos: Agora preenchem todos os 7 dias da semana
  'Turno Dia 07:00 - 17:00': {
    0: { entry: '07:00', exit: '17:00' },
    1: { entry: '07:00', exit: '17:00' },
    2: { entry: '07:00', exit: '17:00' },
    3: { entry: '07:00', exit: '17:00' },
    4: { entry: '07:00', exit: '17:00' },
    5: { entry: '07:00', exit: '17:00' },
    6: { entry: '07:00', exit: '17:00' },
  },
  'Turno Dia 07:30 - 17:00': {
    0: { entry: '07:30', exit: '17:00' },
    1: { entry: '07:30', exit: '17:00' },
    2: { entry: '07:30', exit: '17:00' },
    3: { entry: '07:30', exit: '17:00' },
    4: { entry: '07:30', exit: '17:00' },
    5: { entry: '07:30', exit: '17:00' },
    6: { entry: '07:30', exit: '17:00' },
  },
};

// 2. Definição da Rotação
const SHIFT_ORDER = ['Dia', 'Intermediario', 'Noite'];
export const LEGACY_ROTATING_TURNS = ['Turno A', 'Turno B', 'Turno C'] as const;
export const LEGACY_FIXED_TURNS = ['Turno Dia 07:00 - 17:00', 'Turno Dia 07:30 - 17:00'] as const;

// Turno A = Noite (2), Turno B = Dia (0), Turno C = Intermediário (1) na semana de 2024-01-01
const TURN_BASE_INDEX: { [key: string]: number } = {
  'Turno A': 2,
  'Turno B': 0,
  'Turno C': 1,
};

// 2024-01-01 é uma Segunda-feira
const REFERENCE_DATE = parseISO('2024-01-01T00:00:00');

const calculateCycleIndex = (date: Date): number => {
  const daysSinceReference = differenceInDays(startOfDay(date), startOfDay(REFERENCE_DATE));
  return Math.floor(daysSinceReference / 7) % 3;
};

export type LegacyShiftInfo = { entry?: string; exit?: string; status?: string; shiftName: string };

/** @deprecated Horário de um turno 6x1 ou fixo (nome legado) numa data. */
export const getShiftSchedule = (date: Date, turn: string): LegacyShiftInfo => {
  const dayOfWeek = getDay(date);

  if ((LEGACY_FIXED_TURNS as readonly string[]).includes(turn)) {
    const schedule = SHIFT_SCHEDULES[turn as keyof typeof SHIFT_SCHEDULES];
    const shift = schedule[dayOfWeek as keyof typeof schedule] || {};
    return { ...shift, shiftName: turn };
  }

  const cycleIndex = calculateCycleIndex(date);
  const turnBaseIndex = TURN_BASE_INDEX[turn];
  if (typeof turnBaseIndex === 'undefined') return { shiftName: 'Outros' };

  const scheduleIndex = (turnBaseIndex + cycleIndex) % 3;
  const scheduleName = SHIFT_ORDER[scheduleIndex];
  const schedule = SHIFT_SCHEDULES[scheduleName as keyof typeof SHIFT_SCHEDULES];
  const shift = schedule[dayOfWeek as keyof typeof schedule];

  if (shift) {
    if ('status' in shift && shift.status === 'Folga') {
      return { status: 'Folga', shiftName: 'Folga' };
    }
    if ('entry' in shift && 'exit' in shift) {
      return { entry: shift.entry, exit: shift.exit, shiftName: scheduleName };
    }
  }
  return { status: 'Folga', shiftName: 'Folga' };
};

/** @deprecated Gera o mês inteiro com um turno legado. */
export const generateMonthlyApontamentos = (monthDate: Date, turn: string): LegacyApontamento[] => {
  const days = eachDayOfInterval({ start: startOfMonth(monthDate), end: endOfMonth(monthDate) });
  return days.map(day => {
    const schedule = getShiftSchedule(day, turn);
    return {
      date: format(day, 'yyyy-MM-dd'),
      entry_time: schedule.entry,
      exit_time: schedule.exit,
      status: schedule.status,
      created_at: new Date().toISOString(),
    };
  });
};

export type LegacyShiftRow = { name: string; entry_time?: string | null; exit_time?: string | null };

/** @deprecated Validação original de horário contra o turno (Domingo = folga nos turnos com horário próprio). */
export const legacyValidateTimesAgainstShift = (
  horaInicio: string,
  horaFinal: string,
  date: Date,
  shift: LegacyShiftRow | null,
): { isValid: boolean; shiftRangeStr?: string; offTime?: string } => {
  if (!shift) return { isValid: true };

  let entry: string | undefined;
  let exit: string | undefined;
  let status: string | undefined;

  if ((LEGACY_ROTATING_TURNS as readonly string[]).includes(shift.name)) {
    const schedule = getShiftSchedule(date, shift.name);
    entry = schedule.entry;
    exit = schedule.exit;
    status = schedule.status;
  } else if (shift.entry_time && shift.exit_time) {
    if (getDay(date) === 0) {
      status = 'Folga';
    } else {
      entry = shift.entry_time;
      exit = shift.exit_time;
    }
  } else {
    const schedule = getShiftSchedule(date, shift.name);
    entry = schedule.entry;
    exit = schedule.exit;
    status = schedule.status;
  }

  if (status === 'Folga' || (!entry && !exit)) {
    if (horaInicio || horaFinal) {
      return { isValid: false, shiftRangeStr: 'Folga', offTime: horaInicio || horaFinal };
    }
    return { isValid: true };
  }

  const isTimeInInterval = (time: string, start: string, end: string): boolean => {
    if (!time) return true;
    const [tH, tM] = time.split(':').map(Number);
    const [sH, sM] = start.split(':').map(Number);
    const [eH, eM] = end.split(':').map(Number);
    const tMin = tH * 60 + tM;
    const sMin = sH * 60 + sM;
    const eMin = eH * 60 + eM;
    if (sMin <= eMin) return tMin >= sMin && tMin <= eMin;
    return tMin >= sMin || tMin <= eMin;
  };

  if (horaInicio && !isTimeInInterval(horaInicio, entry!, exit!)) {
    return { isValid: false, shiftRangeStr: `${entry} às ${exit}`, offTime: horaInicio };
  }
  if (horaFinal && !isTimeInInterval(horaFinal, entry!, exit!)) {
    return { isValid: false, shiftRangeStr: `${entry} às ${exit}`, offTime: horaFinal };
  }
  return { isValid: true };
};

const ALL_LEGACY_NAMES: readonly string[] = [...LEGACY_ROTATING_TURNS, ...LEGACY_FIXED_TURNS];

/** @deprecated Resolução original do turno usada no cálculo de "Aguardando serviço". */
export function legacyResolveShiftScheduleInfo(date: Date, shiftOrTurn?: any): LegacyShiftInfo {
  if (!shiftOrTurn) return getShiftSchedule(date, 'Turno Dia 07:00 - 17:00');
  if (typeof shiftOrTurn === 'string') return getShiftSchedule(date, shiftOrTurn);

  if (typeof shiftOrTurn === 'object') {
    if (shiftOrTurn.status === 'Folga') {
      return { status: 'Folga', shiftName: shiftOrTurn.name || shiftOrTurn.shiftName || 'Folga' };
    }
    const name = shiftOrTurn.name || shiftOrTurn.shiftName;
    if (name && ALL_LEGACY_NAMES.includes(name)) return getShiftSchedule(date, name);

    const entry = shiftOrTurn.entry_time || shiftOrTurn.entry;
    const exit = shiftOrTurn.exit_time || shiftOrTurn.exit;
    if (getDay(date) === 0 && (!name || !(LEGACY_ROTATING_TURNS as readonly string[]).includes(name))) {
      if (!entry && !exit) return { status: 'Folga', shiftName: name || 'Folga' };
    }
    if (entry && exit) return { entry, exit, shiftName: name || 'Turno Customizado' };
    if (name) return getShiftSchedule(date, name);
  }
  return { shiftName: 'Sem Turno' };
}

/** @deprecated Horário do turno para "Usar horário do turno" no Apontamento (regra original). */
export const legacyTimesheetScheduleForDay = (day: Date, shift: LegacyShiftRow | null): { entry?: string; exit?: string; status?: string } => {
  if (!shift) return {};
  if ((LEGACY_ROTATING_TURNS as readonly string[]).includes(shift.name)) {
    const { entry, exit, status } = getShiftSchedule(day, shift.name);
    return { entry, exit, status };
  }
  if (shift.entry_time && shift.exit_time) {
    if (getDay(day) === 0) return { status: 'Folga' };
    return { entry: shift.entry_time.slice(0, 5), exit: shift.exit_time.slice(0, 5) };
  }
  const { entry, exit, status } = getShiftSchedule(day, shift.name);
  return { entry, exit, status };
};
