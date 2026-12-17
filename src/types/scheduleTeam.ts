import { parseFourByTwoKey } from '@/domain/schedule';

/** Usuário do AutoBoard: a escala vem do histórico dele. */
export interface TeamUserMember {
  type: 'user';
  userId: string;
}

/** Pessoa sem conta: fica sempre no mesmo grupo da 4x2. */
export interface TeamGuestMember {
  type: 'guest';
  id: string;
  name: string;
  scheduleKey: string;
}

export type TeamMember = TeamUserMember | TeamGuestMember;

export interface ScheduleTeam {
  id: string;
  name: string;
  /** Na ordem em que aparecem na tabela e nas faixas. */
  members: TeamMember[];
}

export const memberId = (m: TeamMember) => (m.type === 'user' ? m.userId : m.id);

const isMember = (x: any): x is TeamMember => {
  if (!x || typeof x !== 'object') return false;
  if (x.type === 'user') return typeof x.userId === 'string';
  return x.type === 'guest' && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.scheduleKey === 'string' && !!parseFourByTwoKey(x.scheduleKey);
};

/** Valida o `members` vindo do banco (itens desconhecidos ficam de fora). */
export const parseMembers = (raw: unknown): TeamMember[] => (Array.isArray(raw) ? raw.filter(isMember) : []);
