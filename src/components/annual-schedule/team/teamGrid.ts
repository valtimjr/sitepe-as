/**
 * Lógica da escala da equipe, em funções puras. A matriz pessoa × dia é a única fonte:
 * a tabela lê as linhas e o calendário lê as faixas montadas a partir delas.
 */
import { assignmentFor, isBeforeCutoff, opDateToDate, parseFourByTwoKey, toOpDate, type OpDate } from '@/domain/schedule';
import { shiftLabel, type ScheduleRef, type ShiftRow } from '@/services/shiftService';
import { normalizeSearch } from '@/lib/textNormalize';
import type { TeamMember } from '@/types/scheduleTeam';
import { vacationOn, type Vacation } from '@/types/vacation';
import { NONE, cellFor, vacationCell, type CellCode, type CellInfo } from '../dayInfo';

export interface TeamPerson {
  id: string;
  name: string;
  /** Nome usado dentro das faixas. */
  shortName: string;
  kind: 'user' | 'guest' | 'removed';
  /** Histórico do usuário; `null` para pessoas sem conta e removidos. */
  ref: ScheduleRef | null;
  /** Grupo 4x2 da pessoa sem conta. */
  scheduleKey: string | null;
  /** Períodos de férias da pessoa. */
  vacations: Vacation[];
}

export interface TeamRow {
  person: TeamPerson;
  cells: CellInfo[];
  /** Escala vigente no mês (mais de uma quando há troca no meio). */
  scheduleLabel: string;
}

export interface TeamDay {
  date: OpDate;
  bands: Record<CellCode | 'none', TeamPerson[]>;
  /** Faixas sem ninguém (só a partir do início da 4x2). */
  gaps: Array<'D' | 'N'>;
}

export interface TeamMonth {
  year: number;
  /** 0–11 */
  month: number;
  rows: TeamRow[];
  days: TeamDay[];
  /** Nº de dias com alguma faixa descoberta. */
  uncovered: number;
  /** Pessoas sem escala em nenhum dia do mês. */
  withoutSchedule: TeamPerson[];
  /** Há dias da 6x1 no mês. */
  legacy: boolean;
}

export const GAP_LABEL = { D: 'Sem ninguém no Dia', N: 'Sem ninguém na Noite' } as const;

const REMOVED_NAME = 'Usuário removido';
const UNNAMED = 'Sem nome';

// ---------- Pessoas ----------

/** Primeiro nome; repetidos ganham a inicial do sobrenome e, se preciso, o sobrenome ou o nome todo. */
export const shortNames = (names: readonly string[]): string[] => {
  const parts = names.map(n => n.trim().split(/\s+/));
  const levels = parts.map((p, i) => {
    const last = p.length > 1 ? p[p.length - 1] : '';
    return [p[0], last ? `${p[0]} ${last[0].toUpperCase()}.` : p[0], last ? `${p[0]} ${last}` : p[0], names[i].trim()];
  });
  return names.map((name, i) => {
    if (name === UNNAMED || name === REMOVED_NAME) return name;
    const first = normalizeSearch(parts[i][0]);
    const group = levels.filter((_, j) => normalizeSearch(parts[j][0]) === first);
    const level = [0, 1, 2].find(l => new Set(group.map(g => normalizeSearch(g[l]))).size === group.length) ?? 3;
    return levels[i][level];
  });
};

interface TeamUser {
  id: string;
  first_name: string | null;
  last_name: string | null;
}

/** Membros salvos → pessoas com nome, escala e férias, na mesma ordem. */
export const resolveMembers = <U extends TeamUser>(
  members: readonly TeamMember[],
  users: readonly U[],
  refOf: (user: U) => ScheduleRef,
  vacations: readonly Vacation[] = [],
): TeamPerson[] => {
  const byId = new Map(users.map(u => [u.id, u]));
  const vacationsOf = (id: string) => vacations.filter(v => v.personId === id);
  const people = members.map((m): TeamPerson => {
    if (m.type === 'guest') return { id: m.id, name: m.name, shortName: '', kind: 'guest', ref: null, scheduleKey: m.scheduleKey, vacations: vacationsOf(m.id) };
    const u = byId.get(m.userId);
    if (!u) return { id: m.userId, name: REMOVED_NAME, shortName: '', kind: 'removed', ref: null, scheduleKey: null, vacations: [] };
    const name = [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || UNNAMED;
    return { id: u.id, name, shortName: '', kind: 'user', ref: refOf(u), scheduleKey: null, vacations: vacationsOf(u.id) };
  });
  const short = shortNames(people.map(p => p.name));
  return people.map((p, i) => ({ ...p, shortName: short[i] }));
};

// ---------- Escala ----------

const rowOn = (person: TeamPerson, date: OpDate): ShiftRow | null => (person.ref ? assignmentFor(date, person.ref.history)?.row ?? null : null);

/** "12 dias G1", "Semanal G2" ou o nome do turno. */
export const shortKeyLabel = (key: string) => {
  const p = parseFourByTwoKey(key);
  return p ? `${p.modality === 'doze' ? '12 dias' : 'Semanal'} G${p.group}` : key;
};

/** Escala da pessoa na data. */
export const personScheduleLabel = (person: TeamPerson, date: OpDate): string => {
  if (person.scheduleKey) return shortKeyLabel(person.scheduleKey);
  const row = rowOn(person, date);
  return row?.schedule_key && parseFourByTwoKey(row.schedule_key) ? shortKeyLabel(row.schedule_key) : shiftLabel(row);
};

/** Escala normal da pessoa na data, sem considerar as férias. */
const scheduleCell = (person: TeamPerson, date: OpDate): CellInfo => {
  if (person.scheduleKey) return cellFor(date, person.scheduleKey, null);
  // Sem turno na data: não usa o padrão 07:00–17:00 que a 6x1 assumia nos cálculos
  if (!rowOn(person, date)) return NONE;
  return cellFor(date, 'mine', person.ref);
};

/** O que a pessoa faz na data: férias valem sobre qualquer escala. */
export const personCell = (person: TeamPerson, date: OpDate): CellInfo => {
  const vacation = vacationOn(person.vacations, person.id, date);
  return vacation ? vacationCell(vacation) : scheduleCell(person, date);
};

const buildDay = (date: OpDate, index: number, rows: readonly TeamRow[]): TeamDay => {
  const bands: TeamDay['bands'] = { D: [], N: [], I: [], F: [], V: [], none: [] };
  for (const r of rows) bands[r.cells[index].code ?? 'none'].push(r.person);
  // A cobertura segue a escala normal: quem está de férias conta como se estivesse trabalhando
  const covered = new Set(rows.map(r => (r.cells[index].code === 'V' ? scheduleCell(r.person, date).code : r.cells[index].code)));
  const gaps = isBeforeCutoff(date) ? [] : (['D', 'N'] as const).filter(c => !covered.has(c));
  return { date, bands, gaps };
};

export const buildTeamMonth = (people: readonly TeamPerson[], year: number, month: number): TeamMonth => {
  const total = new Date(year, month + 1, 0).getDate();
  const dates = Array.from({ length: total }, (_, i) => toOpDate(new Date(year, month, i + 1)));
  const rows = people.map(
    (person): TeamRow => ({
      person,
      cells: dates.map(d => personCell(person, d)),
      scheduleLabel: [...new Set(dates.map(d => personScheduleLabel(person, d)))].join(' → '),
    }),
  );
  const days = dates.map((d, i) => buildDay(d, i, rows));
  return {
    year,
    month,
    rows,
    days,
    uncovered: days.filter(d => d.gaps.length).length,
    withoutSchedule: rows.filter(r => r.cells.every(c => !c.code)).map(r => r.person),
    legacy: rows.some(r => r.cells.some(c => c.legacy)),
  };
};

// ---------- Calendário ----------

/** Linhas reservadas em cada faixa, iguais nos 7 dias da semana para alinhar a Noite. */
export interface BandRows {
  D: number;
  N: number;
}

/** Espaços antes do dia 1 (semana começa no domingo). */
export const leadingBlanks = (m: TeamMonth) => new Date(m.year, m.month, 1).getDay();

/** `BandRows` da semana de cada dia do mês. */
export const bandRowsByDay = (m: TeamMonth): BandRows[] => {
  const blanks = leadingBlanks(m);
  const weeks: BandRows[] = [];
  m.days.forEach((d, i) => {
    const w = Math.floor((blanks + i) / 7);
    const cur = weeks[w] ?? { D: 1, N: 1 };
    weeks[w] = { D: Math.max(cur.D, d.bands.D.length), N: Math.max(cur.N, d.bands.N.length) };
  });
  return m.days.map((_, i) => weeks[Math.floor((blanks + i) / 7)]);
};

// ---------- Textos ----------

export const uncoveredText = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'} sem cobertura neste mês`;

/** "18 (Noite), 19 (Dia e Noite)" */
export const uncoveredList = (m: TeamMonth) =>
  m.days
    .filter(d => d.gaps.length)
    .map(d => `${opDateToDate(d.date).getDate()} (${d.gaps.map(g => (g === 'D' ? 'Dia' : 'Noite')).join(' e ')})`)
    .join(', ');
