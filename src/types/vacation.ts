import { daysBetween, type OpDate } from '@/domain/schedule';

/** Período de férias de uma pessoa (datas inclusivas). */
export interface Vacation {
  id: string;
  /** Id do usuário ou do convidado da equipe. */
  personId: string;
  /** Preenchido quando a pessoa tem conta. */
  userId: string | null;
  startsOn: OpDate;
  endsOn: OpDate;
}

/** Férias da pessoa que cobrem a data. */
export const vacationOn = (list: readonly Vacation[], personId: string, date: OpDate): Vacation | undefined =>
  list.find(v => v.personId === personId && v.startsOn <= date && date <= v.endsOn);

const ddmm = (d: OpDate) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** "05/01 a 03/02" */
export const vacationRange = (v: Pick<Vacation, 'startsOn' | 'endsOn'>) => `${ddmm(v.startsOn)} a ${ddmm(v.endsOn)}`;

/** Dias do período, contando início e fim. */
export const vacationDays = (v: Pick<Vacation, 'startsOn' | 'endsOn'>) => daysBetween(v.startsOn, v.endsOn) + 1;
