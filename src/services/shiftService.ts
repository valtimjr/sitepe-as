/**
 * Adaptador entre o app e o domínio de escalas (`src/domain/schedule`).
 * Mantém as assinaturas públicas antigas. Datas antes de 16/12/2026 usam exatamente
 * o código legado da 6x1 (`domain/schedule/legacy/sixByOne.ts`).
 */
import { format, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import type { Apontamento } from './partListService';
import {
  FOUR_BY_TWO_KEYS,
  SCHEDULE_CUTOFF,
  assignmentFor,
  computeDayTimes,
  fourByTwoLabel,
  isBeforeCutoff,
  parseCustomKey,
  parseFourByTwoKey,
  resolveShiftDay,
  shiftRowToDefinition,
  toOpDate,
  type DaySchedule as DomainDaySchedule,
  type Interval,
  type OpDate,
  type ShiftDefinition,
  type ShiftRowLike,
} from '@/domain/schedule';
import {
  LEGACY_ROTATING_TURNS,
  getShiftSchedule as legacyGetShiftSchedule,
  legacyResolveShiftScheduleInfo,
  legacyTimesheetScheduleForDay,
  legacyValidateTimesAgainstShift,
} from '@/domain/schedule/legacy/sixByOne';

export { timeToOpMinutes, opMinutesToTime } from '@/domain/schedule';

/** @deprecated Escala 6x1. Use `resolveShiftScheduleInfo` / `getScheduleForDay`. */
export const getShiftSchedule = legacyGetShiftSchedule;

// ---------------------------------------------------------------------------
// Histórico de turnos
// ---------------------------------------------------------------------------

export interface ShiftRow extends ShiftRowLike {
  id?: string;
  ref_code: number | string | null;
  company?: string | null;
}

export interface HistoryEntry {
  validFrom: OpDate;
  row: ShiftRow | null;
}

/** Referência de escala com histórico: aceita em todas as funções deste arquivo. */
export interface ScheduleRef {
  kind: 'history';
  history: HistoryEntry[];
}

export const isScheduleRef = (x: unknown): x is ScheduleRef =>
  !!x && typeof x === 'object' && (x as ScheduleRef).kind === 'history' && Array.isArray((x as ScheduleRef).history);

/** Linha de turno vigente na data (histórico) ou a própria referência antiga. */
const rowAt = (date: Date, ref: unknown): unknown => (isScheduleRef(ref) ? assignmentFor(toOpDate(date), ref.history)?.row ?? null : ref);

/** Histórico só com o turno atual do perfil: vale desde sempre e a 6x1 termina no corte. */
export const historyFromCurrentRow = (row: ShiftRow | null): ScheduleRef => {
  const history: HistoryEntry[] = [{ validFrom: toOpDate('2000-01-01'), row }];
  if (row && (LEGACY_ROTATING_TURNS as readonly string[]).includes(row.name)) history.push({ validFrom: SCHEDULE_CUTOFF, row: null });
  return { kind: 'history', history };
};

/** Qualquer referência antiga (nome, objeto de turno, linha) → definição do domínio. */
const toDefinition = (x: unknown): ShiftDefinition | null => {
  if (!x) return null;
  if (typeof x === 'string') {
    if (parseFourByTwoKey(x)) return { type: 'fourByTwo', key: x };
    return shiftRowToDefinition({ name: x });
  }
  if (typeof x === 'object') {
    const o = x as Record<string, any>;
    return shiftRowToDefinition({
      name: o.name || o.shiftName || '',
      entry_time: o.entry_time || o.entry || null,
      exit_time: o.exit_time || o.exit || null,
      schedule_key: o.schedule_key || null,
      rotation: o.rotation ?? null,
    });
  }
  return null;
};

/** Escala do dia (domínio) para qualquer referência, a partir do corte. */
export const domainScheduleAt = (date: Date, ref: unknown): DomainDaySchedule => {
  const row = rowAt(date, ref);
  if (row && typeof row === 'object' && (row as any).status === 'Folga') return { kind: 'off', label: 'Folga' };
  return resolveShiftDay(toOpDate(date), toDefinition(row));
};

// ---------------------------------------------------------------------------
// Informação do turno no dia
// ---------------------------------------------------------------------------

export type ShiftScheduleInfo = { entry?: string; exit?: string; status?: string; shiftName: string; lunchMinutes?: number };

const toInfo = (s: DomainDaySchedule): ShiftScheduleInfo => {
  if (s.kind === 'work') return { entry: s.entry, exit: s.exit, shiftName: s.label, lunchMinutes: s.lunchMinutes };
  if (s.kind === 'off') return { status: 'Folga', shiftName: 'Folga' };
  return { shiftName: 'Sem escala' };
};

/** Resolve as informações de horário de turno para uma data e referência de turno (ou histórico). */
export function resolveShiftScheduleInfo(date: Date, shiftOrTurn?: any): ShiftScheduleInfo {
  const row = rowAt(date, shiftOrTurn);
  if (isBeforeCutoff(toOpDate(date))) return legacyResolveShiftScheduleInfo(date, row ?? undefined);
  return toInfo(domainScheduleAt(date, shiftOrTurn));
}

/** Almoço previsto no dia (0 quando não há escala ou é folga). */
export const plannedLunchMinutes = (date: Date, ref: unknown): number => {
  const s = domainScheduleAt(date, ref);
  return s.kind === 'work' ? s.lunchMinutes : 0;
};

// ---------------------------------------------------------------------------
// Validação de horário contra o turno
// ---------------------------------------------------------------------------

const inInterval = (time: string, start: string, end: string): boolean => {
  if (!time) return true;
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  const t = toMin(time);
  const s = toMin(start);
  const e = toMin(end);
  return s <= e ? t >= s && t <= e : t >= s || t <= e;
};

export const validateTimesAgainstShift = (
  horaInicio: string,
  horaFinal: string,
  date: Date,
  shift: { name: string; entry_time?: string | null; exit_time?: string | null } | ScheduleRef | null,
): { isValid: boolean; shiftRangeStr?: string; offTime?: string } => {
  const row = rowAt(date, shift) as { name: string; entry_time?: string | null; exit_time?: string | null } | null;
  if (isBeforeCutoff(toOpDate(date))) return legacyValidateTimesAgainstShift(horaInicio, horaFinal, date, row);

  const s = domainScheduleAt(date, shift);
  // Sem escala: sem aviso de "fora do turno"
  if (s.kind === 'none') return { isValid: true };
  if (s.kind === 'off') {
    return horaInicio || horaFinal ? { isValid: false, shiftRangeStr: 'Folga', offTime: horaInicio || horaFinal } : { isValid: true };
  }
  const range = `${s.entry} às ${s.exit}`;
  if (horaInicio && !inInterval(horaInicio, s.entry, s.exit)) return { isValid: false, shiftRangeStr: range, offTime: horaInicio };
  if (horaFinal && !inInterval(horaFinal, s.entry, s.exit)) return { isValid: false, shiftRangeStr: range, offTime: horaFinal };
  return { isValid: true };
};

// ---------------------------------------------------------------------------
// Tempos do dia: OS, Percurso, Almoço, Aguardando e Hora parada
// ---------------------------------------------------------------------------

export interface DailyTimesBreakdown {
  osMinutes: number;
  percursoMinutes: number;
  waitingMinutes: number;
  /** Almoço registrado no dia. */
  lunchMinutes: number;
  /** Hora parada = Aguardando serviço + Almoço. */
  idleMinutes: number;
  totalMinutes: number;
  waitingIntervals: Interval[];
  lunchIntervals: Interval[];
  shiftInfo: ShiftScheduleInfo;
}

/**
 * Tempos do dia. "Aguardando serviço" = lacunas dentro do turno vigente na data;
 * almoço ocupa o turno e nunca vira espera.
 */
export function calculateDailyTimesAndGaps(osList: any[], date: Date, shiftOrTurn?: any): DailyTimesBreakdown {
  const shiftInfo = resolveShiftScheduleInfo(date, shiftOrTurn);
  const window = shiftInfo.status === 'Folga' || !shiftInfo.entry || !shiftInfo.exit ? null : { entry: shiftInfo.entry, exit: shiftInfo.exit };
  const t = computeDayTimes(Array.isArray(osList) ? osList : [], window);
  return {
    osMinutes: t.osMinutes,
    percursoMinutes: t.percursoMinutes,
    waitingMinutes: t.waitingMinutes,
    lunchMinutes: t.lunchMinutes,
    idleMinutes: t.idleMinutes,
    totalMinutes: t.totalMinutes,
    waitingIntervals: t.waitingIntervals,
    lunchIntervals: t.lunchIntervals,
    shiftInfo,
  };
}

// ---------------------------------------------------------------------------
// Apontamento: horário do dia e "Gerar escala"
// ---------------------------------------------------------------------------

export interface TimesheetDaySchedule {
  entry?: string;
  exit?: string;
  status?: string;
}

/** Horário do turno para o Apontamento (entrada/saída ou Folga). `{}` = sem escala. */
export const timesheetScheduleAt = (day: Date, ref: unknown): TimesheetDaySchedule => {
  const row = rowAt(day, ref);
  if (isBeforeCutoff(toOpDate(day))) {
    if (!row || typeof row !== 'object') return {};
    return legacyTimesheetScheduleForDay(day, row as { name: string; entry_time?: string | null; exit_time?: string | null });
  }
  const s = domainScheduleAt(day, ref);
  if (s.kind === 'work') return { entry: s.entry, exit: s.exit };
  if (s.kind === 'off') return { status: 'Folga' };
  return {};
};

/** Gera o mês com um resolvedor por dia (dias sem escala ficam de fora). */
export const generateMonthlyApontamentos = (monthDate: Date, resolve: (day: Date) => TimesheetDaySchedule): Apontamento[] =>
  eachDayOfInterval({ start: startOfMonth(monthDate), end: endOfMonth(monthDate) })
    .map(day => ({ day, s: resolve(day) }))
    .filter(({ s }) => s.entry || s.exit || s.status)
    .map(({ day, s }) => ({
      date: format(day, 'yyyy-MM-dd'),
      entry_time: s.entry,
      exit_time: s.exit,
      status: s.status,
      created_at: new Date().toISOString(),
    }));

export interface TurnOption {
  value: string;
  label: string;
}

export const MY_SCHEDULE = 'mine';

/** Opções de "Gerar escala": minha escala, 4x2, fixos e (só antes do corte) a 6x1. */
export const turnOptionsForMonth = (monthDate: Date, rows: readonly ShiftRow[]): TurnOption[] => {
  const first = toOpDate(startOfMonth(monthDate));
  const last = toOpDate(endOfMonth(monthDate));
  const options: TurnOption[] = [{ value: MY_SCHEDULE, label: 'Minha escala (conforme histórico)' }];
  if (last >= SCHEDULE_CUTOFF) options.push(...FOUR_BY_TWO_KEYS.map(k => ({ value: k, label: fourByTwoLabel(k) })));
  for (const r of rows) {
    if (r.entry_time && r.exit_time && !r.schedule_key) options.push({ value: `row:${r.ref_code}`, label: `${r.name} (${r.entry_time.slice(0, 5)}–${r.exit_time.slice(0, 5)})` });
    else if (isSelectableCustomRow(r)) options.push({ value: `row:${r.ref_code}`, label: r.name });
  }
  if (isBeforeCutoff(first)) options.push(...LEGACY_ROTATING_TURNS.map(t => ({ value: t, label: `${t} · 6x1 (até 15/12/2026)` })));
  return options;
};

/** Resolvedor de um dia para a opção escolhida em "Gerar escala". */
export const resolverForTurnOption = (option: string, ref: unknown, rows: readonly ShiftRow[]) => (day: Date): TimesheetDaySchedule => {
  if (option === MY_SCHEDULE) return timesheetScheduleAt(day, ref);
  if (parseFourByTwoKey(option)) return timesheetScheduleAt(day, option);
  if (option.startsWith('row:')) {
    const row = rows.find(r => String(r.ref_code) === option.slice(4));
    return row ? timesheetScheduleAt(day, row) : {};
  }
  if ((LEGACY_ROTATING_TURNS as readonly string[]).includes(option) && isBeforeCutoff(toOpDate(day))) {
    const { entry, exit, status } = legacyGetShiftSchedule(day, option);
    return { entry, exit, status };
  }
  return {};
};

// ---------------------------------------------------------------------------
// Compatibilidade
// ---------------------------------------------------------------------------

/** @deprecated Nomes da 6x1 + fixos antigos. Use `turnOptionsForMonth`. */
export type ShiftTurn = 'Turno A' | 'Turno B' | 'Turno C' | 'Turno Dia 07:00 - 17:00' | 'Turno Dia 07:30 - 17:00';
/** @deprecated */
export const ROTATING_TURNS_ONLY: ShiftTurn[] = [...LEGACY_ROTATING_TURNS];
/** @deprecated */
export const ALL_TURNS: ShiftTurn[] = ['Turno A', 'Turno B', 'Turno C', 'Turno Dia 07:00 - 17:00', 'Turno Dia 07:30 - 17:00'];

/** Linha de escala personalizada publicada e não arquivada (aparece nos seletores). */
export const isSelectableCustomRow = (row: ShiftRow) => !!parseCustomKey(row.schedule_key) && !!row.rotation && !row.rotation.archived && row.rotation.versions.length > 0;

/** Linhas que podem ser escolhidas como escala (esconde as personalizadas arquivadas). */
export const selectableShiftRows = (rows: readonly ShiftRow[]) => rows.filter(r => !parseCustomKey(r.schedule_key) || isSelectableCustomRow(r));

/** Rótulo curto de um turno (4x2, fixo, 6x1 ou personalizado). */
export const shiftLabel = (row: ShiftRow | null | undefined): string => {
  if (!row) return 'Sem escala';
  if (row.schedule_key && parseFourByTwoKey(row.schedule_key)) return fourByTwoLabel(row.schedule_key);
  if ((LEGACY_ROTATING_TURNS as readonly string[]).includes(row.name)) return `${row.name} · 6x1 (até 15/12/2026)`;
  return row.name;
};
