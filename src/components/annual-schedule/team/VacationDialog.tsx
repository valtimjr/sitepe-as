import React, { useEffect, useMemo, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { ptBR } from 'date-fns/locale';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/responsive/ResponsiveDialog';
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
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useCompany } from '@/context/CompanyContext';
import { opDateToDate, toOpDate, type OpDate } from '@/domain/schedule';
import { VacationOverlapError, deleteVacation, saveVacation } from '@/services/vacationService';
import { vacationDays, vacationRange, type Vacation } from '@/types/vacation';
import { showError, showSuccess } from '@/utils/toast';
import type { TeamPerson } from './teamGrid';

interface VacationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pessoas da equipe atual. */
  people: TeamPerson[];
  vacations: Vacation[];
  today: OpDate;
  /** Recarrega as férias depois de salvar ou excluir. */
  onChanged: () => void;
}

interface Form {
  id?: string;
  personId: string;
  startsOn: string;
  endsOn: string;
}

const EMPTY_FORM: Form = { personId: '', startsOn: '', endsOn: '' };
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Cadastro de férias das pessoas da equipe (admin e moderador). */
const VacationDialog: React.FC<VacationDialogProps> = ({ open, onOpenChange, people, vacations, today, onChanged }) => {
  const { company } = useCompany();
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [month, setMonth] = useState(() => opDateToDate(today));
  const [showPast, setShowPast] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Vacation | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY_FORM);
    setMonth(opDateToDate(today));
  }, [open, today]);

  const eligible = useMemo(() => people.filter(p => p.kind !== 'removed'), [people]);
  const byId = useMemo(() => new Map(eligible.map(p => [p.id, p])), [eligible]);
  const list = useMemo(
    () => vacations.filter(v => byId.has(v.personId) && (showPast || v.endsOn >= today)).sort((a, b) => a.startsOn.localeCompare(b.startsOn)),
    [vacations, byId, showPast, today],
  );

  const person = byId.get(form.personId);
  const complete = !!person && isDate(form.startsOn) && isDate(form.endsOn);
  const period = complete ? { startsOn: form.startsOn as OpDate, endsOn: form.endsOn as OpDate } : null;

  const error = useMemo(() => {
    if (!period || !person) return null;
    if (period.endsOn < period.startsOn) return 'O fim não pode ser antes do início.';
    const clash = vacations.find(v => v.personId === person.id && v.id !== form.id && v.startsOn <= period.endsOn && period.startsOn <= v.endsOn);
    return clash ? `Já existe férias de ${person.shortName} entre ${vacationRange(clash).replace(' a ', ' e ')}.` : null;
  }, [period, person, vacations, form.id]);

  const range: DateRange | undefined = isDate(form.startsOn)
    ? { from: opDateToDate(form.startsOn as OpDate), to: isDate(form.endsOn) ? opDateToDate(form.endsOn as OpDate) : undefined }
    : undefined;

  const onRange = (r: DateRange | undefined) =>
    setForm(f => ({ ...f, startsOn: r?.from ? toOpDate(r.from) : '', endsOn: r?.to ? toOpDate(r.to) : '' }));

  const setDate = (field: 'startsOn' | 'endsOn', value: string) => {
    setForm(f => ({ ...f, [field]: value }));
    if (isDate(value)) setMonth(opDateToDate(value as OpDate));
  };

  const edit = (v: Vacation) => {
    setForm({ id: v.id, personId: v.personId, startsOn: v.startsOn, endsOn: v.endsOn });
    setMonth(opDateToDate(v.startsOn));
  };

  const save = async () => {
    if (!period || !person || error) return;
    setSaving(true);
    try {
      await saveVacation(company, { id: form.id, personId: person.id, userId: person.kind === 'user' ? person.id : null, ...period });
      showSuccess(`Férias de ${person.shortName} ${form.id ? 'atualizadas' : 'marcadas'} (${vacationRange(period)})`);
      setForm(EMPTY_FORM);
      onChanged();
    } catch (err) {
      console.error('Erro ao salvar férias:', err);
      showError(err instanceof VacationOverlapError ? `Já existe férias de ${person.shortName} nesse período.` : 'Não foi possível salvar as férias.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    const v = toDelete;
    setToDelete(null);
    try {
      await deleteVacation(v.id);
      if (form.id === v.id) setForm(EMPTY_FORM);
      showSuccess(`Férias de ${byId.get(v.personId)?.shortName ?? ''} excluídas.`);
      onChanged();
    } catch (err) {
      console.error('Erro ao excluir férias:', err);
      showError('Não foi possível excluir as férias.');
    }
  };

  return (
    <>
      <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
        <ResponsiveDialogContent dialogClassName="max-h-[90vh] overflow-y-auto sm:max-w-xl" data-testid="vacation-dialog">
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Férias</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              No período, a pessoa aparece como Férias na escala e na folha de ponto. Folhas de ponto já preenchidas não mudam sozinhas.
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>

          <form
            className="space-y-3"
            onSubmit={e => {
              e.preventDefault();
              void save();
            }}
            data-testid="vacation-form"
          >
            <div className="space-y-1.5">
              <Label htmlFor="vacation-person">Pessoa</Label>
              <Select value={form.personId} onValueChange={personId => setForm(f => ({ ...f, personId }))}>
                <SelectTrigger id="vacation-person" aria-label="Pessoa">
                  <SelectValue placeholder="Escolha a pessoa" />
                </SelectTrigger>
                <SelectContent>
                  {eligible.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="vacation-start">Início</Label>
                <Input id="vacation-start" type="date" value={form.startsOn} onChange={e => setDate('startsOn', e.target.value)} />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="vacation-end">Fim</Label>
                <Input id="vacation-end" type="date" value={form.endsOn} onChange={e => setDate('endsOn', e.target.value)} />
              </div>
            </div>
            <div className="flex justify-center border">
              <Calendar mode="range" locale={ptBR} selected={range} onSelect={onRange} month={month} onMonthChange={setMonth} />
            </div>
            {period && !error && (
              <p className="text-sm text-muted-foreground" data-testid="vacation-summary">
                {vacationRange(period)} · {vacationDays(period)} dias
              </p>
            )}
            {error && (
              <p className="text-sm font-medium text-destructive" role="alert" data-testid="vacation-error">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              {form.id && (
                <Button type="button" variant="outline" className="flex-1" onClick={() => setForm(EMPTY_FORM)} disabled={saving}>
                  Cancelar edição
                </Button>
              )}
              <Button type="submit" className="flex-1" disabled={!complete || !!error || saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
              </Button>
            </div>
          </form>

          <section className="space-y-2 border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="section-label">Férias marcadas</h3>
              <div className="flex items-center gap-2">
                <Switch id="vacation-past" checked={showPast} onCheckedChange={setShowPast} />
                <Label htmlFor="vacation-past" className="text-xs">
                  Mostrar férias passadas
                </Label>
              </div>
            </div>
            {list.length ? (
              <ul className="divide-y border" data-testid="vacation-list">
                {list.map(v => {
                  const p = byId.get(v.personId)!;
                  const text = `${p.shortName} · ${vacationRange(v)} (${vacationDays(v)} dias)`;
                  return (
                    <li key={v.id} className="flex items-center gap-1 py-1 pl-3 pr-1" data-testid="vacation-item">
                      <span className="min-w-0 flex-1 truncate text-sm">{text}</span>
                      <Button type="button" variant="ghost" size="icon" onClick={() => edit(v)} aria-label={`Editar férias de ${p.shortName}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => setToDelete(v)} aria-label={`Excluir férias de ${p.shortName}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">Nenhuma férias marcada.</p>
            )}
          </section>
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      <AlertDialog open={!!toDelete} onOpenChange={o => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir estas férias?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete && `${byId.get(toDelete.personId)?.name ?? ''} · ${vacationRange(toDelete)}. A pessoa volta para a escala normal nesses dias.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default VacationDialog;
