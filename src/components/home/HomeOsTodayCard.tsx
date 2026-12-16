import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronRight, Plus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useCompany } from '@/context/CompanyContext';
import { useTodayServiceOrders } from '@/hooks/useTodayServiceOrders';
import OsDayBar from '@/components/service-orders/OsDayBar';
import OsPageIcon from '@/components/service-orders/OsPageIcon';
import { cn, formatDuration } from '@/lib/utils';

interface HomeOsTodayCardProps {
  size?: 'sm' | 'md';
  className?: string;
}

/** Card do Início com as OS de hoje: totais e a barra do turno. */
const HomeOsTodayCard: React.FC<HomeOsTodayCardProps> = ({ size = 'md', className }) => {
  const { company } = useCompany();
  const navigate = useNavigate();
  const { osList, dailyTimes, date, isLoading, isGuest } = useTodayServiceOrders();
  const base = `/${company}/service-orders`;

  if (isLoading) {
    return <Skeleton className={cn('w-full rounded-none', size === 'sm' ? 'h-36' : 'h-32', className)} data-testid="home-os-card-skeleton" />;
  }

  const osCount = osList.filter(o => !o.is_percurso && !o.is_almoco).length;
  const dateLabel = format(date, 'EEE dd/MM', { locale: ptBR });
  const summary = [
    { label: 'OS', value: dailyTimes.osMinutes, className: 'text-primary' },
    { label: 'Percurso', value: dailyTimes.percursoMinutes, className: 'text-red-600 dark:text-red-400' },
    { label: 'Espera', value: dailyTimes.waitingMinutes, className: 'text-green-600 dark:text-green-400' },
    { label: 'Total', value: dailyTimes.totalMinutes, className: 'text-foreground' },
  ];

  return (
    <section
      className={cn('group/card flat-card card-interactive cursor-pointer px-4 py-3 hover:bg-muted/30', className)}
      onClick={() => navigate(base)}
      data-testid="home-os-card"
    >
      <div className="flex items-center gap-3">
        <OsPageIcon className="h-9 w-9 shrink-0" fallbackClassName="shrink-0" />
        <div className="min-w-0 flex-1">
          <Link to={base} className="block truncate font-bold text-primary" onClick={e => e.stopPropagation()}>
            Ordens de Serviço <span className="font-medium text-muted-foreground">· Hoje, {dateLabel}</span>
          </Link>
          <p className="text-xs text-muted-foreground" data-testid="home-os-card-summary">
            {osList.length === 0
              ? 'Nenhuma OS hoje'
              : `${osCount} ${osCount === 1 ? 'OS' : 'OS'} · ${formatDuration(dailyTimes.osMinutes)} em OS`}
            {isGuest && <span className="ml-1 text-[11px]">· salvo neste aparelho</span>}
          </p>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-250 ease-out-expo can-hover:group-hover/card:translate-x-0.5" aria-hidden="true" />
      </div>

      {osList.length > 0 && (
        <div className="mt-2 grid grid-cols-4 gap-1 text-sm" data-testid="home-os-card-totals">
          {summary.map(item => (
            <span key={item.label} className="flex min-w-0 flex-col items-center text-center leading-tight">
              <span className="max-w-full truncate text-[10px] font-semibold uppercase text-muted-foreground">{item.label}</span>
              <span className={cn('max-w-full truncate font-extrabold tabular-nums', item.className)}>{formatDuration(item.value)}</span>
            </span>
          ))}
        </div>
      )}

      <OsDayBar
        className="mt-1"
        size={size}
        osList={osList}
        dailyTimes={dailyTimes}
        isToday
        onOsClick={id => navigate(`${base}?focus=${encodeURIComponent(id)}`)}
        onWaitingClick={(start, end) => navigate(`${base}?novo=${start}-${end}`)}
      />

      {osList.length === 0 && (
        <button
          type="button"
          className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 border border-dashed text-sm font-semibold text-primary hover:bg-primary/5 active:bg-primary/10"
          onClick={e => {
            e.stopPropagation();
            navigate(`${base}?novo=1`);
          }}
          data-testid="home-os-card-new"
        >
          <Plus className="h-4 w-4" /> Nova OS
        </button>
      )}
    </section>
  );
};

export default HomeOsTodayCard;
