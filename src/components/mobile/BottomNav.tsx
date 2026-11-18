import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ClipboardList, FolderTree, Home, List, MoreHorizontal, Search, type LucideIcon } from 'lucide-react';
import { useCompany } from '@/context/CompanyContext';
import { useMobileNav } from '@/context/MobileNavContext';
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
  const { isMoreOpen, setMoreOpen, isSearchOpen, setSearchOpen } = useMobileNav();
  const keyboardOpen = useKeyboardOpen();
  const isRail = layout === 'rail';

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
  const activeTab: TabKey | undefined = isMoreOpen ? 'more' : isSearchOpen ? 'search' : routeTab;

  if (!isRail && keyboardOpen) return null;

  const handlePress = (tab: Tab) => {
    tap();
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
          ? 'hidden lg:block sticky top-16 h-[calc(100dvh-4rem)] w-24 shrink-0 border-r bg-background/90 backdrop-blur'
          : 'lg:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 pb-safe',
      )}
      aria-label="Navegação principal"
      data-testid={isRail ? 'side-rail' : 'bottom-nav'}
    >
      <ul className={cn(isRail ? 'flex flex-col py-2' : 'flex h-16 items-stretch justify-around')}>
        {tabs.map(tab => {
          const isActive = tab.key === activeTab;
          const Icon = tab.icon;
          return (
            <li key={tab.key} className={isRail ? undefined : 'flex-1'}>
              <button
                type="button"
                onClick={() => handlePress(tab)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={tab.label}
                data-testid={`${isRail ? 'side-rail' : 'bottom-nav'}-${tab.key}`}
                className={cn(
                  'relative flex w-full flex-col items-center justify-center gap-0.5 rounded-none text-[11px] font-medium transition-colors duration-150',
                  isRail ? 'h-[4.5rem] hover:bg-muted/60' : 'h-full active:bg-muted',
                  isActive ? 'bg-primary/10 text-primary hover:bg-primary/10' : 'text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'absolute bg-primary transition-opacity duration-200',
                    isRail ? 'inset-y-0 left-0 w-1' : 'inset-x-0 top-0 h-0.5',
                    isActive ? 'opacity-100' : 'opacity-0',
                  )}
                  aria-hidden="true"
                />
                <span className="flex h-7 items-center justify-center">
                  <Icon className={cn('h-5 w-5', isActive && 'stroke-[2.5]')} />
                </span>
                <span className="leading-tight truncate max-w-full px-0.5">{tab.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default BottomNav;
