import { parseFourByTwoKey } from '@/domain/schedule';

/** Usuário do AutoBoard: a escala vem do histórico dele. */
export interface TeamUserMember {
  type: 'user';
  userId: string;
}

/** Troca de grupo de uma pessoa sem conta, válida a partir de `validFrom` (AAAA-MM-DD). */
export interface GuestScheduleChange {
  validFrom: string;
  scheduleKey: string;
}

/** Pessoa sem conta: começa no grupo `scheduleKey` e segue as trocas em `changes`. */
export interface TeamGuestMember {
  type: 'guest';
  id: string;
  name: string;
  /** Escala inicial. */
  scheduleKey: string;
  /** Trocas em ordem de data. */
  changes?: GuestScheduleChange[];
}

export type TeamMember = TeamUserMember | TeamGuestMember;

export interface ScheduleTeam {
  id: string;
  name: string;
  /** Na ordem em que aparecem na tabela e nas faixas. */
  members: TeamMember[];
}

export const memberId = (m: TeamMember) => (m.type === 'user' ? m.userId : m.id);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isChange = (x: any): x is GuestScheduleChange =>
  !!x && typeof x === 'object' && typeof x.validFrom === 'string' && DATE_RE.test(x.validFrom) && typeof x.scheduleKey === 'string' && !!parseFourByTwoKey(x.scheduleKey);

const isMember = (x: any): x is TeamMember => {
  if (!x || typeof x !== 'object') return false;
  if (x.type === 'user') return typeof x.userId === 'string';
  return x.type === 'guest' && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.scheduleKey === 'string' && !!parseFourByTwoKey(x.scheduleKey);
};

const normalize = (m: TeamMember): TeamMember => {
  if (m.type !== 'guest' || m.changes === undefined) return m;
  const changes = (Array.isArray(m.changes) ? m.changes.filter(isChange) : [])
    .map(c => ({ validFrom: c.validFrom, scheduleKey: c.scheduleKey }))
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  const { changes: _, ...rest } = m;
  return changes.length ? { ...rest, changes } : rest;
};

/** Valida o `members` vindo do banco (itens e trocas inválidos ficam de fora). */
export const parseMembers = (raw: unknown): TeamMember[] => (Array.isArray(raw) ? raw.filter(isMember).map(normalize) : []);

/** Aplica uma troca no histórico da pessoa sem conta (a mesma data substitui). */
export const withGuestChange = (m: TeamGuestMember, validFrom: string, scheduleKey: string): TeamGuestMember => ({
  ...m,
  changes: [...(m.changes ?? []).filter(c => c.validFrom !== validFrom), { validFrom, scheduleKey }].sort((a, b) => a.validFrom.localeCompare(b.validFrom)),
});
