import { SCHEDULE_CUTOFF, addDays, daysBetween, type DayCode, type FourByTwoModality, type OpDate, type Turn } from './types';

/** Data em que todos os grupos começam (dia 0 do ciclo). */
export const FOUR_BY_TWO_ANCHOR = SCHEDULE_CUTOFF;

export const FOUR_BY_TWO_HOURS: Record<Turn, { entry: string; exit: string }> = {
  dia: { entry: '07:00', exit: '19:00' },
  noite: { entry: '19:00', exit: '07:00' },
};

/** Almoço previsto num dia de 12h. */
export const FOUR_BY_TWO_LUNCH_MINUTES = 120;

interface GroupDef { readonly group: number; readonly phase: number; readonly description: string }

interface ModalityDef { readonly label: string; readonly description: string; readonly pattern: string; readonly groups: readonly GroupDef[] }

/**
 * Escalas como dados, iguais à planilha do site Escala-Usina.
 * Código do dia = `pattern[(dias desde 16/12/2026 + fase) % pattern.length]`.
 * - 12 dias: ciclo de 24 dias, 4 pessoas (fases 12, 10, 0, 22).
 * - Semanal: ciclo de 12 dias, 3 pessoas (fases 0, 4, 8).
 */
export const FOUR_BY_TWO = {
  doze: {
    label: 'Escala 12 dias',
    description: 'O turno troca a cada 12 dias: 4 noites e 2 folgas, duas vezes; depois 4 dias e 2 folgas, duas vezes.',
    pattern: 'NNNNFFNNNNFFDDDDFFDDDDFF',
    groups: [
      { group: 1, phase: 12, description: 'Pessoa 1 na planilha' },
      { group: 2, phase: 10, description: 'Pessoa 2 na planilha' },
      { group: 3, phase: 0, description: 'Pessoa 3 na planilha' },
      { group: 4, phase: 22, description: 'Pessoa 4 na planilha' },
    ],
  },
  semanal: {
    label: 'Escala semanal',
    description: '4 dias e 2 folgas, depois 4 noites e 2 folgas. O turno troca a cada 6 dias.',
    pattern: 'DDDDFFNNNNFF',
    groups: [
      { group: 1, phase: 0, description: 'Pessoa 1 na planilha' },
      { group: 2, phase: 4, description: 'Pessoa 2 na planilha' },
      { group: 3, phase: 8, description: 'Pessoa 3 na planilha' },
    ],
  },
} as const satisfies Record<FourByTwoModality, ModalityDef>;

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

/** "Pessoa n na planilha" do grupo. */
export const fourByTwoGroupDescription = (key: string) => {
  const p = parseFourByTwoKey(key);
  return p ? FOUR_BY_TWO[p.modality].groups.find(g => g.group === p.group)!.description : '';
};

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** D, N ou F do grupo na data. `null` antes do início da escala ou chave inválida. */
export const fourByTwoDayCode = (key: string, date: OpDate): DayCode | null => {
  const p = parseFourByTwoKey(key);
  if (!p) return null;
  const days = daysBetween(FOUR_BY_TWO_ANCHOR, date);
  if (days < 0) return null;
  const { pattern, groups } = FOUR_BY_TWO[p.modality];
  const g = groups.find(x => x.group === p.group)!;
  return pattern[mod(days + g.phase, pattern.length)] as DayCode;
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
