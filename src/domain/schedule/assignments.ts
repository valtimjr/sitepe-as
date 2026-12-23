import { parseFourByTwoKey } from './fourByTwo';
import { LEGACY_FIXED_HOURS, hhmm } from './fixed';
import { SCHEDULE_CUTOFF, toOpDate, type Assignment, type OpDate, type ShiftDefinition } from './types';
import { asGroupId, type CustomRotation, type GroupId } from './custom/types';

/** Linha da tabela `shifts` (o que importa para o domínio). */
export interface ShiftRowLike {
  name: string;
  entry_time?: string | null;
  exit_time?: string | null;
  schedule_key?: string | null;
  /** Escala personalizada (versões validadas), juntada por `fetchShifts`. */
  rotation?: CustomRotation | null;
}

const SIX_BY_ONE = ['Turno A', 'Turno B', 'Turno C'] as const;

export const CUSTOM_KEY_PREFIX = 'custom:';

/** `custom:<groupId>` → id do grupo. */
export const parseCustomKey = (key: string | null | undefined): GroupId | null =>
  key && key.startsWith(CUSTOM_KEY_PREFIX) && key.length > CUSTOM_KEY_PREFIX.length ? asGroupId(key.slice(CUSTOM_KEY_PREFIX.length)) : null;

/** Linha de `shifts` → definição do domínio. `null` = turno desconhecido (sem escala). */
export const shiftRowToDefinition = (row: ShiftRowLike | null | undefined): ShiftDefinition | null => {
  if (!row) return null;
  const groupId = parseCustomKey(row.schedule_key);
  if (groupId) return { type: 'custom', groupId, rotation: row.rotation ?? null };
  if (row.schedule_key && parseFourByTwoKey(row.schedule_key)) return { type: 'fourByTwo', key: row.schedule_key };
  if ((SIX_BY_ONE as readonly string[]).includes(row.name)) return { type: 'sixByOne', turn: row.name as (typeof SIX_BY_ONE)[number] };
  if (row.entry_time && row.exit_time) return { type: 'fixed', name: row.name, entry: hhmm(row.entry_time), exit: hhmm(row.exit_time), sundayOff: true };
  const legacy = LEGACY_FIXED_HOURS[row.name];
  if (legacy) return { type: 'fixed', name: row.name, ...legacy };
  return null;
};

/** Histórico ordenado por data (a última troca do mesmo dia vence). */
export const sortAssignments = <T extends { validFrom: OpDate }>(list: readonly T[]): T[] =>
  list.map((a, i) => [a, i] as const).sort((x, y) => x[0].validFrom.localeCompare(y[0].validFrom) || x[1] - y[1]).map(([a]) => a);

/** Entrada do histórico que vale na data (a mais recente com `validFrom <= date`). */
export const assignmentFor = <T extends { validFrom: OpDate }>(date: OpDate, list: readonly T[]): T | undefined => {
  let found: T | undefined;
  for (const a of sortAssignments(list)) {
    if (a.validFrom <= date) found = a;
    else break;
  }
  return found;
};

/**
 * Histórico a partir só do `profile.shift_code` (quando ainda não há registros):
 * o turno vale desde sempre e, se for 6x1, vira "sem escala" no corte.
 */
export const assignmentsFromCurrentShift = (shift: ShiftDefinition | null): Assignment[] => {
  const base: Assignment[] = [{ validFrom: toOpDate('2000-01-01'), shift }];
  if (shift?.type === 'sixByOne') base.push({ validFrom: SCHEDULE_CUTOFF, shift: null });
  return base;
};
