import React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, FileDown, ImageDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ScheduleSelect from './ScheduleSelect';
import type { Selection } from './dayInfo';

interface AnnualScheduleHeaderProps {
  year: number;
  onYearChange: (y: number) => void;
  selection: Selection;
  onSelectionChange: (s: Selection) => void;
  showMine: boolean;
  myKey: string | null;
  /** Selo "Você: …" com o turno atual. */
  badge?: string | null;
  exporting: 'pdf' | 'jpg' | null;
  onExport: (kind: 'pdf' | 'jpg') => void;
}

const AnnualScheduleHeader: React.FC<AnnualScheduleHeaderProps> = ({
  year,
  onYearChange,
  selection,
  onSelectionChange,
  showMine,
  myKey,
  badge,
  exporting,
  onExport,
}) => (
  <header className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="icon-tile h-12 w-12">
          <CalendarDays className="h-6 w-6" />
        </span>
        <div>
          <h1 className="page-title">Escala Anual</h1>
          {badge ? (
            <p className="mt-1 inline-block border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary" data-testid="escala-badge">
              Você: {badge}
            </p>
          ) : (
            <p className="page-summary">Escala 4x2 · 12 meses</p>
          )}
        </div>
      </div>
      <div className="flex items-center" role="group" aria-label="Ano">
        <Button variant="outline" size="icon" className="rounded-none" onClick={() => onYearChange(year - 1)} aria-label="Ano anterior">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="flex h-10 min-w-20 items-center justify-center border-y px-3 font-heading font-bold tabular-nums" data-testid="escala-year">
          {year}
        </span>
        <Button variant="outline" size="icon" className="rounded-none" onClick={() => onYearChange(year + 1)} aria-label="Próximo ano">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-full sm:w-auto sm:flex-none">
        <ScheduleSelect value={selection} onChange={onSelectionChange} showMine={showMine} myKey={myKey} />
      </div>
      <div className="flex flex-1 justify-end gap-2">
        <Button variant="outline" className="flex-1 rounded-none sm:flex-none" onClick={() => onExport('pdf')} disabled={!!exporting} data-testid="escala-export-pdf">
          {exporting === 'pdf' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />} PDF
        </Button>
        <Button variant="outline" className="flex-1 rounded-none sm:flex-none" onClick={() => onExport('jpg')} disabled={!!exporting} data-testid="escala-export-jpg">
          {exporting === 'jpg' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageDown className="mr-2 h-4 w-4" />} JPG
        </Button>
      </div>
    </div>
  </header>
);

export default AnnualScheduleHeader;
