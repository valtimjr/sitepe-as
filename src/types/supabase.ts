import type { ListIcon } from './listIcon';
import type { ListCover } from './listCover';

export interface PageAccessRule {
  page_path: string;
  admin_access: boolean;
  moderator_access: boolean;
  user_access: boolean;
  guest_access: boolean;
}

export interface UserProfile {
  id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  updated_at: string | null;
  role: 'admin' | 'moderator' | 'user';
  badge: string | null;
  profession_code: number | null;
  shift_code: number | null;
  suggest_parts?: boolean | null;
  auto_fill_timesheet?: boolean | null;
}

export interface RelatedPart {
  codigo: string;
  name: string;
  desc: string;
}

export type RelatedItem = string | RelatedPart;

export interface Af {
  id: string;
  af_number: string;
  descricao: string;
}

export interface Part {
  id: string;
  codigo: string;
  descricao: string;
  tags: string;
  name: string;
  itens_relacionados: RelatedPart[];
}

export interface DailyApontamento {
  date: string;
  entry_time?: string;
  exit_time?: string;
  status?: string;
  created_at?: string;
  updated_at?: string;
}

export interface MonthlyApontamento {
  id: string;
  user_id: string;
  company?: string;
  month_year: string;
  data: DailyApontamento[];
  created_at?: string;
  updated_at?: string;
}

export interface MangueiraPartDetails {
  codigo: string;
  name: string;
  description: string;
}

export interface MangueiraItemData {
  mangueira: MangueiraPartDetails;
  conexao1: MangueiraPartDetails;
  conexao2: MangueiraPartDetails;
  corte_cm: number;
}

export interface CustomList {
  id: string;
  user_id: string;
  company?: string;
  title: string;
  created_at?: Date;
  updated_at?: string;
  items_data?: CustomListItem[];
  icon?: ListIcon | null;
  cover?: ListCover | null;
}

export interface CustomListItem {
  id: string;
  type: 'item' | 'subtitle' | 'separator' | 'mangueira';
  item_name: string;
  order_index: number;
  part_code: string | null;
  description: string | null;
  quantity: number;
  itens_relacionados: RelatedPart[];
  mangueira_data?: MangueiraItemData;
  /** Ícone próprio (só subtítulos). Sem ele, o subtítulo usa o ícone da lista. */
  icon?: ListIcon | null;
}

export interface MenuItem {
  id: string;
  parent_id: string | null;
  title: string;
  order_index: number;
  list_id: string | null;
  itens_relacionados: RelatedPart[];
  hash?: string;
  children?: MenuItem[];
  isDynamic?: boolean;
  /** Ícone próprio do item (pastas/submenus sem lista). */
  icon?: ListIcon | null;
  /** Derivado da lista vinculada — não é salvo no JSON do menu. */
  list_icon?: ListIcon | null;
  /** Derivado da lista vinculada — não é salvo no JSON do menu. */
  list_title?: string;
}

export interface ServiceOrderPart {
  codigo_peca: string;
  descricao: string;
  quantidade: number;
}

export interface ServiceOrderData {
  id: string;
  cracha?: string | null;
  af: string;
  os: string;
  hora_inicio: string;
  hora_final: string;
  servico_executado: string;
  parts: ServiceOrderPart[];
  is_percurso?: boolean;
  /** Intervalo de almoço (só Início e Fim). Ausente em registros antigos = não é almoço. */
  is_almoco?: boolean;
  agregado?: boolean;
  numero_agregado?: string | null;
}

export interface SavedPartListItem {
  codigo_peca: string;
  descricao: string;
  quantidade: number;
  af?: string;
}

export interface SavedPartList {
  id: string;
  user_id: string;
  company: string;
  name: string;
  local_list_id: string | null;
  items: SavedPartListItem[];
  item_count: number;
  icon?: ListIcon | null;
  cover?: ListCover | null;
  created_at?: string;
  updated_at?: string;
}

export interface DailyServiceOrder {
  id: string;
  user_id: string;
  company?: string;
  date: string;
  user_badge: string | null;
  user_name: string | null;
  os_list: ServiceOrderData[];
  created_at?: string;
  updated_at?: string;
}