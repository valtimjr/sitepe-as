import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { useCompany } from '@/context/CompanyContext';
import { useSession } from '@/components/SessionContextProvider';
import { matchesQuery } from '@/lib/textNormalize';
import {
  getFrequentPartsForProfession,
  getFavoriteParts,
  addFavoritePart,
  removeFavoritePart,
  type Part,
} from '@/services/partListService';

export type PartItemType = 'favorite' | 'frequent' | 'normal';
export type DisplayPart = Part & { itemType: PartItemType };

/** Máximo de itens por grupo (favoritos / sugestões) nas listas suspensas. */
export const FAVORITE_GROUP_LIMIT = 8;

// Cache em memória da sessão, compartilhado por todas as buscas.
const favoritesCache = new Map<string, Part[]>();
const frequentCache = new Map<string, Part[]>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const EMPTY: Part[] = [];

export const partCodeKey = (p: Pick<Part, 'codigo'>) => (p.codigo || '').toLowerCase();
const matches = (part: Part, q: string) => matchesQuery([part.codigo, part.descricao, part.name], q);

/**
 * Favoritos e sugestões da profissão (cache da sessão). Favoritar numa tela reflete nas outras.
 * `enabled: false` adia a consulta (ex.: até o campo receber foco).
 */
export const useFavoriteSuggestions = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const { company } = useCompany();
  const { profile, user } = useSession();
  const [, rerender] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);

  const favKey = `fav|${user?.id ?? 'guest'}|${company}`;
  // Visitante vê só os favoritos do aparelho; a preferência "Sugestão de peças" é respeitada.
  const freqKey =
    !user || profile?.suggest_parts === false || !profile?.profession_code || !company
      ? null
      : `freq|${profile.profession_code}|${company}`;

  useEffect(() => {
    if (!enabled || favoritesCache.has(favKey) || pending.has(favKey)) return;
    pending.add(favKey);
    getFavoriteParts(user?.id, company)
      .then((parts) => favoritesCache.set(favKey, parts))
      .catch((e) => {
        console.error('Error loading favorite parts:', e);
        favoritesCache.set(favKey, []);
      })
      .finally(() => {
        pending.delete(favKey);
        emit();
      });
  }, [enabled, favKey, user?.id, company]);

  useEffect(() => {
    if (!enabled || !freqKey || !profile?.profession_code) return;
    if (frequentCache.has(freqKey) || pending.has(freqKey)) return;
    pending.add(freqKey);
    getFrequentPartsForProfession(profile.profession_code, company)
      .then((parts) => frequentCache.set(freqKey, parts))
      .catch((e) => {
        console.error('Error loading frequent parts:', e);
        frequentCache.set(freqKey, []);
      })
      .finally(() => {
        pending.delete(freqKey);
        emit();
      });
  }, [enabled, freqKey, profile?.profession_code, company]);

  const favoriteParts = favoritesCache.get(favKey) ?? EMPTY;
  const frequentParts = (freqKey && frequentCache.get(freqKey)) || EMPTY;
  const isLoading = !favoritesCache.has(favKey) || (!!freqKey && !frequentCache.has(freqKey));

  const favoriteCodes = useMemo(() => new Set(favoriteParts.map(partCodeKey)), [favoriteParts]);
  const frequentCodes = useMemo(() => new Set(frequentParts.map(partCodeKey)), [frequentParts]);

  const isFavorite = useCallback((part: Pick<Part, 'codigo'>) => favoriteCodes.has(partCodeKey(part)), [favoriteCodes]);

  const toggleFavorite = useCallback(
    async (part: Part) => {
      const current = favoritesCache.get(favKey) ?? [];
      const isFav = current.some((p) => partCodeKey(p) === partCodeKey(part));
      const next = isFav ? current.filter((p) => partCodeKey(p) !== partCodeKey(part)) : [...current, part];
      favoritesCache.set(favKey, next);
      emit();
      if (isFav) await removeFavoritePart(user?.id, company, part.codigo);
      else await addFavoritePart(user?.id, company, part.codigo);
    },
    [favKey, user?.id, company],
  );

  /**
   * Favoritos e sugestões que batem com o termo vêm primeiro; depois os demais resultados.
   * Sem termo: só favoritos e sugestões (até `groupLimit` em cada grupo).
   */
  const mergeWithResults = useCallback(
    (query: string, results: Part[], groupLimit = FAVORITE_GROUP_LIMIT): DisplayPart[] => {
      const q = query.toLowerCase().trim();
      const fav = (q ? favoriteParts.filter((p) => matches(p, q)) : favoriteParts)
        .slice(0, groupLimit)
        .map((p) => ({ ...p, itemType: 'favorite' as const }));
      const seen = new Set(fav.map(partCodeKey));
      const freq = (q ? frequentParts.filter((p) => matches(p, q)) : frequentParts)
        .filter((p) => !seen.has(partCodeKey(p)))
        .slice(0, groupLimit)
        .map((p) => ({ ...p, itemType: 'frequent' as const }));
      freq.forEach((p) => seen.add(partCodeKey(p)));
      const normal = q
        ? results.filter((p) => !seen.has(partCodeKey(p))).map((p) => ({ ...p, itemType: 'normal' as const }))
        : [];
      return [...fav, ...freq, ...normal];
    },
    [favoriteParts, frequentParts],
  );

  return {
    favoriteParts,
    frequentParts,
    favoriteCodes,
    frequentCodes,
    isLoading,
    isFavorite,
    toggleFavorite,
    mergeWithResults,
  };
};
