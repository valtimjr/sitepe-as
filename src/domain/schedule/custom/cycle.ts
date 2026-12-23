/** Posição no ciclo, por regra (nada é guardado dia a dia). */
import { addDays, daysBetween, opDateToDate, toOpDate, type DaySchedule, type OpDate, type Turn } from '../types';
import { assertNever, type CustomRotation, type CycleUnit, type GroupId, type GroupRule, type ShiftSnapshot, type Slot, type VersionBody } from './types';

/** Tamanho máximo do ciclo em cada unidade. */
export const CYCLE_LIMITS = { day: 366, week: 52, month: 12 } as const satisfies Record<CycleUnit, number>;

/** Células de cada unidade (mês = 31 colunas; dias 29–31 só valem nos meses que os têm). */
const UNIT_SLOTS = { day: 1, week: 7, month: 31 } as const satisfies Record<CycleUnit, number>;

export const slotCount = (unit: CycleUnit, length: number) => UNIT_SLOTS[unit] * length;

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Semanas começam na segunda; meses, no dia 1. */
export const normalizeAnchor = (unit: CycleUnit, date: OpDate): OpDate => {
  switch (unit) {
    case 'day':
      return date;
    case 'week': {
      const dow = opDateToDate(date).getDay();
      return addDays(date, -((dow + 6) % 7));
    }
    case 'month':
      return toOpDate(`${date.slice(0, 7)}-01`);
    default:
      return assertNever(unit);
  }
};

export const monthsBetween = (a: OpDate, b: OpDate) => {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
};

/** Índice da data na sequência base (`null` antes do início). */
export const cycleIndex = (unit: CycleUnit, length: number, anchor: OpDate, date: OpDate): number | null => {
  const start = normalizeAnchor(unit, anchor);
  if (date < start) return null;
  switch (unit) {
    case 'day':
    case 'week':
      return mod(daysBetween(start, date), slotCount(unit, length));
    case 'month':
      return mod(monthsBetween(start, date), length) * 31 + (Number(date.slice(8, 10)) - 1);
    default:
      return assertNever(unit);
  }
};

/** Célula do grupo numa posição da base (aplica a defasagem ou a sequência própria). */
export const slotAtPosition = (body: Pick<VersionBody, 'unit' | 'length' | 'base'>, rule: GroupRule, pos: number): Slot => {
  if ('pattern' in rule) return rule.pattern[pos] ?? null;
  const n = slotCount(body.unit, body.length);
  switch (body.unit) {
    case 'day':
      return body.base[mod(pos - rule.offset, n)] ?? null;
    case 'week':
      return body.base[mod(pos - rule.offset * 7, n)] ?? null;
    case 'month':
      return body.base[mod(Math.floor(pos / 31) - rule.offset, body.length) * 31 + (pos % 31)] ?? null;
    default:
      return assertNever(body.unit);
  }
};

/** Célula do grupo na data (`null` = sem escala; `undefined` = grupo fora da versão). */
export const groupSlot = (body: VersionBody, groupId: GroupId, date: OpDate): Slot | undefined => {
  const rule = body.groups.find(g => g.groupId === groupId);
  if (!rule) return undefined;
  const pos = cycleIndex(body.unit, body.length, body.anchor, date);
  return pos === null ? null : slotAtPosition(body, rule, pos);
};

/** Versão que vale na data (a mais recente com `validFrom <= date`). */
export const versionFor = (rotation: Pick<CustomRotation, 'versions'>, date: OpDate) => {
  let found: CustomRotation['versions'][number] | undefined;
  for (const v of [...rotation.versions].sort((a, b) => a.validFrom.localeCompare(b.validFrom))) {
    if (v.validFrom <= date) found = v;
    else break;
  }
  return found;
};

const turnOf = (entry: string, exit: string): Turn => (entry >= '18:00' || exit < entry ? 'noite' : 'dia');

/** Horário do dia (`DaySchedule`) a partir de um snapshot. */
export const snapshotToDay = (id: NonNullable<Slot>, s: ShiftSnapshot): DaySchedule => {
  const style = { shiftTypeId: id, code: s.code, color: s.color, kind: s.kind };
  switch (s.kind) {
    case 'work':
      return { kind: 'work', entry: s.entry, exit: s.exit, lunchMinutes: s.lunchMinutes, turn: turnOf(s.entry, s.exit), label: s.name, style };
    case 'off':
    case 'other':
      // "Outro" não conta como trabalho (Sobreaviso, Treinamento…)
      return { kind: 'off', label: s.name, style };
    default:
      return assertNever(s);
  }
};

/** Escala do grupo na data, conforme a versão vigente. */
export const resolveCustomDay = (rotation: Pick<CustomRotation, 'versions'> | null, groupId: GroupId, date: OpDate): DaySchedule => {
  if (!rotation) return { kind: 'none' };
  const v = versionFor(rotation, date);
  if (!v) return { kind: 'none' };
  const slot = groupSlot(v.body, groupId, date);
  if (!slot) return { kind: 'none' };
  const snap = v.body.shifts[slot];
  return snap ? snapshotToDay(slot, snap) : { kind: 'none' };
};

/** Dias de um ciclo completo a partir do início (meses têm o tamanho real). */
export const cycleDates = (unit: CycleUnit, length: number, anchor: OpDate): OpDate[] => {
  const start = normalizeAnchor(unit, anchor);
  const end =
    unit === 'month'
      ? toOpDate(new Date(opDateToDate(start).getFullYear(), opDateToDate(start).getMonth() + length, 1))
      : addDays(start, slotCount(unit, length));
  return Array.from({ length: daysBetween(start, end) }, (_, i) => addDays(start, i));
};
