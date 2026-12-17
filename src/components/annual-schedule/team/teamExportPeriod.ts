/** Períodos da exportação da escala da equipe, em funções puras. */

export interface YearMonth {
  year: number;
  /** 0–11 */
  month: number;
}

/** Limite por exportação, para não travar o celular. */
export const MAX_EXPORT_MONTHS = 24;

export const MONTH_ABBR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] as const;

const indexOf = ({ year, month }: YearMonth) => year * 12 + month;
const fromIndex = (i: number): YearMonth => ({ year: Math.floor(i / 12), month: i % 12 });
const short = (m: YearMonth) => `${MONTH_ABBR[m.month]}/${m.year}`;

export const RANGE_ERROR = 'O fim não pode ser antes do início.';

/** `to` vem antes de `from`. */
export const isInvertedRange = (from: YearMonth, to: YearMonth) => indexOf(to) < indexOf(from);

/** Todos os meses de `from` até `to`, inclusive. Pode atravessar anos. */
export const monthsInRange = (from: YearMonth, to: YearMonth): YearMonth[] => {
  if (isInvertedRange(from, to)) throw new RangeError(RANGE_ERROR);
  const start = indexOf(from);
  return Array.from({ length: indexOf(to) - start + 1 }, (_, i) => fromIndex(start + i));
};

/** Meses marcados num ano, em ordem. */
export const pickedMonths = (year: number, picked: Iterable<number>): YearMonth[] =>
  [...new Set(picked)].sort((a, b) => a - b).map(month => ({ year, month }));

const isContiguous = (months: readonly YearMonth[]) => months.every((m, i) => i === 0 || indexOf(m) === indexOf(months[i - 1]) + 1);

/** "nov/2026 a mar/2027", "jan, mar, jul 2026" ou "nov/2026". */
export const periodLabel = (months: readonly YearMonth[]): string => {
  if (months.length === 0) return '';
  if (months.length === 1) return short(months[0]);
  if (isContiguous(months)) return `${short(months[0])} a ${short(months[months.length - 1])}`;
  const year = months[0].year;
  if (months.every(m => m.year === year)) return `${months.map(m => MONTH_ABBR[m.month]).join(', ')} ${year}`;
  return months.map(short).join(', ');
};

/** Parte do nome do arquivo: igual ao rótulo, ou "meses personalizados" quando avulsos de anos diferentes. */
export const periodFileLabel = (months: readonly YearMonth[]): string => {
  const sameYear = months.every(m => m.year === months[0]?.year);
  return isContiguous(months) || sameYear ? periodLabel(months) : 'meses personalizados';
};

/** Aviso que impede a exportação, ou `null` quando está tudo certo. */
export const periodError = (months: readonly YearMonth[]): string | null => {
  if (months.length === 0) return 'Marque pelo menos um mês.';
  if (months.length > MAX_EXPORT_MONTHS) return `Escolha no máximo ${MAX_EXPORT_MONTHS} meses por vez.`;
  return null;
};

export const monthCountText = (n: number) => `${n} ${n === 1 ? 'mês' : 'meses'}`;
