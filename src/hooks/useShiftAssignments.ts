import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSession } from '@/components/SessionContextProvider';
import { useCompany } from '@/context/CompanyContext';
import {
  SCHEDULE_CUTOFF,
  parseCustomKey,
  parseFourByTwoKey,
  shiftRowToDefinition,
  toOpDate,
  assignmentFor,
  type CustomRotation,
  type GroupId,
  type OpDate,
} from '@/domain/schedule';
import { historyFromCurrentRow, type HistoryEntry, type ScheduleRef, type ShiftRow } from '@/services/shiftService';
import { listTemplates, rotationsByGroup } from '@/services/scheduleTemplateService';

export interface AssignmentRow {
  id: string;
  user_id: string;
  shift_ref_code: number | null;
  valid_from: string;
  created_at: string;
  created_by: string | null;
}

const shiftsCache = new Map<string, Promise<ShiftRow[]>>();
const historyCache = new Map<string, Promise<AssignmentRow[]>>();
const listeners = new Set<() => void>();

/** Escalas personalizadas por grupo; se falhar, as linhas `custom:` ficam sem escala. */
const loadRotations = (company: string) =>
  listTemplates(company)
    .then(rotationsByGroup)
    .catch(err => {
      console.error('Erro ao carregar escalas personalizadas:', err);
      return new Map<GroupId, CustomRotation>();
    });

/** Turnos da empresa (cache da sessão). Linhas `custom:` já vêm com a rotação validada. */
export const fetchShifts = (company: string): Promise<ShiftRow[]> => {
  let p = shiftsCache.get(company);
  if (!p) {
    p = Promise.all([
      supabase
        .from('shifts')
        .select('id, name, ref_code, entry_time, exit_time, company, schedule_key')
        .eq('company', company)
        .order('ref_code'),
      loadRotations(company),
    ]).then(([{ data, error }, rotations]) => {
      if (error) {
        shiftsCache.delete(company);
        throw error;
      }
      return ((data ?? []) as ShiftRow[]).map(r => {
        const groupId = parseCustomKey(r.schedule_key);
        return groupId ? { ...r, rotation: rotations.get(groupId) ?? null } : r;
      });
    });
    shiftsCache.set(company, p);
  }
  return p;
};

/** Descarta o cache dos turnos (após publicar ou arquivar uma escala). */
export const invalidateShifts = (company?: string) => {
  if (company) shiftsCache.delete(company);
  else shiftsCache.clear();
  listeners.forEach(l => l());
};

/** Histórico de turnos de um usuário (cache da sessão). */
export const fetchAssignments = (userId: string): Promise<AssignmentRow[]> => {
  let p = historyCache.get(userId);
  if (!p) {
    p = Promise.resolve(
      supabase
        .from('shift_assignments')
        .select('id, user_id, shift_ref_code, valid_from, created_at, created_by')
        .eq('user_id', userId)
        .order('valid_from'),
    ).then(({ data, error }) => {
      if (error) {
        historyCache.delete(userId);
        return [];
      }
      return (data ?? []) as AssignmentRow[];
    });
    historyCache.set(userId, p);
  }
  return p;
};

/** Descarta o cache do histórico (após escolher/trocar a escala). */
export const invalidateShiftAssignments = (userId?: string) => {
  if (userId) historyCache.delete(userId);
  else historyCache.clear();
  listeners.forEach(l => l());
};

/** Monta a referência com histórico a partir das linhas do banco. */
export const buildScheduleRef = (rows: readonly AssignmentRow[], shifts: readonly ShiftRow[], currentCode: number | null | undefined): ScheduleRef => {
  const byCode = new Map(shifts.map(s => [String(s.ref_code), s]));
  if (!rows.length) return historyFromCurrentRow(currentCode != null ? byCode.get(String(currentCode)) ?? null : null);
  const history: HistoryEntry[] = rows.map(r => ({
    validFrom: toOpDate(r.valid_from),
    row: r.shift_ref_code != null ? byCode.get(String(r.shift_ref_code)) ?? null : null,
  }));
  return { kind: 'history', history };
};

/** Turnos da empresa + histórico de turnos do usuário logado. */
export const useShiftAssignments = () => {
  const { user, profile } = useSession();
  const { company } = useCompany();
  const userId = user?.id;
  const [loadedShifts, setShifts] = useState<ShiftRow[] | null>(null);
  const shifts = useMemo(() => loadedShifts ?? [], [loadedShifts]);
  const [rows, setRows] = useState<AssignmentRow[] | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const l = () => setTick(t => t + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchShifts(company)
      .then(s => !cancelled && setShifts(s))
      .catch(err => {
        console.error('Error fetching shifts:', err);
        if (!cancelled) setShifts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [company, tick]);

  useEffect(() => {
    if (!userId) {
      setRows(null);
      return;
    }
    let cancelled = false;
    fetchAssignments(userId).then(r => !cancelled && setRows(r));
    return () => {
      cancelled = true;
    };
  }, [userId, tick]);

  const loading = !!userId && (rows === null || loadedShifts === null);
  const currentCode = profile?.shift_code ?? null;

  const ref = useMemo<ScheduleRef | null>(() => {
    if (!userId || rows === null || loadedShifts === null) return null;
    return buildScheduleRef(rows, shifts, currentCode);
  }, [userId, rows, shifts, currentCode]);

  /** Linha de turno vigente na data. */
  const rowAt = useCallback((date: Date | OpDate) => (ref ? assignmentFor(toOpDate(date), ref.history)?.row ?? null : null), [ref]);

  const hasFourByTwo = shifts.some(s => s.schedule_key && parseFourByTwoKey(s.schedule_key));

  /** Precisa escolher a escala: a partir do corte, sem escala vigente (ou ainda na 6x1). */
  const needsChoice = useMemo(() => {
    if (!ref || loading || !hasFourByTwo) return false;
    const today = toOpDate(new Date());
    if (today < SCHEDULE_CUTOFF) return false;
    const entry = assignmentFor(today, ref.history);
    const def = shiftRowToDefinition(entry?.row);
    if (def) return def.type === 'sixByOne';
    // Sem turno nenhum: admin não é obrigado a escolher
    return profile?.role !== 'admin';
  }, [ref, loading, hasFourByTwo, profile?.role]);

  return { shifts, rows, ref, loading, rowAt, needsChoice, refresh: () => userId && invalidateShiftAssignments(userId) };
};
