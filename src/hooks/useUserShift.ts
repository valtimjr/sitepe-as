import { useSession } from '@/components/SessionContextProvider';
import { useShiftAssignments } from '@/hooks/useShiftAssignments';

export interface UserShift {
  id: string;
  name: string;
  ref_code: string;
  entry_time: string;
  exit_time: string;
}

/**
 * Referência de escala do usuário para `calculateDailyTimesAndGaps` e afins:
 * o histórico de turnos (cada data usa o turno vigente) ou, enquanto carrega, o código do perfil.
 */
export const useUserShift = () => {
  const { profile } = useSession();
  const { ref } = useShiftAssignments();
  return ref || profile?.shift_code || null;
};
