import React, { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { History, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { invalidateShiftAssignments, type AssignmentRow } from '@/hooks/useShiftAssignments';
import { opDateToDate, toOpDate } from '@/domain/schedule';
import { showError } from '@/utils/toast';
import type { AttributeOption } from './userTypes';

interface ShiftHistoryProps {
  userId: string;
  shifts: AttributeOption[];
  canEdit: boolean;
  /** Muda para recarregar (depois de salvar). */
  version: number;
}

const fmt = (d: string) => (d <= '2000-01-01' ? 'Antes' : format(opDateToDate(toOpDate(d)), 'dd/MM/yyyy'));

/** Linha do tempo das escalas do usuário: cada troca vale a partir da data. */
const ShiftHistory: React.FC<ShiftHistoryProps> = ({ userId, shifts, canEdit, version }) => {
  const [rows, setRows] = useState<AssignmentRow[] | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('shift_assignments')
      .select('id, user_id, shift_ref_code, valid_from, created_at, created_by')
      .eq('user_id', userId)
      .order('valid_from', { ascending: false });
    setRows(error ? [] : ((data ?? []) as AssignmentRow[]));
  }, [userId]);

  useEffect(() => {
    setRows(null);
    void load();
  }, [load, version]);

  const remove = async (id: string) => {
    setDeleting(id);
    const { error } = await supabase.from('shift_assignments').delete().eq('id', id);
    setDeleting(null);
    if (error) {
      showError('Não foi possível remover: ' + error.message);
      return;
    }
    invalidateShiftAssignments(userId);
    void load();
  };

  const name = (code: number | null) =>
    code == null ? 'Sem escala' : shifts.find(s => s.ref_code === code)?.name ?? `Código ${code}`;

  return (
    <div className="space-y-1.5" data-testid="shift-history">
      <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
        <History className="h-3.5 w-3.5" /> Histórico de escala
      </p>
      {rows === null ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">Sem trocas registradas. Vale o turno atual.</p>
      ) : (
        <ol className="divide-y border text-sm">
          {rows.map(r => (
            <li key={r.id} className="flex items-center gap-2 px-3 py-1.5" data-testid="shift-history-row">
              <span className="w-20 shrink-0 tabular-nums text-muted-foreground">{fmt(r.valid_from)}</span>
              <span className="min-w-0 flex-1 truncate">{name(r.shift_ref_code)}</span>
              {canEdit && rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 text-muted-foreground"
                  onClick={() => remove(r.id)}
                  disabled={deleting === r.id}
                  aria-label={`Remover troca de ${fmt(r.valid_from)}`}
                >
                  {deleting === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                </Button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

export default ShiftHistory;
