"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Settings, LogIn, LogOut, User as UserIcon, Menu, Search, Loader2, WifiOff, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { supabase } from '@/integrations/supabase/client';
import { useSession } from '@/components/SessionContextProvider';
import { showSuccess, showError } from '@/utils/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn, isInsideListSelector } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useCompany } from '@/context/CompanyContext';
import LoginModal from './LoginModal';
import PartQuickResults, { moveActiveIndex } from '@/components/search/PartQuickResults';
import { useIsCompact } from '@/hooks/use-compact';
import { useMobileNav } from '@/context/MobileNavContext';
import { useHideOnScroll } from '@/hooks/useScrollDirection';
import { usePartSearch } from '@/hooks/usePartSearch';
import { useFavoriteSuggestions } from '@/hooks/useFavoriteSuggestions';
import { saveRecent } from '@/lib/recentSearches';
import { tap } from '@/lib/haptics';

/** Foco num campo de texto: os atalhos de teclado são ignorados. */
export const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
};

const AppHeader: React.FC = () => {
  const { session, isLoading, profile } = useSession();
  const { company } = useCompany();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [searchActivated, setSearchActivated] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const isCompact = useIsCompact();
  const { setMoreOpen, setSearchOpen } = useMobileNav();
  const isHiddenOnScroll = useHideOnScroll({ enabled: isCompact });
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isLoginPage = location.pathname === '/login';
  // No Início a busca fica no corpo da página
  const isHomePage = location.pathname.replace(/\/+$/, '') === `/${company}`;
  const showHeaderSearch = !isLoginPage && !isHomePage;

  const { parts: rawResults, isLoading: isSearching, catalog } = usePartSearch({
    query: isCompact || !showHeaderSearch ? '' : query,
    company,
    pageSize: 6,
    singlePage: true,
  });
  const fav = useFavoriteSuggestions({ enabled: searchActivated && !isCompact });
  const searchResults = useMemo(
    () => (query.trim() ? fav.mergeWithResults(query, rawResults, 3).slice(0, 6) : fav.mergeWithResults('', [])),
    [fav.mergeWithResults, query, rawResults],
  );
  const [isOffline, setIsOffline] = useState(false);

  // Monitor de conexão com o Supabase: só mostra aviso quando cai
  useEffect(() => {
    const check = async () => {
      try {
        const { error } = await supabase.from('profiles').select('id').limit(1);
        setIsOffline(!!error && !!error.message?.includes('Fetch'));
      } catch {
        setIsOffline(true);
      }
    };
    check();
    const intervalId = setInterval(check, 10000);
    const handleOnline = () => check();
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fecha os resultados ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (isInsideListSelector(target) || target?.closest?.('.rapid-add-popover-content')) return;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) setShowResults(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Atalho "/": foca a busca principal da página (Início) ou a do topo
  useEffect(() => {
    if (isCompact) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      const primary = document.querySelector<HTMLInputElement>('[data-search-shortcut="primary"]');
      const target = primary ?? searchInputRef.current;
      if (!target) return;
      e.preventDefault();
      target.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCompact]);

  const goToSearch = (term: string) => {
    const value = term.trim();
    if (!value) return;
    saveRecent(value);
    navigate(`/${company}/search-parts?q=${encodeURIComponent(value)}`);
    setQuery('');
    setShowResults(false);
    setActiveIndex(-1);
    searchInputRef.current?.blur();
  };

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      showSuccess('Você foi desconectado com sucesso!');
      const protectedPrefixes = ['/admin', '/time-tracking', '/menu-manager', '/settings', '/manage-tags'];
      if (protectedPrefixes.some(prefix => location.pathname.includes(prefix))) navigate(`/${company}`);
    } catch (error: any) {
      showError(`Erro ao desconectar: ${error.message || 'Detalhes desconhecidos.'}`);
    }
  };

  const getInitials = (fName: string | null, lName: string | null) => {
    const initials = `${fName?.charAt(0) ?? ''}${lName?.charAt(0) ?? ''}`.toUpperCase();
    return initials || <UserIcon className="h-5 w-5" />;
  };

  const loginButton = (
    <>
      <div className="login-btn-container shrink-0">
        <button type="button" className="login-btn-input" onClick={() => setIsLoginModalOpen(true)}>
          <span className="login-btn-text">Entrar</span>
        </button>
        <div className="login-btn-icon">
          <LogIn className="h-4 w-4 text-white" style={{ fill: 'none' }} />
        </div>
      </div>
      <LoginModal isOpen={isLoginModalOpen} onOpenChange={setIsLoginModalOpen} />
    </>
  );

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 pt-safe transition-transform duration-300 ease-out",
        isCompact && isHiddenOnScroll && "-translate-y-full"
      )}
      data-testid="app-header"
    >
      <div className="flex h-14 lg:h-16 items-center gap-2 lg:gap-6 px-2 sm:px-4 lg:px-6">
        {/* Esquerda: menu (celular), logo e nome */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 lg:w-56">
          {!isLoginPage && (
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden h-10 w-10 shrink-0 p-0 active:bg-muted/80"
              aria-label="Abrir menu"
              data-testid="mobile-menu-button"
              onClick={() => {
                tap();
                setMoreOpen(true);
              }}
            >
              <Menu className="h-5 w-5 text-foreground/90" />
            </Button>
          )}
          <Link to={`/${company}`} className="flex items-center gap-2.5 h-7 sm:h-8 lg:h-9 shrink-0" aria-label="Página Inicial">
            <img src="/Banner.png" alt="AutoBoard" className="h-full w-auto object-contain" />
          </Link>
        </div>

        {/* Centro: busca fixa (desktop) */}
        <div className="flex-1 min-w-0">
          {showHeaderSearch && (
            <div ref={searchContainerRef} className="relative hidden lg:block max-w-2xl mx-auto">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="search"
                placeholder="Código, descrição ou tags"
                aria-label="Pesquisar peças"
                data-testid="header-search-input"
                className="h-10 w-full rounded-none border bg-muted/40 pl-9 pr-12 text-sm outline-none transition-colors focus:border-primary focus:bg-background"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowResults(true);
                  setActiveIndex(-1);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    if (!searchResults.length) return;
                    e.preventDefault();
                    setShowResults(true);
                    const step = e.key === 'ArrowDown' ? 1 : -1;
                    setActiveIndex(i => moveActiveIndex(i, step, searchResults.length));
                  }
                  if (e.key === 'Enter') {
                    const active = showResults ? searchResults[activeIndex] : undefined;
                    goToSearch(active ? active.codigo : query);
                  }
                  if (e.key === 'Escape') {
                    setShowResults(false);
                    e.currentTarget.blur();
                  }
                }}
                onFocus={() => {
                  setSearchActivated(true);
                  setShowResults(true);
                }}
                autoComplete="off"
              />
              <span className="kbd pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">/</span>

              {showResults && searchActivated && (
                <PartQuickResults
                  query={query}
                  parts={searchResults}
                  isLoading={isSearching}
                  company={company}
                  onSelect={part => goToSearch(part.codigo)}
                  onSeeAll={() => goToSearch(query)}
                  activeIndex={activeIndex}
                  onActiveIndexChange={setActiveIndex}
                  catalogProgress={catalog}
                  favorites={{ isFavorite: fav.isFavorite, onToggleFavorite: fav.toggleFavorite, isLoading: fav.isLoading }}
                />
              )}
            </div>
          )}
        </div>

        {/* Direita */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 lg:w-56 lg:justify-end">
          {!isLoginPage && (
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden h-10 w-10 shrink-0 active:bg-muted/80"
              aria-label="Pesquisar peças"
              data-testid="mobile-search-button"
              onClick={() => {
                tap();
                setSearchOpen(true);
              }}
            >
              <Search className="h-5 w-5" />
            </Button>
          )}

          {isLoading ? (
            <Loader2 className="h-4 w-4 text-primary animate-spin" />
          ) : session ? (
            <>
              <Link to={`/${company}/settings`} className="shrink-0 lg:hidden" aria-label="Configurações">
                <Avatar className="h-8 w-8 border border-border/60">
                  <AvatarImage src={profile?.avatar_url || undefined} alt="Avatar do Usuário" />
                  <AvatarFallback className="text-xs font-semibold">{getInitials(profile?.first_name, profile?.last_name)}</AvatarFallback>
                </Avatar>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="hidden lg:flex items-center gap-2 h-10 px-2 hover:bg-muted/60 transition-colors"
                    aria-label="Opções do perfil"
                  >
                    <span className="text-sm font-medium truncate max-w-[140px]">Olá, {profile?.first_name || 'Usuário'}</span>
                    <Avatar className="h-8 w-8 border border-border/60">
                      <AvatarImage src={profile?.avatar_url || undefined} alt="Avatar do Usuário" />
                      <AvatarFallback className="text-xs font-semibold">{getInitials(profile?.first_name, profile?.last_name)}</AvatarFallback>
                    </Avatar>
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-none">
                  <DropdownMenuItem asChild>
                    <Link to={`/${company}/settings`}>
                      <Settings className="h-4 w-4 mr-2" /> Configurações
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={handleLogout} className="text-destructive">
                    <LogOut className="h-4 w-4 mr-2" /> Sair
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            !isLoginPage && loginButton
          )}
        </div>
      </div>

      {isOffline && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
          data-testid="offline-banner"
        >
          <WifiOff className="h-3.5 w-3.5 text-amber-600" />
          <span><span className="font-semibold">Sem conexão:</span> mostrando dados salvos neste aparelho.</span>
        </div>
      )}
    </header>
  );
};

export default AppHeader;
