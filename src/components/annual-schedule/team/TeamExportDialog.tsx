import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/responsive/ResponsiveDialog';
import { cn } from '@/lib/utils';
import type { ExportKind } from '../exportSchedule';
import type { TeamView } from './TeamToolbar';
import {
  MONTH_ABBR,
  RANGE_ERROR,
  isInvertedRange,
  monthCountText,
  monthsInRange,
  periodError,
  periodFileLabel,
  periodLabel,
  pickedMonths,
  type YearMonth,
} from './teamExportPeriod';

type PeriodChoice = 'month' | 'year' | 'custom';
type CustomMode = 'range' | 'pick';

export interface ExportRequest {
  months: YearMonth[];
  /** Texto do período no título da página: "dezembro 2026", "2026" ou "nov/2026 a mar/2027". */
  label: string;
  /** Texto do período no nome do arquivo. */
  fileLabel: string;
  kind: ExportKind;
}

interface TeamExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  monthLabel: string;
  year: number;
  month: number;
  view: TeamView;
  /** Página sendo gerada (a partir de 1) ou `null` quando parado. */
  progress: { current: number; total: number } | null;
  onExport: (request: ExportRequest) => void;
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const Choice: React.FC<{ value: string; id: string; label: string }> = ({ value, id, label }) => (
  <Label htmlFor={id} className="flex flex-1 cursor-pointer items-center gap-2 border p-3 font-normal">
    <RadioGroupItem value={value} id={id} /> {label}
  </Label>
);

const selectClass = 'h-10 min-w-0 flex-1 border bg-background px-2 text-sm disabled:opacity-50';

const MonthYearField: React.FC<{
  label: string;
  value: YearMonth;
  years: number[];
  disabled: boolean;
  onChange: (v: YearMonth) => void;
}> = ({ label, value, years, disabled, onChange }) => (
  <div className="flex items-center gap-2">
    <span className="w-8 shrink-0 text-sm">{label}</span>
    <select
      aria-label={`Mês (${label})`}
      className={selectClass}
      value={value.month}
      disabled={disabled}
      onChange={e => onChange({ ...value, month: Number(e.target.value) })}
    >
      {MONTH_NAMES.map((name, i) => (
        <option key={name} value={i}>
          {name}
        </option>
      ))}
    </select>
    <select aria-label={`Ano (${label})`} className={selectClass} value={value.year} disabled={disabled} onChange={e => onChange({ ...value, year: Number(e.target.value) })}>
      {years.map(y => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  </div>
);

const TeamExportDialog: React.FC<TeamExportDialogProps> = ({ open, onOpenChange, monthLabel, year, month, view, progress, onExport }) => {
  const [period, setPeriod] = useState<PeriodChoice>('month');
  const [kind, setKind] = useState<ExportKind>('pdf');
  const [mode, setMode] = useState<CustomMode>('range');
  const [from, setFrom] = useState<YearMonth>({ year, month });
  const [to, setTo] = useState<YearMonth>({ year, month });
  const [pickYear, setPickYear] = useState(year);
  const [picked, setPicked] = useState<Set<number>>(() => new Set());
  const busy = !!progress;
  const years = [year - 1, year, year + 1, year + 2];

  const custom = useMemo(() => {
    if (mode === 'range' && isInvertedRange(from, to)) return { months: [] as YearMonth[], error: RANGE_ERROR };
    const months = mode === 'range' ? monthsInRange(from, to) : pickedMonths(pickYear, picked);
    return { months, error: periodError(months) };
  }, [mode, from, to, pickYear, picked]);

  const months: YearMonth[] =
    period === 'month' ? [{ year, month }] : period === 'year' ? Array.from({ length: 12 }, (_, m) => ({ year, month: m })) : custom.months;
  const error = period === 'custom' ? custom.error : null;

  const help =
    months.length <= 1
      ? 'O arquivo sai na visão que está na tela.'
      : kind === 'jpg'
        ? 'Uma imagem longa com os meses em tabela.'
        : view === 'table'
          ? 'Os meses são agrupados para caber o máximo em cada página.'
          : 'Um mês por página, na visão Calendário.';

  const submit = () => {
    if (period === 'month') return onExport({ months, label: monthLabel, fileLabel: monthLabel, kind });
    if (period === 'year') return onExport({ months, label: String(year), fileLabel: String(year), kind });
    onExport({ months, label: periodLabel(months), fileLabel: periodFileLabel(months), kind });
  };

  const toggleMonth = (m: number) =>
    setPicked(prev => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });

  return (
    <ResponsiveDialog open={open} onOpenChange={o => !busy && onOpenChange(o)}>
      <ResponsiveDialogContent data-testid="team-export-dialog">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Exportar escala da equipe</ResponsiveDialogTitle>
          <ResponsiveDialogDescription data-testid="team-export-help">{help}</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">Período</p>
            <RadioGroup value={period} onValueChange={v => setPeriod(v as PeriodChoice)} disabled={busy} className="flex flex-wrap gap-2" aria-label="Período">
              <Choice value="month" id="team-export-month" label={monthLabel} />
              <Choice value="year" id="team-export-year" label={`Ano inteiro (${year})`} />
              <Choice value="custom" id="team-export-custom" label="Personalizado" />
            </RadioGroup>
          </div>

          {period === 'custom' && (
            <div className="space-y-3 border p-3" data-testid="team-export-custom">
              <ToggleGroup type="single" variant="outline" value={mode} onValueChange={v => v && setMode(v as CustomMode)} disabled={busy} className="justify-start" aria-label="Forma de escolher">
                <ToggleGroupItem value="range" className="flex-1 rounded-none">
                  Intervalo
                </ToggleGroupItem>
                <ToggleGroupItem value="pick" className="flex-1 rounded-none">
                  Meses avulsos
                </ToggleGroupItem>
              </ToggleGroup>

              {mode === 'range' ? (
                <div className="space-y-2">
                  <MonthYearField label="De" value={from} years={years} disabled={busy} onChange={setFrom} />
                  <MonthYearField label="Até" value={to} years={years} disabled={busy} onChange={setTo} />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center">
                      <Button
                        variant="outline"
                        size="icon"
                        className="rounded-none"
                        onClick={() => setPickYear(y => y - 1)}
                        disabled={busy || pickYear <= years[0]}
                        aria-label="Ano anterior"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="flex h-10 w-16 items-center justify-center border-y text-sm font-bold" data-testid="team-export-pick-year">
                        {pickYear}
                      </span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="rounded-none"
                        onClick={() => setPickYear(y => y + 1)}
                        disabled={busy || pickYear >= years[years.length - 1]}
                        aria-label="Próximo ano"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" className="rounded-none" disabled={busy} onClick={() => setPicked(new Set(MONTH_ABBR.map((_, i) => i)))}>
                        Todos
                      </Button>
                      <Button variant="ghost" size="sm" className="rounded-none" disabled={busy} onClick={() => setPicked(new Set())}>
                        Limpar
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1 sm:grid-cols-6" role="group" aria-label="Meses">
                    {MONTH_ABBR.map((abbr, i) => (
                      <button
                        key={abbr}
                        type="button"
                        aria-pressed={picked.has(i)}
                        disabled={busy}
                        onClick={() => toggleMonth(i)}
                        className={cn(
                          'h-10 border text-sm font-medium transition-colors disabled:opacity-50',
                          picked.has(i) ? 'border-primary bg-primary text-primary-foreground' : 'bg-background can-hover:hover:bg-muted',
                        )}
                      >
                        {abbr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {custom.error ? (
                <p className="text-sm font-medium text-destructive" role="alert" data-testid="team-export-error">
                  {custom.error}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground" data-testid="team-export-summary">
                  {monthCountText(custom.months.length)} · {periodLabel(custom.months)}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Formato</p>
            <RadioGroup value={kind} onValueChange={v => setKind(v as ExportKind)} disabled={busy} className="flex gap-2" aria-label="Formato">
              <Choice value="pdf" id="team-export-pdf" label="PDF" />
              <Choice value="jpg" id="team-export-jpg" label="JPG" />
            </RadioGroup>
          </div>
        </div>
        <ResponsiveDialogFooter className="mt-4">
          <Button onClick={submit} disabled={busy || !!error} data-testid="team-export-confirm">
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
            <span aria-live="polite">{progress ? (progress.total > 1 ? `Gerando ${progress.current} de ${progress.total}` : 'Gerando…') : 'Exportar'}</span>
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default TeamExportDialog;
