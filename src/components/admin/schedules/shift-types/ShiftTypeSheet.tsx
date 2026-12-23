import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Moon } from 'lucide-react';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import ResponsiveSheetContent from '@/components/responsive/ResponsiveSheetContent';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useCompany } from '@/context/CompanyContext';
import { invalidateShifts } from '@/hooks/useShiftAssignments';
import { toOpDate } from '@/domain/schedule';
import {
  propagateShiftTypeChange,
  saveShiftType,
  templatesUsingShiftType,
  type ScheduleTemplate,
  type ShiftType,
} from '@/services/scheduleTemplateService';
import { showError, showSuccess } from '@/utils/toast';
import ColorPicker from './ColorPicker';
import ShiftChip from '../ShiftChip';

export const KIND_LABELS = { work: 'Trabalho', off: 'Folga', other: 'Outro' } as const satisfies Record<ShiftType['kind'], string>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const formSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(60),
    short_code: z.string().trim().min(1, 'Informe a sigla').max(3, 'Até 3 caracteres'),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida'),
    kind: z.enum(['work', 'off', 'other']),
    entry_time: z.string(),
    exit_time: z.string(),
    lunch_minutes: z.coerce.number().int().min(0, 'Mínimo 0').max(720, 'Máximo 720'),
  })
  .superRefine((v, ctx) => {
    if (v.kind !== 'work') return;
    if (!TIME.test(v.entry_time)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['entry_time'], message: 'Informe a entrada' });
    if (!TIME.test(v.exit_time)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['exit_time'], message: 'Informe a saída' });
  });

type FormValues = z.infer<typeof formSchema>;

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '');

const defaults = (t: ShiftType | null): FormValues => ({
  name: t?.name ?? '',
  short_code: t?.short_code ?? '',
  color: t?.color ?? '#2563eb',
  kind: t?.kind ?? 'work',
  entry_time: hhmm(t?.entry_time ?? null),
  exit_time: hhmm(t?.exit_time ?? null),
  lunch_minutes: t?.lunch_minutes ?? 60,
});

interface ShiftTypeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Horário em edição (`null` = novo). */
  shiftType: ShiftType | null;
  templates: readonly ScheduleTemplate[];
  onSaved: (saved: ShiftType) => void;
}

/** Painel lateral para criar ou editar um horário. */
const ShiftTypeSheet: React.FC<ShiftTypeSheetProps> = ({ open, onOpenChange, shiftType, templates, onSaved }) => {
  const { company } = useCompany();
  const [validFrom, setValidFrom] = useState<string>(toOpDate(new Date()));
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: defaults(shiftType) });
  const { register, handleSubmit, control, watch, reset, formState } = form;

  useEffect(() => {
    if (!open) return;
    reset(defaults(shiftType));
    setValidFrom(toOpDate(new Date()));
  }, [open, shiftType, reset]);

  const v = watch();
  const overnight = v.kind === 'work' && TIME.test(v.entry_time) && TIME.test(v.exit_time) && v.exit_time < v.entry_time;

  const published = useMemo(
    () => (shiftType ? templatesUsingShiftType(templates, shiftType.id).filter(t => t.versions.some(x => x.body)) : []),
    [templates, shiftType],
  );
  const timingChanged =
    !!shiftType &&
    (v.kind !== shiftType.kind ||
      v.entry_time !== hhmm(shiftType.entry_time) ||
      v.exit_time !== hhmm(shiftType.exit_time) ||
      Number(v.lunch_minutes) !== shiftType.lunch_minutes);
  const askDate = published.length > 0 && timingChanged;

  const submit = async (values: FormValues) => {
    if (askDate && !/^\d{4}-\d{2}-\d{2}$/.test(validFrom)) {
      showError('Informe a partir de quando vale o novo horário.');
      return;
    }
    try {
      const work = values.kind === 'work';
      const saved = await saveShiftType(
        company,
        {
          name: values.name,
          short_code: values.short_code,
          color: values.color.toLowerCase(),
          kind: values.kind,
          entry_time: values.entry_time || null,
          exit_time: values.exit_time || null,
          lunch_minutes: work ? values.lunch_minutes : 0,
        },
        shiftType?.id,
      );
      if (published.length) {
        // Só aparência: atualiza a versão atual. Horário: versão nova a partir da data escolhida.
        await propagateShiftTypeChange(published, saved, askDate ? toOpDate(validFrom) : toOpDate('2000-01-01'));
        invalidateShifts(company);
      }
      showSuccess(shiftType ? 'Horário atualizado.' : 'Horário criado.');
      onSaved(saved);
      onOpenChange(false);
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Não foi possível salvar o horário.');
    }
  };

  const err = formState.errors;

  return (
    <Sheet open={open} onOpenChange={o => !formState.isSubmitting && onOpenChange(o)}>
      <ResponsiveSheetContent fixedHeight className="w-full sm:max-w-md" data-testid="shift-type-sheet">
        <SheetHeader className="border-b p-4 pr-12 text-left sm:p-6 sm:pr-12">
          <SheetTitle>{shiftType ? 'Editar horário' : 'Novo horário'}</SheetTitle>
          <SheetDescription>Nome, sigla, cor e horário do turno.</SheetDescription>
        </SheetHeader>

        <form id="shift-type-form" className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6" onSubmit={handleSubmit(submit)}>
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="shift-type-name">Nome</Label>
              <Input id="shift-type-name" placeholder="Turno 1" {...register('name')} aria-invalid={!!err.name} />
              {err.name && <p className="text-xs text-destructive">{err.name.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shift-type-code">Sigla</Label>
              <Input id="shift-type-code" placeholder="T1" maxLength={3} className="uppercase" {...register('short_code')} aria-invalid={!!err.short_code} />
              {err.short_code && <p className="text-xs text-destructive">{err.short_code.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cor</Label>
            <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
            {err.color && <p className="text-xs text-destructive">{err.color.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Controller
              control={control}
              name="kind"
              render={({ field }) => (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={field.value}
                  onValueChange={x => x && field.onChange(x)}
                  className="grid grid-cols-3"
                  aria-label="Tipo"
                >
                  {(Object.keys(KIND_LABELS) as Array<keyof typeof KIND_LABELS>).map(k => (
                    <ToggleGroupItem key={k} value={k} className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                      {KIND_LABELS[k]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
            />
            {v.kind === 'other' && <p className="text-xs text-muted-foreground">Não conta como trabalho (Sobreaviso, Treinamento…).</p>}
          </div>

          {v.kind !== 'off' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="shift-type-entry">Entrada</Label>
                <Input id="shift-type-entry" type="time" {...register('entry_time')} aria-invalid={!!err.entry_time} />
                {err.entry_time && <p className="text-xs text-destructive">{err.entry_time.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shift-type-exit">Saída</Label>
                <Input id="shift-type-exit" type="time" {...register('exit_time')} aria-invalid={!!err.exit_time} />
                {err.exit_time && <p className="text-xs text-destructive">{err.exit_time.message}</p>}
              </div>
              {overnight && (
                <p className="col-span-2 flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="shift-type-overnight">
                  <Moon className="h-3.5 w-3.5" /> Termina no dia seguinte. O turno conta para o dia em que começa.
                </p>
              )}
            </div>
          )}

          {v.kind === 'work' && (
            <div className="space-y-1.5">
              <Label htmlFor="shift-type-lunch">Almoço (min)</Label>
              <Input id="shift-type-lunch" type="number" inputMode="numeric" min={0} max={720} className="w-28" {...register('lunch_minutes')} />
              {err.lunch_minutes && <p className="text-xs text-destructive">{err.lunch_minutes.message}</p>}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Prévia</Label>
            <div className="flex items-center gap-2 text-sm">
              <ShiftChip code={(v.short_code || '?').toUpperCase()} color={/^#[0-9a-fA-F]{6}$/.test(v.color) ? v.color : '#6b7280'} className="h-9 min-w-9 text-sm" />
              <span className="text-muted-foreground">
                {v.name || 'Sem nome'}
                {v.kind !== 'off' && v.entry_time && v.exit_time && ` · ${v.entry_time}–${v.exit_time}`}
              </span>
            </div>
          </div>

          {askDate && (
            <div className="space-y-1.5 border border-amber-500 bg-amber-50 p-3 dark:bg-amber-950/30" data-testid="shift-type-valid-from">
              <Label htmlFor="shift-type-from">A partir de quando?</Label>
              <Input id="shift-type-from" type="date" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="w-48" />
              <p className="text-xs text-muted-foreground">
                Usado em {published.map(t => t.name).join(', ')}. Os dias anteriores continuam com o horário antigo.
              </p>
            </div>
          )}
        </form>

        <div className="flex gap-2 border-t bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)} disabled={formState.isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="shift-type-form" className="flex-1" disabled={formState.isSubmitting}>
            {formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
          </Button>
        </div>
      </ResponsiveSheetContent>
    </Sheet>
  );
};

export default ShiftTypeSheet;
