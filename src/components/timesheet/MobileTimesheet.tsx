import React, { useEffect, useMemo, useRef, useState } from 'react';
import { eachDayOfInterval, endOfMonth, format, isSameDay, isSameMonth, startOfMonth } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import { useHideOnScroll } from '@/hooks/useScrollDirection';
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe';
import type { Timesheet } from '@/hooks/useTimesheet';
import MonthHeader from './MonthHeader';
import MonthSummary from './MonthSummary';
import DayCard from './DayCard';
import DayEditSheet from './DayEditSheet';
import TimesheetActionsSheet from './TimesheetActionsSheet';

interface Props {
  currentDate: Date;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  timesheet: Timesheet;
}

const MobileTimesheet: React.FC<Props> = ({ currentDate, onPrev, onNext, onToday, timesheet: t }) => {
  const appHeaderHidden = useHideOnScroll();
  const [editingDay, setEditingDay] = useState<Date | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const swipe = useHorizontalSwipe({ onSwipeLeft: onNext, onSwipeRight: onPrev });

  const today = new Date();
  const isCurrentMonth = isSameMonth(currentDate, today);
  const monthYear = format(currentDate, 'yyyy-MM');
  const days = useMemo(() => eachDayOfInterval({ start: startOfMonth(currentDate), end: endOfMonth(currentDate) }), [monthYear]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ao abrir o mês atual, rola até hoje (uma vez por mês carregado)
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (t.isLoading || !isCurrentMonth || scrolledFor.current === monthYear) return;
    scrolledFor.current = monthYear;
    document.querySelector('[data-testid="day-card"][data-today]')?.scrollIntoView({ block: 'center' });
  }, [t.isLoading, isCurrentMonth, monthYear]);

  const subtitle = [t.employeeHeader.replace(' - ', ' · '), t.userShift?.name].filter(Boolean).join(' · ');

  return (
    // overflow-x-clip (e não hidden): hidden cria uma rolagem interna que prende o cabeçalho fixo sobre os primeiros dias
    <div className="min-h-screen overflow-x-clip bg-background px-4 pb-6 text-foreground">
      <div
        className="sticky z-30 -mx-4 mb-3 space-y-2 border-b bg-background/95 px-4 pb-2 pt-2 backdrop-blur transition-[top] duration-300 ease-out supports-[backdrop-filter]:bg-background/80"
        style={{ top: appHeaderHidden ? 'env(safe-area-inset-top)' : 'calc(env(safe-area-inset-top) + 3.5rem)' }}
        data-testid="timesheet-header"
      >
        <MonthHeader
          monthTitle={t.monthTitle}
          subtitle={subtitle}
          isCurrentMonth={isCurrentMonth}
          onPrev={onPrev}
          onNext={onNext}
          onToday={onToday}
          onOpenActions={() => setActionsOpen(true)}
        />
        <MonthSummary summary={t.summary} isLoading={t.isLoading} />
      </div>

      <div {...swipe} data-testid="timesheet-day-list">
        {t.isLoading ? (
          <ul className="space-y-2" aria-busy="true" aria-label="Carregando dias">
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i}>
                <Skeleton className="h-14 w-full rounded-lg" data-testid="day-card-skeleton" />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-2" key={monthYear}>
            {days.map(day => {
              const date = format(day, 'yyyy-MM-dd');
              return (
                <DayCard
                  key={date}
                  day={day}
                  apontamento={t.getDay(date)}
                  isToday={isSameDay(day, today)}
                  canQuickFill={t.hasShift}
                  isSaving={t.savingDates.has(date)}
                  onOpen={() => setEditingDay(day)}
                  onQuickFill={() => void t.fillFromShift(day)}
                />
              );
            })}
          </ul>
        )}
      </div>

      <DayEditSheet
        day={editingDay}
        apontamento={editingDay ? t.getDay(format(editingDay, 'yyyy-MM-dd')) : undefined}
        hasShift={t.hasShift}
        getShiftSchedule={t.getShiftScheduleFor}
        onSave={t.saveDay}
        onClose={() => setEditingDay(null)}
      />
      <TimesheetActionsSheet open={actionsOpen} onOpenChange={setActionsOpen} timesheet={t} />
    </div>
  );
};

export default MobileTimesheet;
