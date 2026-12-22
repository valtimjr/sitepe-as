import React from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle } from 'lucide-react';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/responsive/ResponsiveDialog';
import { opDateToDate, type OpDate } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import { CELL_STYLE } from '../dayInfo';
import { GAP_LABEL, personCell, personScheduleLabel, type TeamMonth } from './teamGrid';

const SECTIONS = [
  { code: 'D', label: 'Dia' },
  { code: 'N', label: 'Noite' },
  { code: 'I', label: 'Intermediário' },
  { code: 'F', label: 'Folga' },
  { code: 'V', label: 'Férias' },
  { code: 'none', label: 'Sem escala' },
] as const;

/** Detalhe do dia: nomes completos, grupos e horários. */
const TeamDayDetail: React.FC<{ data: TeamMonth; date: OpDate | null; onClose: () => void }> = ({ data, date, onClose }) => {
  const day = date ? data.days.find(d => d.date === date) : undefined;
  return (
    <ResponsiveDialog open={!!day} onOpenChange={open => !open && onClose()}>
      <ResponsiveDialogContent dialogClassName="max-h-[85vh] overflow-y-auto" data-testid="team-day-detail">
        {day && (
          <>
            <ResponsiveDialogHeader>
              <ResponsiveDialogTitle>{format(opDateToDate(day.date), "EEEE, d 'de' MMMM", { locale: ptBR })}</ResponsiveDialogTitle>
              <ResponsiveDialogDescription>Quem está de Dia, de Noite e de Folga</ResponsiveDialogDescription>
            </ResponsiveDialogHeader>
            <div className="space-y-3">
              {day.gaps.map(g => (
                <p key={g} className="flex items-center gap-2 border border-amber-500 bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-950">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> {GAP_LABEL[g]}
                </p>
              ))}
              {SECTIONS.filter(s => day.bands[s.code].length).map(s => (
                <section key={s.code} data-testid={`detail-${s.code}`}>
                  <h3 className={cn('px-3 py-1 text-xs font-bold uppercase', CELL_STYLE[s.code])}>
                    {s.label} ({day.bands[s.code].length})
                  </h3>
                  <ul className="divide-y border border-t-0">
                    {day.bands[s.code].map(p => {
                      const { hours } = personCell(p, day.date);
                      const info =
                        s.code === 'V'
                          ? [p.kind === 'guest' && 'Sem conta', `Férias de ${hours}`]
                          : [p.kind === 'guest' && 'Sem conta', s.code !== 'none' && personScheduleLabel(p, day.date), hours];
                      return (
                        <li key={p.id} className="px-3 py-2 text-sm">
                          <p className="font-medium">{p.name}</p>
                          <p className="text-xs text-muted-foreground">{info.filter(Boolean).join(' · ')}</p>
                          {day.changed.has(p.id) && (
                            <p className="text-xs font-semibold" data-testid="detail-change">
                              ↻ Escala nova a partir de hoje: {personScheduleLabel(p, day.date)}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default TeamDayDetail;
