import React, { useCallback, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ClipboardList, FolderTree, Home, List, MoreHorizontal, Search, type LucideIcon } from 'lucide-react';
import { useCompany } from '@/context/CompanyContext';
import { useMobileNav, type RailPanel } from '@/context/MobileNavContext';
import SideRailPanel, { type RailPhase } from '@/components/rail/SideRailPanel';
import LoginModal from '@/components/LoginModal';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { tap } from '@/lib/haptics';
import { cn } from '@/lib/utils';

type TabKey = 'home' | 'search' | 'catalog' | 'list' | 'orders' | 'more';

interface Tab {
  key: TabKey;
  label: string;
  icon: LucideIcon;
  path?: string;
}

interface BottomNavProps {
  /** "rail": trilho vertical do desktop (Catálogo no lugar de Pesquisar). */
  layout?: 'bottom' | 'rail';
}

const BottomNav: React.FC<BottomNavProps> = ({ layout = 'bottom' }) => {
  const { company } = useCompany();
  const location = useLocation();
  const navigate = useNavigate();
  const { isMoreOpen, setMoreOpen, isSearchOpen, setSearchOpen, railPanel, setRailPanel } = useMobileNav();
  const keyboardOpen = useKeyboardOpen();
  const isRail = layout === 'rail';
  const [railPhase, setRailPhase] = useState<RailPhase>('closed');
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const buttonRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});
  const getAnchor = useCallback((panel: Exclude<RailPanel, null>) => buttonRefs.current[panel] ?? null, []);
  const closeRailPanel = useCallback(() => setRailPanel(null), [setRailPanel]);
  const openLogin = useCallback(() => setIsLoginOpen(true), []);
  const railHidden = isRail && (railPhase === 'opening' || railPhase === 'open');
  // O botão de origem continua marcado durante o fechamento, até o painel avisar "closed"
  const lastRailPanelRef = useRef<RailPanel>(null);
  if (railPanel) lastRailPanelRef.current = railPanel;
  const railAnchor = railPanel ?? (railPhase !== 'closed' ? lastRailPanelRef.current : null);

  const tabs: Tab[] = [
    { key: 'home', label: 'Início', icon: Home, path: `/${company}` },
    isRail
      ? { key: 'catalog', label: 'Catálogo', icon: FolderTree, path: `/${company}/custom-menu-view` }
      : { key: 'search', label: 'Pesquisar', icon: Search, path: `/${company}/search-parts` },
    { key: 'list', label: 'Minha Lista', icon: List, path: `/${company}/parts-list` },
    { key: 'orders', label: 'Ordens', icon: ClipboardList, path: `/${company}/service-orders` },
    { key: 'more', label: 'Mais', icon: MoreHorizontal },
  ];

  const pathname = location.pathname.replace(/\/+$/, '');
  const routeTab = tabs.find(t => t.path && t.path === pathname)?.key ?? (isRail ? undefined : 'more');
  const activeTab: TabKey | undefined = isRail
    ? railPanel ?? routeTab
    : isMoreOpen
      ? 'more'
      : isSearchOpen
        ? 'search'
        : routeTab;

  if (!isRail && keyboardOpen) return null;

  const handlePress = (tab: Tab) => {
    tap();
    // Computador: Catálogo e Mais expandem a própria barra; clicar de novo fecha
    if (isRail) {
      if (tab.key === 'catalog' || tab.key === 'more') {
        setRailPanel(railPanel === tab.key ? null : tab.key);
        return;
      }
      setRailPanel(null);
    }
    // Pesquisar abre a mesma busca em tela cheia do botão do cabeçalho
    if (tab.key === 'search') {
      setMoreOpen(false);
      setSearchOpen(true);
      return;
    }
    setSearchOpen(false);
    if (tab.key === 'more') {
      setMoreOpen(!isMoreOpen);
      return;
    }
    setMoreOpen(false);
    if (tab.key === routeTab) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigate(tab.path!);
  };

  return (
    <nav
      className={cn(
        isRail
          ? 'hidden lg:block sticky top-16 z-40 h-[calc(100dvh-4rem)] w-24 shrink-0 border-r bg-background/90 backdrop-blur'
          : 'lg:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 pb-safe',
      )}
      aria-label="Navegação principal"
      data-testid={isRail ? 'side-rail' : 'bottom-nav'}
      data-rail-state={isRail ? railPhase : undefined}
    >
      <ul className={cn(isRail ? 'flex flex-col py-2' : 'flex h-16 items-stretch justify-around')}>
        {tabs.map((tab, index) => {
          const isActive = tab.key === activeTab;
          const Icon = tab.icon;
          const opensPanel = isRail && (tab.key === 'catalog' || tab.key === 'more');
          return (
            <li key={tab.key} className={isRail ? undefined : 'flex-1'}>
              <button
                ref={el => {
                  buttonRefs.current[tab.key] = el;
                }}
                type="button"
                onClick={() => handlePress(tab)}
                aria-current={(isRail ? tab.key === routeTab : isActive) ? 'page' : undefined}
                aria-label={tab.label}
                aria-expanded={opensPanel ? railPanel === tab.key : undefined}
                aria-controls={opensPanel ? 'side-rail-panel' : undefined}
                aria-hidden={railHidden ? true : undefined}
                tabIndex={railHidden ? -1 : undefined}
                data-rail-anchor={isRail && tab.key === railAnchor ? 'true' : undefined}
                style={isRail ? ({ '--i': index } as React.CSSProperties) : undefined}
                data-testid={`${isRail ? 'side-rail' : 'bottom-nav'}-${tab.key}`}
                className={cn(
                  'relative flex w-full flex-col items-center justify-center gap-0.5 rounded-none text-[11px] font-medium transition-colors duration-150',
                  isRail ? 'rail-icon group h-[4.5rem] hover:z-10 focus-visible:z-10' : 'h-full active:bg-muted',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                  isActive && !isRail && 'bg-primary/10',
                )}
              >
                {isRail ? (
                  // "Cartão" que sobe no hover; o botão parado continua sendo a área clicável
                  <span
                    className={cn(
                      'rail-tile pointer-events-none absolute inset-y-0 inset-x-1 flex flex-col items-center justify-center gap-0.5',
                      isActive ? 'bg-primary/10' : 'group-hover:bg-muted/60',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute inset-y-0 left-0 w-1 bg-primary transition-opacity duration-200',
                        isActive ? 'opacity-100' : 'opacity-0',
                      )}
                      aria-hidden="true"
                    />
                    <span className="flex h-7 items-center justify-center">
                      <Icon className={cn('h-5 w-5', isActive && 'stroke-[2.5]')} data-rail-icon="" />
                    </span>
                    <span className="leading-tight truncate max-w-full px-0.5" data-rail-label="">
                      {tab.label}
                    </span>
                  </span>
                ) : (
                  <>
                    <span
                      className={cn(
                        'absolute inset-x-0 top-0 h-0.5 bg-primary transition-opacity duration-200',
                        isActive ? 'opacity-100' : 'opacity-0',
                      )}
                      aria-hidden="true"
                    />
                    <span className="flex h-7 items-center justify-center">
                      <Icon className={cn('h-5 w-5', isActive && 'stroke-[2.5]')} />
                    </span>
                    <span className="leading-tight truncate max-w-full px-0.5">{tab.label}</span>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {isRail && (
        <>
          <SideRailPanel
            panel={railPanel}
            onClose={closeRailPanel}
            onLogin={openLogin}
            onPhaseChange={setRailPhase}
            getAnchor={getAnchor}
          />
          <LoginModal isOpen={isLoginOpen} onOpenChange={setIsLoginOpen} />
        </>
      )}
    </nav>
  );
};

export default BottomNav;
