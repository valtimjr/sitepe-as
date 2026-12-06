import { normalizeSearch } from '@/lib/textNormalize';

export interface RankablePart {
  codigo?: string | null;
  descricao?: string | null;
  name?: string | null;
  tags?: string | null;
}

/** Campos já normalizados (minúsculas, sem acento). */
export interface NormalizedPartFields {
  tags: string;
  codigo: string;
  name: string;
  descricao: string;
  /** Todos os campos juntos, para conferir se cada termo aparece em algum. */
  all: string;
}

export interface SearchTerms {
  /** Termo inteiro normalizado (espaços colapsados). */
  phrase: string;
  terms: string[];
}

export const NO_MATCH = Infinity;

export const toSearchTerms = (query: string): SearchTerms => {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return { phrase: terms.join(' '), terms };
};

export const normalizePartFields = (part: RankablePart): NormalizedPartFields => {
  const tags = normalizeSearch(part.tags);
  const codigo = normalizeSearch(part.codigo);
  const name = normalizeSearch(part.name);
  const descricao = normalizeSearch(part.descricao);
  return { tags, codigo, name, descricao, all: `${tags} ${codigo} ${name} ${descricao}` };
};

/** 0 exato, 1 começa com, 2 contém, 3 todos os termos no campo, null sem correspondência. */
const fieldLevel = (field: string, { phrase, terms }: SearchTerms, split = false): number | null => {
  if (!phrase || !field) return null;
  const pieces = split ? field.split(/[,;]/).map(p => p.trim()) : null;
  if (field === phrase || pieces?.some(p => p === phrase)) return 0;
  if (field.startsWith(phrase) || pieces?.some(p => p.startsWith(phrase))) return 1;
  if (field.includes(phrase)) return 2;
  if (terms.every(t => field.includes(t))) return 3;
  return null;
};

/**
 * Pontuação de uma peça (menor = mais relevante). Mesma regra da função
 * `search_parts_unaccent` no banco: tags → código → nome → descrição.
 * Devolve `NO_MATCH` quando algum termo não aparece em nenhum campo.
 */
export const rankNormalized = (f: NormalizedPartFields, q: SearchTerms): number => {
  if (q.terms.length === 0) return 100;
  if (!q.terms.every(t => f.all.includes(t))) return NO_MATCH;
  const fields: [string, number, boolean][] = [
    [f.tags, 10, true],
    [f.codigo, 20, false],
    [f.name, 30, false],
    [f.descricao, 40, false],
  ];
  for (const [value, base, split] of fields) {
    const level = fieldLevel(value, q, split);
    if (level !== null) return base + level;
  }
  return 100;
};

export const rankPart = (part: RankablePart, q: SearchTerms): number =>
  rankNormalized(normalizePartFields(part), q);

const compareCode = (a?: string | null, b?: string | null) => (a || '').localeCompare(b || '');

/** Filtra e ordena por prioridade (tags, código, nome, descrição; depois código). */
export const sortPartsByPriority = <T extends RankablePart>(parts: T[], query: string): T[] => {
  const q = toSearchTerms(query);
  if (q.terms.length === 0) return parts;
  return parts
    .map(part => ({ part, score: rankPart(part, q) }))
    .filter(r => r.score !== NO_MATCH)
    .sort((a, b) => a.score - b.score || compareCode(a.part.codigo, b.part.codigo))
    .map(r => r.part);
};
