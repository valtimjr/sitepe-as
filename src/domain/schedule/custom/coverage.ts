/** Cobertura: quantos grupos estão em cada horário, e onde falta alguém. */
import { addDays, type OpDate } from '../types';
import { groupSlot, slotAtPosition } from './cycle';
import type { GroupRule, ShiftTypeId, VersionBody } from './types';

/** Defasagens espalhadas: `spreadOffsets(12, 3)` = `[0, 4, 8]`. */
export const spreadOffsets = (length: number, groups: number): number[] =>
  Array.from({ length: groups }, (_, i) => Math.floor((i * length) / Math.max(1, groups)));

const countSlots = (slots: ReadonlyArray<ShiftTypeId | null | undefined>) => {
  const out = new Map<ShiftTypeId, number>();
  for (const s of slots) if (s) out.set(s, (out.get(s) ?? 0) + 1);
  return out;
};

/** Contagem por horário numa posição do ciclo (rodapé da grade do editor). */
export const coverageAtPosition = (body: Pick<VersionBody, 'unit' | 'length' | 'base'>, rules: readonly GroupRule[], pos: number) =>
  countSlots(rules.map(r => slotAtPosition(body, r, pos)));

/** Contagem por horário numa data. */
export const coverageOn = (body: VersionBody, date: OpDate) => countSlots(body.groups.map(g => groupSlot(body, g.groupId, date)));

export interface CoverageGap {
  date: OpDate;
  missing: ShiftTypeId[];
}

/** Dias em que algum horário marcado como "precisa ter alguém" fica vazio. */
export const gapsInRange = (body: VersionBody, from: OpDate, days: number): CoverageGap[] => {
  if (!body.coverage.length) return [];
  const out: CoverageGap[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (date < body.anchor) continue;
    const counts = coverageOn(body, date);
    const missing = body.coverage.filter(id => !counts.get(id));
    if (missing.length) out.push({ date, missing });
  }
  return out;
};
