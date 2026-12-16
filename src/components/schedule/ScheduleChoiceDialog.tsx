import React, { useMemo, useState } from 'react';
import { ArrowLeft, CalendarRange, CalendarSync, Check, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useSession } from '@/components/SessionContextProvider';
import { invalidateShiftAssignments, useShiftAssignments } from '@/hooks/useShiftAssignments';
import { FOUR_BY_TWO, fourByTwoKey, toOpDate, type FourByTwoModality } from '@/domain/schedule';
import { showError, showSuccess } from '@/utils/toast';
import { cn } from '@/lib/utils';
import SchedulePreview from './SchedulePreview';

const MODALITIES: Array<{ id: FourByTwoModality; icon: React.ElementType }> = [
  { id: 'doze', icon: CalendarRange },
  { id: 'semanal', icon: CalendarSync },
];

/**
 * Janela obrigatória (a partir de 16/12/2026) para quem está sem escala:
 * escolhe a modalidade, o grupo e confirma uma única vez. Não fecha sem escolha.
 */
const ScheduleChoiceDialog: React.FC = () => {
  const { user, refreshProfile } = useSession();
  const { needsChoice, shifts } = useShiftAssignments();
  const [modality, setModality] = useState<FourByTwoModality | null>(null);
  const [key, setKey] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const today = toOpDate(new Date());

  const refByKey = useMemo(() => new Map(shifts.filter(s => s.schedule_key).map(s => [s.schedule_key!, s.ref_code])), [shifts]);

  if (!user || !needsChoice) return null;

  const confirm = async () => {
    const ref = refByKey.get(key);
    if (ref == null) return;
    setSaving(true);
    const { error } = await supabase.rpc('choose_my_schedule', { p_ref_code: Number(ref) });
    setSaving(false);
    if (error) {
      showError(error.message.includes('already_chosen') ? 'Sua escala já foi escolhida. Peça ao administrador para trocar.' : 'Não foi possível salvar sua escala.');
      if (error.message.includes('already_chosen')) invalidateShiftAssignments(user.id);
      return;
    }
    showSuccess('Escala confirmada.');
    invalidateShiftAssignments(user.id);
    void refreshProfile();
  };

  return (
    <Dialog open>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto rounded-none sm:rounded-none [&>button.absolute]:hidden"
        onEscapeKeyDown={e => e.preventDefault()}
        onPointerDownOutside={e => e.preventDefault()}
        onInteractOutside={e => e.preventDefault()}
        data-testid="schedule-choice-dialog"
      >
        <DialogHeader className="text-left">
          <DialogTitle className="page-title text-xl">Escolha sua escala</DialogTitle>
          <DialogDescription className="page-summary">
            A partir de 16/12/2026 a escala passa a ser 4x2 com turnos de 12h (Dia 07:00–19:00 · Noite 19:00–07:00).
            Escolha uma única vez; depois, só o administrador pode trocar.
          </DialogDescription>
        </DialogHeader>

        {!modality ? (
          <div className="stagger grid gap-3 sm:grid-cols-2" data-testid="schedule-modalities">
            {MODALITIES.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className="flat-card card-interactive flex flex-col items-start gap-2 p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => {
                  setModality(id);
                  setKey('');
                }}
                data-testid={`schedule-modality-${id}`}
              >
                <span className="icon-tile h-10 w-10">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-heading font-bold">{FOUR_BY_TWO[id].label}</span>
                <span className="text-xs text-muted-foreground">{FOUR_BY_TWO[id].description}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="section-label">{FOUR_BY_TWO[modality].label} · escolha o grupo</span>
              <Button variant="ghost" size="sm" className="h-8 rounded-none" onClick={() => setModality(null)}>
                <ArrowLeft className="mr-1 h-4 w-4" /> Voltar
              </Button>
            </div>
            <div className="flex gap-3 text-[11px] text-muted-foreground" aria-hidden="true">
              <span className="flex items-center gap-1"><span className="h-3 w-3 bg-primary" /> Dia</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 bg-foreground" /> Noite</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 border bg-muted" /> Folga</span>
            </div>
            <RadioGroup value={key} onValueChange={setKey} className="gap-0 divide-y border" aria-label="Grupo">
              {FOUR_BY_TWO[modality].groups.map(g => {
                const k = fourByTwoKey(modality, g.group);
                const id = `schedule-${k}`;
                return (
                  <Label
                    key={k}
                    htmlFor={id}
                    className={cn('flex cursor-pointer items-center gap-3 p-3 transition-colors can-hover:hover:bg-muted/50', key === k && 'bg-primary/5')}
                  >
                    <RadioGroupItem id={id} value={k} disabled={!refByKey.has(k)} />
                    <span className="flex w-16 shrink-0 flex-col">
                      <span className="font-semibold">Grupo {g.group}</span>
                      <span className="text-[10px] font-normal text-muted-foreground">Pessoa {g.group}</span>
                    </span>
                    <SchedulePreview scheduleKey={k} from={today} className="flex-1" />
                  </Label>
                );
              })}
            </RadioGroup>
          </div>
        )}

        <Button className="h-12 w-full rounded-none text-base" disabled={!key || saving} onClick={confirm} data-testid="schedule-confirm">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
          Confirmar escala
        </Button>
      </DialogContent>
    </Dialog>
  );
};

export default ScheduleChoiceDialog;
