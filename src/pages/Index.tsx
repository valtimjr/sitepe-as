import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowRight, Database, Clock, List, ClipboardList, CalendarDays, Menu, Search, type LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/components/SessionContextProvider';
import { getParts, getAfsFromService, getDailyServiceOrders, getApontamentos } from '@/services/partListService';
import { getListsData, type LocalList } from '@/services/localListStorage';
import { getMenuStructure } from '@/services/customListService';
import { useCompany } from '@/context/CompanyContext';
import { useIsCompact } from '@/hooks/use-compact';
import HomeMenuRow from '@/components/home/HomeMenuRow';
import RecentSearchesList from '@/components/part-search/RecentSearchesList';
import ListIcon from '@/components/list-icon/ListIcon';
import ListCover from '@/components/list-cover/ListCover';
import { isVisibleMenuItem } from '@/components/mobile/MobileListBrowser';
import { calculateOsAndPercursoTimes, formatDuration, getOperationalDate } from '@/lib/utils';
import { summarizeMonth, formatDuration as formatHours } from '@/lib/timesheet';
import { clearRecent, loadRecent, saveRecent } from '@/lib/recentSearches';

interface HomeItem {
  key: string;
  to: string;
  external?: boolean;
  img: string;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
}

interface HomeSummary {
  orders?: string;
  catalog?: string;
  lists?: string;
  timesheet?: string;
  activeList?: LocalList;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const HomeSkeleton = () => (
  <div className="space-y-6" data-testid="home-skeleton" aria-label="Carregando início">
    <Skeleton className="h-12 w-full rounded-none" />
    <div className="grid grid-cols-2 gap-3">
      {[0, 1, 2, 3, 4, 5].map(i => (
        <Skeleton key={i} className="h-[74px] w-full rounded-none" />
      ))}
    </div>
    <div className="grid grid-cols-2 gap-6">
      <Skeleton className="h-48 w-full rounded-none" />
      <Skeleton className="h-48 w-full rounded-none" />
    </div>
  </div>
);

const Index = () => {
  const { checkPageAccess, session, user } = useSession();
  const { company, branding } = useCompany();
  const isCompact = useIsCompact();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>(() => loadRecent());

  const canAccessAdmin = checkPageAccess('/admin');
  const canAccessTimeTracking = checkPageAccess('/time-tracking');

  useEffect(() => {
    document.title = `Início - AutoBoard (${branding.name})`;
  }, [branding.name]);

  useEffect(() => {
    Promise.all([getParts(company), getAfsFromService(company)]).catch(error => {
      console.warn('Falha no pré-carregamento de dados em segundo plano.', error);
    });
  }, [company]);

  // Resumos ao vivo dos atalhos (só no computador)
  useEffect(() => {
    if (isCompact) return;
    let cancelled = false;
    const today = getOperationalDate();

    const load = async () => {
      const [listsData, menu, orders, apontamentos] = await Promise.all([
        getListsData(company).catch(() => null),
        getMenuStructure(company).catch(() => null),
        session ? getDailyServiceOrders(user?.id, format(today, 'yyyy-MM-dd'), company).catch(() => null) : Promise.resolve(null),
        session && user && canAccessTimeTracking
          ? getApontamentos(user.id, format(today, 'yyyy-MM'), company).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const next: HomeSummary = {};
      if (orders) {
        const { osMinutes } = calculateOsAndPercursoTimes(orders);
        const osCount = orders.filter(o => !o.is_percurso).length;
        next.orders = `${plural(osCount, 'OS', 'OS')} hoje · ${formatDuration(osMinutes)} em OS`;
      } else if (!session) {
        next.orders = 'Salvas neste aparelho';
      }
      if (menu) {
        const categories = menu.filter(isVisibleMenuItem).length;
        next.catalog = plural(categories, 'categoria', 'categorias');
      }
      if (listsData) {
        const parts = listsData.lists.reduce((sum, l) => sum + (l.items?.length || 0), 0);
        next.lists = `${plural(listsData.lists.length, 'lista', 'listas')} · ${plural(parts, 'peça', 'peças')}`;
        next.activeList = listsData.lists.find(l => l.id === listsData.activeListId) ?? listsData.lists[0];
      }
      if (apontamentos) {
        const month = format(today, 'MMMM', { locale: ptBR });
        const { totalMinutes } = summarizeMonth(apontamentos, format(today, 'yyyy-MM'));
        next.timesheet = `${month.charAt(0).toUpperCase() + month.slice(1)} · ${formatHours(totalMinutes)}`;
      }
      setSummary(next);
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [isCompact, company, session, user, canAccessTimeTracking]);

  const homeItems: HomeItem[] = [
    { key: 'orders', to: `/${company}/service-orders`, img: '12.png', icon: ClipboardList, title: 'Ordens de Serviço', subtitle: summary?.orders },
    { key: 'catalog', to: `/${company}/custom-menu-view`, img: '11.png', icon: Menu, title: 'Catálogo de Peças', subtitle: summary?.catalog },
    { key: 'parts-list', to: `/${company}/parts-list`, img: '8.png', icon: List, title: 'Minha Lista de Peças', subtitle: summary?.lists },
    { key: 'schedule', to: 'https://escala.eletricarpm.com.br', external: true, img: '9.png', icon: CalendarDays, title: 'Escala Anual', subtitle: 'Abre em nova aba' },
    ...(canAccessTimeTracking
      ? [{ key: 'time-tracking', to: `/${company}/time-tracking`, img: '10.png', icon: Clock, title: 'Apontamento de Horas', subtitle: summary?.timesheet }]
      : []),
    ...(canAccessAdmin
      ? [{ key: 'admin', to: `/${company}/admin`, img: '7.png', icon: Database, title: 'Painel Administração', subtitle: 'Usuários, peças e menus' }]
      : []),
  ];

  const goToSearch = (term: string) => {
    const value = term.trim();
    if (!value) return;
    setRecent(saveRecent(value));
    navigate(`/${company}/search-parts?q=${encodeURIComponent(value)}`);
  };

  if (isCompact) {
    return (
      <div className="min-h-screen flex flex-col items-center p-4 bg-background text-foreground bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-background to-background">
        <h1 className="mb-4 mt-2 text-center flex flex-col items-center gap-4">
          <img src={branding.logo} alt={branding.name} className="h-16 w-auto object-contain opacity-90" />
        </h1>
        <nav className="flex flex-col gap-2 w-full max-w-xl" aria-label="Menu inicial" data-testid="home-menu">
          {homeItems.map(item => (
            <HomeMenuRow key={item.key} to={item.to} external={item.external} img={item.img} icon={item.icon} title={item.title} />
          ))}
        </nav>
      </div>
    );
  }

  const activeList = summary?.activeList;
  const preview = activeList?.items.slice(0, 3) ?? [];

  return (
    <div className="page-shell max-w-5xl">
      <div className="mb-6 flex items-center gap-4">
        <img src={branding.logo} alt="" className="h-12 w-auto object-contain" />
        <div>
          <h1 className="page-title">Início</h1>
          <p className="page-summary">{branding.name}</p>
        </div>
      </div>

      {!summary ? (
        <HomeSkeleton />
      ) : (
        <div className="space-y-6">
          <form
            className="relative"
            onSubmit={(e) => {
              e.preventDefault();
              goToSearch(query);
            }}
          >
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar peça por código, descrição ou tags"
              aria-label="Buscar peça"
              autoComplete="off"
              data-search-shortcut="primary"
              data-testid="home-search-input"
              className="h-12 w-full rounded-none border bg-card pl-12 pr-12 text-base shadow-sm outline-none focus:border-primary"
            />
            <span className="kbd pointer-events-none absolute right-4 top-1/2 -translate-y-1/2">/</span>
          </form>

          <section>
            <span className="section-label mb-2 block">Atalhos</span>
            <nav className="grid grid-cols-2 gap-3" aria-label="Menu inicial" data-testid="home-menu">
              {homeItems.map(item => (
                <HomeMenuRow
                  key={item.key}
                  to={item.to}
                  external={item.external}
                  img={item.img}
                  icon={item.icon}
                  title={item.title}
                  subtitle={item.subtitle}
                />
              ))}
            </nav>
          </section>

          <div className="grid grid-cols-2 gap-6 items-start">
            <section data-testid="home-continue">
              <span className="section-label mb-2 block">Continuar</span>
              {activeList ? (
                <div className="flat-card overflow-hidden">
                  {activeList.cover && <ListCover cover={activeList.cover} className="h-20" />}
                  <div className="flex items-center gap-3 px-4 py-3 border-b">
                    <ListIcon name={activeList.name} icon={activeList.icon} size="sm" className="shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-primary truncate">{activeList.name}</p>
                      <p className="text-xs text-muted-foreground">{plural(activeList.items.length, 'peça', 'peças')}</p>
                    </div>
                  </div>
                  {preview.length > 0 ? (
                    <ul className="divide-y">
                      {preview.map(item => (
                        <li key={item.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                          <span className="min-w-0 flex-1 truncate">
                            <span className="font-semibold">{item.codigo_peca || 'S/ Cód'}</span>
                            <span className="text-muted-foreground"> · {item.descricao || 'S/ Desc'}</span>
                          </span>
                          <span className="font-bold tabular-nums">{item.quantidade ?? 1}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-4 py-3 text-sm text-muted-foreground">A lista está vazia.</p>
                  )}
                  <Link
                    to={`/${company}/parts-list`}
                    className="flex items-center justify-end gap-1 border-t px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/5"
                  >
                    Abrir lista <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <p className="flat-card px-4 py-6 text-sm text-muted-foreground">Nenhuma lista ainda.</p>
              )}
            </section>

            <section className="flat-card">
              <RecentSearchesList
                recent={recent}
                onSelect={goToSearch}
                onClear={() => {
                  clearRecent();
                  setRecent([]);
                }}
              />
            </section>
          </div>
        </div>
      )}
    </div>
  );
};

export default Index;
