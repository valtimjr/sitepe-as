import { supabase } from '@/integrations/supabase/client';
import { localDb, type Part as LocalPart } from '@/services/localDbService';
import type { Part } from '@/types/supabase';
import type { CompanyType } from '@/types/company';
import {
  NO_MATCH,
  normalizePartFields,
  rankNormalized,
  toSearchTerms,
  type NormalizedPartFields,
} from '@/lib/partSearchRank';

export type CatalogStatus = 'idle' | 'downloading' | 'ready';

export interface CatalogState {
  status: CatalogStatus;
  /** Peças já baixadas no download completo em andamento. */
  loaded: number;
  /** Total de peças no servidor (0 = desconhecido). */
  total: number;
  /** Muda sempre que o índice em memória muda (para refazer buscas). */
  revision: number;
}

interface CatalogMeta {
  count: number;
  maxUpdatedAt: string | null;
  complete: boolean;
}

export interface CatalogEntry {
  part: LocalPart;
  f: NormalizedPartFields;
}

const PAGE_SIZE = 1000;
const PARALLEL_PAGES = 4;
const COLUMNS = 'id, codigo, descricao, tags, name, itens_relacionados, updated_at';

const tableOf = (company: string) => (company === 'citrosuco' ? 'parts_citrosuco' : 'parts');
const metaKey = (company: CompanyType) => `autoboard_parts_catalog_${company}`;

const indexes = new Map<CompanyType, Map<string, CatalogEntry>>();
const indexLists = new Map<CompanyType, CatalogEntry[]>();
const indexLoads = new Map<CompanyType, Promise<CatalogEntry[]>>();
const syncs = new Map<CompanyType, Promise<void>>();
const lastSyncAt = new Map<CompanyType, number>();
const states = new Map<CompanyType, CatalogState>();
const listeners = new Map<CompanyType, Set<(s: CatalogState) => void>>();

// --- Metadados (localStorage) ---

const readMeta = (company: CompanyType): CatalogMeta | null => {
  try {
    const raw = localStorage.getItem(metaKey(company));
    return raw ? (JSON.parse(raw) as CatalogMeta) : null;
  } catch {
    return null;
  }
};

const writeMeta = (company: CompanyType, meta: CatalogMeta) => {
  try {
    localStorage.setItem(metaKey(company), JSON.stringify(meta));
  } catch {
    // armazenamento cheio/bloqueado: o catálogo é baixado de novo na próxima vez
  }
};

// --- Estado e inscrição ---

/** Estado atual (mesmo objeto até mudar, para uso com useSyncExternalStore). */
export const getCatalogState = (company: CompanyType): CatalogState => {
  let state = states.get(company);
  if (!state) {
    state = { status: readMeta(company)?.complete ? 'ready' : 'idle', loaded: 0, total: 0, revision: 0 };
    states.set(company, state);
  }
  return state;
};

const setState = (company: CompanyType, patch: Partial<CatalogState>) => {
  const next = { ...getCatalogState(company), ...patch };
  states.set(company, next);
  listeners.get(company)?.forEach(cb => cb(next));
};

const bumpRevision = (company: CompanyType) =>
  setState(company, { revision: getCatalogState(company).revision + 1 });

export const subscribeCatalog = (company: CompanyType, cb: (s: CatalogState) => void) => {
  if (!listeners.has(company)) listeners.set(company, new Set());
  listeners.get(company)!.add(cb);
  return () => {
    listeners.get(company)?.delete(cb);
  };
};

// --- Índice em memória ---

const toEntry = (part: LocalPart): CatalogEntry => ({ part, f: normalizePartFields(part) });

const setIndex = (company: CompanyType, parts: LocalPart[]) => {
  const map = new Map<string, CatalogEntry>();
  parts.forEach(p => map.set(p.id, toEntry(p)));
  indexes.set(company, map);
  indexLists.set(company, Array.from(map.values()));
};

const refreshList = (company: CompanyType) => {
  const map = indexes.get(company);
  if (map) indexLists.set(company, Array.from(map.values()));
};

/** Carrega o catálogo salvo no aparelho para a memória (uma vez por empresa). */
export const getCatalogIndex = (company: CompanyType): Promise<CatalogEntry[]> => {
  const ready = indexLists.get(company);
  if (ready) return Promise.resolve(ready);
  let load = indexLoads.get(company);
  if (!load) {
    load = localDb.parts
      .where('company')
      .equals(company)
      .toArray()
      .then(parts => {
        if (!indexes.has(company)) setIndex(company, parts);
        return indexLists.get(company)!;
      })
      .finally(() => indexLoads.delete(company));
    indexLoads.set(company, load);
  }
  return load;
};

/** Catálogo completo no aparelho e já carregado na memória. */
export const isCatalogReady = (company: CompanyType) =>
  !!readMeta(company)?.complete && indexLists.has(company);

/** Índice pronto para busca local, ou null (catálogo incompleto). */
export const getReadyCatalogIndex = async (company: CompanyType): Promise<CatalogEntry[] | null> => {
  if (!readMeta(company)?.complete) return null;
  const list = await getCatalogIndex(company);
  return list.length > 0 ? list : null;
};

// --- Busca local ---

export const searchCatalog = (
  entries: CatalogEntry[],
  query: string,
  limit?: number,
  offset = 0,
): { parts: Part[]; totalCount: number } => {
  const q = toSearchTerms(query);
  const scored: { entry: CatalogEntry; score: number }[] = [];
  for (const entry of entries) {
    const score = rankNormalized(entry.f, q);
    if (score !== NO_MATCH) scored.push({ entry, score });
  }
  scored.sort((a, b) => a.score - b.score || (a.entry.part.codigo || '').localeCompare(b.entry.part.codigo || ''));
  const page = limit === undefined ? scored.slice(offset) : scored.slice(offset, offset + limit);
  return { parts: page.map(s => s.entry.part as Part), totalCount: scored.length };
};

// --- Atualizações locais (admin) ---

export const upsertCatalogParts = async (company: CompanyType, parts: Part[]) => {
  if (parts.length === 0) return;
  const rows = parts.map(p => ({ ...p, company }) as LocalPart);
  await localDb.parts.bulkPut(rows);
  const map = indexes.get(company);
  if (map) {
    rows.forEach(r => map.set(r.id, toEntry(r)));
    refreshList(company);
    bumpRevision(company);
  }
};

export const removeCatalogParts = async (company: CompanyType, ids: string[]) => {
  if (ids.length === 0) return;
  await localDb.parts.bulkDelete(ids);
  const map = indexes.get(company);
  if (map) {
    ids.forEach(id => map.delete(id));
    refreshList(company);
    bumpRevision(company);
  }
};

// --- Sincronização ---

interface CatalogVersion {
  count: number;
  maxUpdatedAt: string | null;
}

const fetchVersion = async (company: CompanyType): Promise<CatalogVersion> => {
  const { data, error } = await supabase.rpc('parts_catalog_version', { p_company: company });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { total_count: number; max_updated_at: string | null } | undefined;
  return { count: Number(row?.total_count ?? 0), maxUpdatedAt: row?.max_updated_at ?? null };
};

const fetchPage = async (company: CompanyType, page: number, since?: string) => {
  let q = supabase.from(tableOf(company)).select(COLUMNS);
  if (since) q = q.gt('updated_at', since);
  const from = page * PAGE_SIZE;
  const { data, error } = await q.order('id').range(from, from + PAGE_SIZE - 1);
  if (error) throw error;
  return (data || []).map(p => ({ ...p, company }) as LocalPart);
};

/** Baixa todas as páginas em lotes paralelos; para quando uma página vem incompleta. */
const fetchAllPages = async (
  company: CompanyType,
  expected: number,
  onPage: (rows: LocalPart[]) => Promise<void>,
  since?: string,
) => {
  let page = 0;
  let done = false;
  while (!done) {
    const batchSize = expected > 0 ? Math.max(1, Math.min(PARALLEL_PAGES, Math.ceil(expected / PAGE_SIZE) - page)) : 1;
    const pages = await Promise.all(Array.from({ length: batchSize }, (_, i) => fetchPage(company, page + i, since)));
    for (const rows of pages) {
      if (rows.length > 0) await onPage(rows);
      if (rows.length < PAGE_SIZE) done = true;
    }
    page += batchSize;
  }
};

const fullDownload = async (company: CompanyType, version: CatalogVersion) => {
  setState(company, { status: 'downloading', loaded: 0, total: version.count });
  const seen = new Set<string>();
  const downloaded: LocalPart[] = [];
  await fetchAllPages(company, version.count, async rows => {
    await localDb.parts.bulkPut(rows);
    rows.forEach(r => {
      if (!seen.has(r.id)) {
        seen.add(r.id);
        downloaded.push(r);
      }
    });
    setState(company, { loaded: downloaded.length });
  });

  // Remove do aparelho as peças que não existem mais no servidor
  await localDb.transaction('rw', localDb.parts, async () => {
    const stale = (await localDb.parts.where('company').equals(company).primaryKeys()).filter(
      id => !seen.has(String(id)),
    );
    if (stale.length > 0) await localDb.parts.bulkDelete(stale);
  });

  setIndex(company, downloaded);
  writeMeta(company, { count: downloaded.length, maxUpdatedAt: version.maxUpdatedAt, complete: true });
  setState(company, { status: 'ready', loaded: downloaded.length, total: downloaded.length });
  bumpRevision(company);
};

const deltaDownload = async (company: CompanyType, since: string) => {
  const changed: LocalPart[] = [];
  await fetchAllPages(
    company,
    0,
    async rows => {
      changed.push(...rows);
    },
    since,
  );
  if (changed.length > 0) await upsertCatalogParts(company, changed as Part[]);
};

const runSync = async (company: CompanyType) => {
  const meta = readMeta(company);
  const version = await fetchVersion(company);
  const local = meta?.complete ? await getCatalogIndex(company) : [];

  if (!meta?.complete || local.length === 0) {
    await fullDownload(company, version);
    return;
  }

  if (version.maxUpdatedAt !== meta.maxUpdatedAt && meta.maxUpdatedAt) {
    await deltaDownload(company, meta.maxUpdatedAt);
  }

  const localCount = indexLists.get(company)?.length ?? 0;
  if (version.count !== localCount) {
    // Peças excluídas: baixa tudo de novo; a busca segue com o catálogo antigo
    await fullDownload(company, version);
    return;
  }

  writeMeta(company, { count: localCount, maxUpdatedAt: version.maxUpdatedAt, complete: true });
  setState(company, { status: 'ready', total: localCount, loaded: localCount });
};

/**
 * Sincroniza o catálogo do aparelho com o servidor: download completo na
 * primeira vez, só as alterações depois. `minIntervalMs` evita repetir à toa.
 */
export const syncPartsCatalog = (company: CompanyType, { minIntervalMs = 0 }: { minIntervalMs?: number } = {}) => {
  const running = syncs.get(company);
  if (running) return running;
  const last = lastSyncAt.get(company) ?? 0;
  if (minIntervalMs > 0 && Date.now() - last < minIntervalMs) return Promise.resolve();

  lastSyncAt.set(company, Date.now());
  const promise = runSync(company)
    .catch(error => {
      console.warn('Falha ao sincronizar o catálogo de peças.', error);
      const complete = !!readMeta(company)?.complete;
      setState(company, { status: complete ? 'ready' : 'idle' });
    })
    .finally(() => syncs.delete(company));
  syncs.set(company, promise);
  return promise;
};

/** Catálogo completo (sincroniza antes, se ainda não estiver no aparelho). */
export const getFullCatalog = async (company: CompanyType): Promise<Part[]> => {
  if (!readMeta(company)?.complete) await syncPartsCatalog(company);
  const list = await getCatalogIndex(company);
  return list.map(e => e.part as Part);
};
