import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Clock3, Loader2, Trash2 } from 'lucide-react';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import ResponsiveSheetContent from '@/components/responsive/ResponsiveSheetContent';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Apontamento } from '@/services/partListService';
import { DaySchedule, STATUS_KEYS, STATUS_MAP, StatusKey, calculateMinutes, formatDuration, getStatusDescription, getStatusKey } from '@/lib/timesheet';
import { success } from '@/lib/haptics';

interface Draft {
  entry: string;
  exit: string;
  status: StatusKey | '';
  other: string;
}

const toDraft = (a?: Apontamento, preset?: StatusKey): Draft => {
  if (preset) return { entry: '', exit: '', status: preset, other: a?.status?.startsWith('Outros') ? getStatusDescription(a.status) : '' };
  const status = getStatusKey(a?.status) ?? '';
  return {
    entry: a?.entry_time?.slice(0, 5) ?? '',
    exit: a?.exit_time?.slice(0, 5) ?? '',
    status,
    other: status === 'Outros' ? getStatusDescription(a?.status) : '',
  };
};

const fromSchedule = (s: DaySchedule): Draft => ({
  entry: s.entry ?? '',
  exit: s.exit ?? '',
  status: getStatusKey(s.status) ?? '',
  other: '',
});

/** Converte o rascunho no registro salvo (null = dia vazio). */
const toApontamento = (date: string, d: Draft, original?: Apontamento): Apontamento | null => {
  if (d.status) {
    const status = d.status === 'Outros' ? (d.other.trim() ? `Outros: ${d.other.trim()}` : 'Outros') : d.status;
    return { date, status, created_at: original?.created_at };
  }
  if (!d.entry && !d.exit) return null;
  return { date, entry_time: d.entry || undefined, exit_time: d.exit || undefined, created_at: original?.created_at };
};

const sameDay = (a: Apontamento | null, b: Apontamento | null) =>
  (a?.status ?? '') === (b?.status ?? '') &&
  (a?.entry_time?.slice(0, 5) ?? '') === (b?.entry_time?.slice(0, 5) ?? '') &&
  (a?.exit_time?.slice(0, 5) ?? '') === (b?.exit_time?.slice(0, 5) ?? '');

interface Props {
  day: Date | null;
  apontamento?: Apontamento;
  /** Abre já com este status marcado (ex.: "Outros..." na tabela do computador). */
  preset?: StatusKey;
  hasShift: boolean;
  getShiftSchedule: (day: Date) => DaySchedule | null;
  onSave: (date: string, next: Apontamento | null, successMessage: string) => Promise<boolean>;
  onClose: () => void;
}

const DayEditSheet: React.FC<Props> = ({ day, apontamento, preset, hasShift, getShiftSchedule, onSave, onClose }) => {
  const [draft, setDraft] = useState<Draft>(() => toDraft(apontamento, preset));
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [pendingShift, setPendingShift] = useState<Draft | null>(null);

  const dateKey = day ? format(day, 'yyyy-MM-dd') : '';

  // Novo rascunho ao abrir outro dia (durante o render, para não mostrar o anterior)
  const draftKey = `${dateKey}|${preset ?? ''}`;
  const [draftFor, setDraftFor] = useState(draftKey);
  if (draftKey !== draftFor) {
    setDraftFor(draftKey);
    if (day) setDraft(toDraft(apontamento, preset));
  }

  const next = useMemo(() => (dateKey ? toApontamento(dateKey, draft, apontamento) : null), [dateKey, draft, apontamento]);
  const dirty = !sameDay(next, apontamento ?? null);
  const minutes = draft.status ? null : calculateMinutes(draft.entry, draft.exit);
  const hasData = !!(draft.entry || draft.exit || draft.status);

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  const setTime = (field: 'entry' | 'exit', value: string) => setDraft(d => ({ ...d, [field]: value, status: '' }));

  const setStatus = (value: string) =>
    setDraft(d => (value ? { ...d, status: value as StatusKey, entry: '', exit: '' } : { ...d, status: '' }));

  const applyShift = () => {
    if (!day) return;
    const schedule = getShiftSchedule(day);
    if (!schedule) return;
    const shiftDraft = fromSchedule(schedule);
    if (hasData) setPendingShift(shiftDraft);
    else setDraft(shiftDraft);
  };

  const finish = async (value: Apontamento | null, message: string) => {
    if (!day) return;
    setSaving(true);
    const ok = await onSave(dateKey, value, message);
    setSaving(false);
    if (ok) {
      success();
      onClose();
    }
  };

  const save = () => {
    if (!day) return;
    if (!dirty) {
      onClose();
      return;
    }
    void finish(next, next ? `${format(day, 'dd/MM')} salvo.` : `${format(day, 'dd/MM')} limpo.`);
  };

  const title = day ? format(day, "EEEE, d 'de' MMMM", { locale: ptBR }) : '';

  return (
    <>
      <Sheet open={!!day} onOpenChange={open => !open && requestClose()}>
        <ResponsiveSheetContent className="w-full sm:max-w-md" data-testid="day-edit-sheet">
          {day && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle className="capitalize">{title}</SheetTitle>
                <SheetDescription className="sr-only">Editar horários e status do dia</SheetDescription>
              </SheetHeader>

              <form
                className="mt-4 space-y-4"
                onSubmit={e => {
                  e.preventDefault();
                  save();
                }}
              >
                <div className="grid grid-cols-2 gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="day-entry">Entrada</Label>
                    <Input id="day-entry" type="time" className="h-12 text-lg" value={draft.entry} onChange={e => setTime('entry', e.target.value)} />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="day-exit">Saída</Label>
                    <Input id="day-exit" type="time" className="h-12 text-lg" value={draft.exit} onChange={e => setTime('exit', e.target.value)} />
                  </div>
                </div>
                {minutes !== null && (
                  <p className="text-center text-sm">
                    Total: <span className="font-bold tabular-nums" data-testid="day-edit-total">{formatDuration(minutes)}</span>
                  </p>
                )}

                {hasShift && (
                  <Button type="button" variant="outline" className="h-11 w-full" onClick={applyShift}>
                    <Clock3 className="mr-2 h-4 w-4" /> Usar horário do turno
                  </Button>
                )}

                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={draft.status}
                  onValueChange={setStatus}
                  className="grid grid-cols-3 gap-2"
                  aria-label="Status do dia"
                >
                  {STATUS_KEYS.map(key => {
                    const info = STATUS_MAP[key];
                    const Icon = info.icon;
                    return (
                      <ToggleGroupItem
                        key={key}
                        value={key}
                        className="h-11 gap-1.5 px-2 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{key === 'Outros' ? 'Outros…' : info.displayName}</span>
                      </ToggleGroupItem>
                    );
                  })}
                </ToggleGroup>

                {draft.status === 'Outros' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="day-other">Descrição</Label>
                    <Textarea
                      id="day-other"
                      rows={2}
                      placeholder="Ex.: Férias, treinamento"
                      value={draft.other}
                      onChange={e => setDraft(d => ({ ...d, other: e.target.value }))}
                    />
                  </div>
                )}

                <div className="flex gap-2 border-t pt-4">
                  {apontamento && (
                    <Button type="button" variant="ghost" className="h-11 px-3 text-destructive hover:text-destructive" onClick={() => void finish(null, 'Apontamento excluído.')} disabled={saving}>
                      <Trash2 className="mr-1 h-4 w-4" /> Excluir
                    </Button>
                  )}
                  <Button type="button" variant="outline" className="h-11 flex-1" onClick={requestClose} disabled={saving}>
                    Cancelar
                  </Button>
                  <Button type="submit" className="h-11 flex-1" disabled={saving}>
                    {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
                  </Button>
                </div>
              </form>
            </>
          )}
        </ResponsiveSheetContent>
      </Sheet>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>As mudanças feitas neste dia não foram salvas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction onClick={onClose}>Descartar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!pendingShift} onOpenChange={open => !open && setPendingShift(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usar horário do turno?</AlertDialogTitle>
            <AlertDialogDescription>O que já está preenchido neste dia será substituído pelo horário do seu turno.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingShift) setDraft(pendingShift);
                setPendingShift(null);
              }}
            >
              Substituir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default DayEditSheet;
