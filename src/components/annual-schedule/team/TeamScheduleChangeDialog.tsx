import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/responsive/ResponsiveDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FOUR_BY_TWO_KEYS, type OpDate } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import { shiftLabel, type ShiftRow } from '@/services/shiftService';
import { applyChanges, changeSummary, coverageDiff, dmy, personScheduleLabel, shortKeyLabel, type SchedulePick, type TeamPerson } from './teamGrid';

interface TeamScheduleChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: TeamPerson[];
  shifts: ShiftRow[];
  /** Pessoa aberta pelo nome ou pelo editor: vai para o topo, destacada. */
  focusId: string | null;
  today: OpDate;
  onSave: (date: OpDate, picks: Record<string, SchedulePick>) => Promise<void>;
}

const KEEP = 'keep';
const NONE = 'none';
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Troca a escala de uma ou mais pessoas da equipe a partir de uma data. */
const TeamScheduleChangeDialog: React.FC<TeamScheduleChangeDialogProps> = ({ open, onOpenChange, people, shifts, focusId, today, onSave }) => {
  const [date, setDate] = useState<string>(today);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(today);
    setValues({});
  }, [open, today]);

  const list = useMemo(() => {
    const eligible = people.filter(p => p.kind !== 'removed');
    const focused = eligible.filter(p => p.id === focusId);
    return [...focused, ...eligible.filter(p => p.id !== focusId)];
  }, [people, focusId]);

  const validDate = isDate(date) ? (date as OpDate) : null;

  const picks = useMemo(() => {
    const out: Record<string, SchedulePick> = {};
    for (const p of list) {
      const v = values[p.id];
      if (!v || v === KEEP) continue;
      if (p.kind === 'guest') out[p.id] = { scheduleKey: v };
      else out[p.id] = { row: v === NONE ? null : shifts.find(s => String(s.ref_code) === v) ?? null };
    }
    return out;
  }, [list, values, shifts]);
  const count = Object.keys(picks).length;

  const texts = useMemo(() => {
    if (!validDate) return null;
    const diff = count ? coverageDiff(people, applyChanges(people, validDate, picks), validDate) : { added: [], resolved: [] };
    return changeSummary(count, validDate, diff);
  }, [people, picks, count, validDate]);

  const when = validDate ? (validDate === today ? 'hoje' : `em ${dmy(validDate)}`) : null;

  const save = async () => {
    if (!validDate || !count) return;
    setSaving(true);
    try {
      await onSave(validDate, picks);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={o => !saving && onOpenChange(o)}>
      <ResponsiveDialogContent dialogClassName="max-h-[90vh] overflow-y-auto sm:max-w-xl" data-testid="schedule-change-dialog">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Trocar escala</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>Os dias anteriores continuam com a escala antiga.</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        <form
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="schedule-change-from">A partir de</Label>
            <Input id="schedule-change-from" type="date" value={date} onChange={e => setDate(e.target.value)} className="w-48" />
          </div>

          <ul className="divide-y border" data-testid="schedule-change-people">
            {list.map(p => {
              const value = values[p.id] ?? KEEP;
              return (
                <li
                  key={p.id}
                  className={cn('flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center', p.id === focusId && 'bg-primary/10')}
                  data-testid="schedule-change-person"
                  data-focused={p.id === focusId || undefined}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.kind === 'guest' && 'Sem conta · '}
                      {validDate && `${when}: ${personScheduleLabel(p, validDate)}`}
                    </p>
                  </div>
                  <div className="w-full sm:w-56">
                    <Select value={value} onValueChange={v => setValues(s => ({ ...s, [p.id]: v }))}>
                      <SelectTrigger aria-label={`Nova escala de ${p.name}`} className={cn(value !== KEEP && 'border-primary font-semibold')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={KEEP}>Sem mudança</SelectItem>
                        {p.kind === 'guest'
                          ? FOUR_BY_TWO_KEYS.map(k => (
                              <SelectItem key={k} value={k}>
                                {shortKeyLabel(k)}
                              </SelectItem>
                            ))
                          : [
                              ...shifts.filter(s => s.ref_code != null).map(s => (
                                <SelectItem key={String(s.ref_code)} value={String(s.ref_code)}>
                                  {shiftLabel(s)}
                                </SelectItem>
                              )),
                              <SelectItem key={NONE} value={NONE}>
                                Sem escala
                              </SelectItem>,
                            ]}
                      </SelectContent>
                    </Select>
                  </div>
                </li>
              );
            })}
          </ul>

          {texts && (
            <div className="space-y-2" aria-live="polite">
              <p className="text-sm font-semibold" data-testid="schedule-change-summary">
                {texts.summary}
              </p>
              {texts.added && (
                <p className="flex items-start gap-2 border border-amber-500 bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-950" data-testid="schedule-change-gaps">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> {texts.added}
                </p>
              )}
              {texts.resolved && (
                <p className="flex items-start gap-2 border border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900" data-testid="schedule-change-resolved">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> {texts.resolved}
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={!validDate || !count || saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar trocas
            </Button>
          </div>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default TeamScheduleChangeDialog;
