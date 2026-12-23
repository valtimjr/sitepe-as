/** Resumo de cada grupo num ciclo completo. */
import { spanMinutes } from '../lunch';
import { cycleDates, groupSlot } from './cycle';
import type { GroupId, VersionBody } from './types';

export interface GroupStats {
  workDays: number;
  offDays: number;
  otherDays: number;
  emptyDays: number;
  /** Média de horas de trabalho por semana (duração do turno). */
  hoursPerWeek: number;
}

export const groupStats = (body: VersionBody, groupId: GroupId): GroupStats => {
  const dates = cycleDates(body.unit, body.length, body.anchor);
  const s: GroupStats = { workDays: 0, offDays: 0, otherDays: 0, emptyDays: 0, hoursPerWeek: 0 };
  let minutes = 0;
  for (const d of dates) {
    const slot = groupSlot(body, groupId, d);
    const snap = slot ? body.shifts[slot] : undefined;
    if (!snap) s.emptyDays++;
    else if (snap.kind === 'work') {
      s.workDays++;
      minutes += spanMinutes(snap.entry, snap.exit);
    } else if (snap.kind === 'off') s.offDays++;
    else s.otherDays++;
  }
  s.hoursPerWeek = dates.length ? Math.round((minutes / 60 / dates.length) * 7 * 10) / 10 : 0;
  return s;
};
