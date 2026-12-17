import React, { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/responsive/ResponsiveDialog';
import type { ExportKind } from '../exportSchedule';

export type ExportPeriod = 'month' | 'year';

interface TeamExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  monthLabel: string;
  year: number;
  /** Página sendo gerada (a partir de 1) ou `null` quando parado. */
  progress: { current: number; total: number } | null;
  onExport: (period: ExportPeriod, kind: ExportKind) => void;
}

const Choice: React.FC<{ value: string; id: string; label: string }> = ({ value, id, label }) => (
  <Label htmlFor={id} className="flex flex-1 cursor-pointer items-center gap-2 border p-3 font-normal">
    <RadioGroupItem value={value} id={id} /> {label}
  </Label>
);

const TeamExportDialog: React.FC<TeamExportDialogProps> = ({ open, onOpenChange, monthLabel, year, progress, onExport }) => {
  const [period, setPeriod] = useState<ExportPeriod>('month');
  const [kind, setKind] = useState<ExportKind>('pdf');
  const busy = !!progress;

  return (
    <ResponsiveDialog open={open} onOpenChange={o => !busy && onOpenChange(o)}>
      <ResponsiveDialogContent data-testid="team-export-dialog">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Exportar escala da equipe</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {period === 'year' && kind === 'jpg' ? 'Uma imagem longa com os 12 meses, em tabela.' : 'O arquivo sai na visão que está na tela.'}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">Período</p>
            <RadioGroup value={period} onValueChange={v => setPeriod(v as ExportPeriod)} disabled={busy} className="flex gap-2" aria-label="Período">
              <Choice value="month" id="team-export-month" label={monthLabel} />
              <Choice value="year" id="team-export-year" label={`Ano inteiro (${year})`} />
            </RadioGroup>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Formato</p>
            <RadioGroup value={kind} onValueChange={v => setKind(v as ExportKind)} disabled={busy} className="flex gap-2" aria-label="Formato">
              <Choice value="pdf" id="team-export-pdf" label="PDF" />
              <Choice value="jpg" id="team-export-jpg" label="JPG" />
            </RadioGroup>
          </div>
        </div>
        <ResponsiveDialogFooter className="mt-4">
          <Button onClick={() => onExport(period, kind)} disabled={busy} data-testid="team-export-confirm">
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
            <span aria-live="polite">{progress ? (progress.total > 1 ? `Gerando ${progress.current} de ${progress.total}` : 'Gerando…') : 'Exportar'}</span>
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default TeamExportDialog;
