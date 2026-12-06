import { LOCAL_COVER_PREFIX, isHttpsUrl } from '@/types/listCover';

export type ListIconSource = 'emoji' | 'lucide' | 'heroicons-outline' | 'heroicons-solid' | 'image';
export type ListIconImageOrigin = 'default' | 'pexels' | 'link' | 'upload-local' | 'upload-b2';
export type ListIconFit = 'cover' | 'contain';

export interface ListIcon {
  source: ListIconSource;
  /** Emoji nativo ("🚚"), nome Lucide ("Truck"), nome Heroicons ("TruckIcon"), URL https ou "local:<id>" */
  value: string;
  /** HEX, "transparent" ou "linear-gradient(...)" / "radial-gradient(...)" */
  color?: string;
  /** Idem */
  background?: string;
  /** Só imagem: de onde veio */
  origin?: ListIconImageOrigin;
  /** Só imagem: padrão 'cover' */
  fit?: ListIconFit;
  /** Só imagem: 0–100, padrão 50 */
  posX?: number;
  posY?: number;
  /** Crédito exigido pelo Pexels */
  credit?: { name: string; url: string };
}

const SOURCES: ListIconSource[] = ['emoji', 'lucide', 'heroicons-outline', 'heroicons-solid', 'image'];
const ORIGINS: ListIconImageOrigin[] = ['default', 'pexels', 'link', 'upload-local', 'upload-b2'];

const clampPos = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : undefined);

export const isLocalImageIcon = (icon?: ListIcon | null) => icon?.source === 'image' && icon.origin === 'upload-local';

/** Valida um ícone vindo de fontes externas (nuvem, JSON). */
export const sanitizeListIcon = (value: unknown): ListIcon | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  if (!SOURCES.includes(v.source as ListIconSource) || typeof v.value !== 'string' || !v.value) return undefined;
  const source = v.source as ListIconSource;

  if (source === 'image') {
    const origin = ORIGINS.includes(v.origin as ListIconImageOrigin) ? (v.origin as ListIconImageOrigin) : 'link';
    const raw = v.value.slice(0, 2000);
    if (origin === 'upload-local') {
      if (!raw.startsWith(LOCAL_COVER_PREFIX)) return undefined;
    } else if (!isHttpsUrl(raw)) return undefined;
    const icon: ListIcon = { source, value: raw, origin };
    if (v.fit === 'contain') icon.fit = 'contain';
    const posX = clampPos(v.posX);
    const posY = clampPos(v.posY);
    if (posX !== undefined) icon.posX = posX;
    if (posY !== undefined) icon.posY = posY;
    if (typeof v.background === 'string' && v.background) icon.background = v.background.slice(0, 500);
    const credit = v.credit as Record<string, unknown> | undefined;
    if (credit && typeof credit.name === 'string' && typeof credit.url === 'string' && isHttpsUrl(credit.url)) {
      icon.credit = { name: credit.name.slice(0, 120), url: credit.url.slice(0, 500) };
    }
    return icon;
  }

  const icon: ListIcon = { source, value: v.value.slice(0, 64) };
  if (typeof v.color === 'string' && v.color) icon.color = v.color.slice(0, 500);
  if (typeof v.background === 'string' && v.background) icon.background = v.background.slice(0, 500);
  return icon;
};

/** Ícone que pode ir para a nuvem/arquivo (sem upload local). */
export const syncableIcon = (icon?: ListIcon | null): ListIcon | null => {
  const safe = sanitizeListIcon(icon);
  return safe && !isLocalImageIcon(safe) ? safe : null;
};
