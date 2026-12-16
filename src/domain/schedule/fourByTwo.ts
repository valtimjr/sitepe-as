import { SCHEDULE_CUTOFF, addDays, daysBetween, type DayCode, type FourByTwoModality, type OpDate, type Turn } from './types';

/** Data em que todos os grupos começam (dia 0 do ciclo). */
export const FOUR_BY_TWO_ANCHOR = SCHEDULE_CUTOFF;

export const FOUR_BY_TWO_HOURS: Record<Turn, { entry: string; exit: string }> = {
  dia: { entry: '07:00', exit: '19:00' },
  noite: { entry: '19:00', exit: '07:00' },
};

/** Almoço previsto num dia de 12h. */
export const FOUR_BY_TWO_LUNCH_MINUTES = 120;

interface DozeGroup { readonly group: number; readonly phase: number }
interface SemanalGroup { readonly group: number; readonly workPhase: number; readonly firstTurn: Turn }

interface ScheduleDefinition {
  readonly doze: { readonly label: string; readonly description: string; readonly pattern: string; readonly groups: readonly DozeGroup[] };
  readonly semanal: { readonly label: string; readonly description: string; readonly workPattern: string; readonly groups: readonly SemanalGroup[] };
}

/**
 * Escalas como dados.
 * - 12 dias: ciclo de 24 dias (4N 2F 4N 2F 4D 2F 4D 2F). Grupos defasados em 4 dias:
 *   todo dia há 2 grupos na noite, 2 no dia e 2 de folga.
 * - Semanal: 4 dias de trabalho e 2 de folga (ciclo de 6); o turno alterna a cada 7 dias
 *   contados de 16/12/2026. Grupos 1–3 começam no dia, 4–6 na noite, defasados em 2 dias.
 */
export const FOUR_BY_TWO = {
  doze: {
    label: 'Escala 12 dias',
    description: 'O turno troca a cada 12 dias: 4 noites e 2 folgas, duas vezes; depois 4 dias e 2 folgas, duas vezes.',
    pattern: 'NNNNFFNNNNFFDDDDFFDDDDFF',
    groups: [
      { group: 1, phase: 0 },
      { group: 2, phase: 4 },
      { group: 3, phase: 8 },
      { group: 4, phase: 12 },
      { group: 5, phase: 16 },
      { group: 6, phase: 20 },
    ],
  },
  semanal: {
    label: 'Escala semanal',
    description: '4 dias de trabalho e 2 de folga. O turno (dia/noite) troca toda semana.',
    workPattern: 'TTTTFF',
    groups: [
      { group: 1, workPhase: 0, firstTurn: 'dia' },
      { group: 2, workPhase: 2, firstTurn: 'dia' },
      { group: 3, workPhase: 4, firstTurn: 'dia' },
      { group: 4, workPhase: 0, firstTurn: 'noite' },
      { group: 5, workPhase: 2, firstTurn: 'noite' },
      { group: 6, workPhase: 4, firstTurn: 'noite' },
    ],
  },
} as const satisfies ScheduleDefinition;

const KEY_PREFIX: Record<FourByTwoModality, string> = { doze: '4x2-12d-g', semanal: '4x2-sem-g' };

export const fourByTwoKey = (modality: FourByTwoModality, group: number) => `${KEY_PREFIX[modality]}${group}`;

export const parseFourByTwoKey = (key: string): { modality: FourByTwoModality; group: number } | null => {
  const m = /^4x2-(12d|sem)-g(\d+)$/.exec(key);
  if (!m) return null;
  const modality: FourByTwoModality = m[1] === '12d' ? 'doze' : 'semanal';
  const group = Number(m[2]);
  return FOUR_BY_TWO[modality].groups.some(g => g.group === group) ? { modality, group } : null;
};

export const fourByTwoLabel = (key: string) => {
  const p = parseFourByTwoKey(key);
  return p ? `${FOUR_BY_TWO[p.modality].label} · Grupo ${p.group}` : key;
};

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** D, N ou F do grupo na data. `null` antes do início da escala ou chave inválida. */
export const fourByTwoDayCode = (key: string, date: OpDate): DayCode | null => {
  const p = parseFourByTwoKey(key);
  if (!p) return null;
  const days = daysBetween(FOUR_BY_TWO_ANCHOR, date);
  if (days < 0) return null;

  if (p.modality === 'doze') {
    const { pattern, groups } = FOUR_BY_TWO.doze;
    const g = groups.find(x => x.group === p.group)!;
    return pattern[mod(days + g.phase, pattern.length)] as DayCode;
  }

  const { workPattern, groups } = FOUR_BY_TWO.semanal;
  const g = groups.find(x => x.group === p.group)!;
  if (workPattern[mod(days + g.workPhase, workPattern.length)] !== 'T') return 'F';
  const week = Math.floor(days / 7);
  const turn: Turn = week % 2 === 0 ? g.firstTurn : g.firstTurn === 'dia' ? 'noite' : 'dia';
  return turn === 'dia' ? 'D' : 'N';
};

/** Sequência de códigos a partir de `from` (prévia da janela e tabelas de conferência). */
export const fourByTwoPreview = (key: string, from: OpDate, count: number): Array<{ date: OpDate; code: DayCode | null }> =>
  Array.from({ length: count }, (_, i) => {
    const date = addDays(from, i);
    return { date, code: fourByTwoDayCode(key, date) };
  });

export const FOUR_BY_TWO_KEYS: string[] = (['doze', 'semanal'] as const).flatMap(m =>
  FOUR_BY_TWO[m].groups.map(g => fourByTwoKey(m, g.group)),
);
