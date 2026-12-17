import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { useSession } from '@/components/SessionContextProvider';
import { useShiftAssignments } from '@/hooks/useShiftAssignments';
import { useIsCompact } from '@/hooks/use-compact';
import { SCHEDULE_CUTOFF, fourByTwoLabel, parseFourByTwoKey, toOpDate, type OpDate } from '@/domain/schedule';
import SchedulePreview from '@/components/schedule/SchedulePreview';
import AnnualScheduleHeader from '@/components/annual-schedule/AnnualScheduleHeader';
import AnnualMonth from '@/components/annual-schedule/AnnualMonth';
import AnnualLegend from '@/components/annual-schedule/AnnualLegend';
import MonthJumpBar, { scrollToMonth } from '@/components/annual-schedule/MonthJumpBar';
import { selectionLabel } from '@/components/annual-schedule/ScheduleSelect';
import { exportSchedule } from '@/components/annual-schedule/exportSchedule';
import { cellFor, vacationCell, type Selection } from '@/components/annual-schedule/dayInfo';
import { useMyVacations } from '@/hooks/useVacations';
import { vacationOn } from '@/types/vacation';
import { showError } from '@/utils/toast';

const STORAGE_KEY = 'autoboard_escala_selection';
const DEFAULT_SELECTION = '4x2-12d-g1';
const MONTHS = Array.from({ length: 12 }, (_, i) => i);

interface Stored {
  selection: Selection;
  /** O usuário já tinha turno quando escolheu (senão, ao ganhar um turno, abre em "Minha escala"). */
  hadShift: boolean;
}

const readStored = (): Stored | null => {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    return s && typeof s.selection === 'string' ? s : null;
  } catch {
    return null;
  }
};

/** Escala de uma pessoa ou grupo nos 12 meses do ano. */
const IndividualSchedule: React.FC = () => {
  const { user, profile, isLoading: sessionLoading } = useSession();
  const { ref, rowAt, loading } = useShiftAssignments();
  const { vacations } = useMyVacations(user?.id);
  const isCompact = useIsCompact();
  const today = toOpDate(new Date());
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [selection, setSelection] = useState<Selection | null>(null);
  const [selected, setSelected] = useState<OpDate | null>(null);
  const [exporting, setExporting] = useState<'pdf' | 'jpg' | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);

  const currentRow = user ? rowAt(today) : null;
  const myKey = currentRow?.schedule_key && parseFourByTwoKey(currentRow.schedule_key) ? currentRow.schedule_key : null;
  const hasShift = !!currentRow;
  const showMine = !!user && !!ref?.history.some(h => h.row);
  const ready = !sessionLoading && !loading;

  // Seleção inicial: lembrada no aparelho; quem tem turno abre em "Minha escala"
  useEffect(() => {
    if (!ready || selection) return;
    const stored = readStored();
    const valid = (s: Selection) => (s === 'mine' ? showMine : !!parseFourByTwoKey(s));
    if (stored && valid(stored.selection) && !(hasShift && !stored.hadShift)) setSelection(stored.selection);
    else setSelection(hasShift ? 'mine' : DEFAULT_SELECTION);
  }, [ready, selection, showMine, hasShift]);

  const changeSelection = (s: Selection) => {
    setSelection(s);
    setSelected(null);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ selection: s, hadShift: hasShift } satisfies Stored));
  };

  // Celular: ao abrir, rola até o mês atual
  useEffect(() => {
    if (!selection || scrolled.current || !isCompact) return;
    scrolled.current = true;
    if (year === new Date().getFullYear()) requestAnimationFrame(() => scrollToMonth(new Date().getMonth(), 'auto'));
  }, [selection, isCompact, year]);

  const active = selection ?? DEFAULT_SELECTION;
  const cellAt = useCallback(
    (d: OpDate) => {
      // Férias só valem na escala da própria pessoa
      const vacation = active === 'mine' && user ? vacationOn(vacations, user.id, d) : undefined;
      return vacation ? vacationCell(vacation) : cellFor(d, active, ref);
    },
    [active, ref, vacations, user],
  );
  const previewKey = active === 'mine' ? myKey : active;
  const previewFrom = today < SCHEDULE_CUTOFF ? SCHEDULE_CUTOFF : today;
  const hasLegacy = active === 'mine' && year <= 2026 && !!ref?.history.some(h => h.validFrom < SCHEDULE_CUTOFF && h.row);

  const exportTitle = useMemo(() => {
    const who = active === 'mine' ? `Minha escala${profile?.first_name ? ` · ${profile.first_name}` : ''}` : selectionLabel(active);
    return `Escala 4x2 (${year}) · ${who}`;
  }, [active, year, profile?.first_name]);

  const onExport = async (kind: 'pdf' | 'jpg') => {
    setExporting(kind);
    // Espera o layout fixo de exportação ser montado
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      if (exportRef.current) await exportSchedule(exportRef.current, kind, exportTitle);
    } catch (e) {
      console.error('Erro ao exportar escala:', e);
      showError('Não foi possível exportar a escala.');
    } finally {
      setExporting(null);
    }
  };

  const months = (fixed: boolean) =>
    MONTHS.map(m => (
      <AnnualMonth
        key={m}
        year={year}
        month={m}
        cellAt={cellAt}
        today={today}
        selected={fixed ? null : selected}
        onSelect={setSelected}
        exportMode={fixed}
      />
    ));

  return (
    <div className="space-y-4">
      <AnnualScheduleHeader
        year={year}
        onYearChange={y => {
          setYear(y);
          setSelected(null);
        }}
        selection={active}
        onSelectionChange={changeSelection}
        showMine={showMine}
        myKey={myKey}
        badge={myKey ? fourByTwoLabel(myKey) : currentRow?.name ?? null}
        exporting={exporting}
        onExport={onExport}
      />

      {ready && !hasShift && (
        <p className="flex items-center gap-2 border bg-muted/40 px-3 py-2 text-xs text-muted-foreground" data-testid="escala-notice">
          <Info className="h-4 w-4 shrink-0" />
          {user ? 'Você ainda não escolheu sua escala.' : 'Entre na conta para ver a sua escala.'}
        </p>
      )}

      {previewKey && (
        <section className="flat-card space-y-2 p-3" aria-label="Próximos 14 dias">
          <h2 className="section-label">Próximos 14 dias</h2>
          <SchedulePreview scheduleKey={previewKey} from={previewFrom} days={14} />
        </section>
      )}

      <AnnualLegend legacy={hasLegacy} />

      <MonthJumpBar current={year === new Date().getFullYear() ? new Date().getMonth() : undefined} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" data-testid="escala-grid">
        {months(false)}
      </div>

      {exporting && (
        <div className="pointer-events-none fixed left-[-10000px] top-0" aria-hidden="true">
          <div ref={exportRef} className="w-[1400px] space-y-3 bg-white p-6 text-black">
            <h2 className="font-heading text-xl font-extrabold">{exportTitle}</h2>
            <AnnualLegend legacy={hasLegacy} />
            <div className="grid grid-cols-4 gap-3">{months(true)}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IndividualSchedule;
