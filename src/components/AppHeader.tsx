"use client";

import React, { useState, useEffect, useRef } from 'react';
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
import AddPartPopover from './AddPartPopover';
import { useIsCompact } from '@/hooks/use-compact';
import { useMobileNav } from '@/context/MobileNavContext';
import { useHideOnScroll } from '@/hooks/useScrollDirection';
import { usePartSearch } from '@/hooks/usePartSearch';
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
  const { company, branding } = useCompany();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const isCompact = useIsCompact();
  const { setMoreOpen, setSearchOpen } = useMobileNav();
  const isHiddenOnScroll = useHideOnScroll({ enabled: isCompact });
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { parts: searchResults, isLoading: isSearching } = usePartSearch({
    query: isCompact ? '' : query,
    company,
    pageSize: 6,
    singlePage: true,
  });

  const isLoginPage = location.pathname === '/login';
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
            <span className="hidden lg:inline font-heading text-sm font-extrabold uppercase tracking-wide text-primary">
              {branding.name}
            </span>
          </Link>
        </div>

        {/* Centro: busca fixa (desktop) */}
        <div className="flex-1 min-w-0">
          {!isLoginPage && (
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
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') goToSearch(query);
                  if (e.key === 'Escape') {
                    setShowResults(false);
                    e.currentTarget.blur();
                  }
                }}
                onFocus={() => query && setShowResults(true)}
                autoComplete="off"
              />
              <span className="kbd pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">/</span>

              {showResults && query.trim() && (
                <div className="absolute top-full inset-x-0 mt-1 flat-card shadow-lg overflow-hidden z-[100]">
                  <div className="section-label px-3 py-2 border-b bg-muted/30 flex items-center gap-2">
                    Resultados rápidos
                    {isSearching && <Loader2 className="h-3 w-3 animate-spin" />}
                  </div>
                  {!isSearching && searchResults.length === 0 && (
                    <p className="px-3 py-4 text-sm text-muted-foreground">Nenhuma peça encontrada.</p>
                  )}
                  {searchResults.map(part => (
                    <div
                      key={part.id}
                      className="px-3 py-2.5 hover:bg-primary/5 cursor-pointer border-b last:border-0 flex items-center justify-between gap-3"
                      onClick={() => goToSearch(part.codigo)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-sm text-primary">{part.codigo}</div>
                        <div className="text-xs text-muted-foreground line-clamp-1">{part.name || part.descricao}</div>
                      </div>
                      <AddPartPopover part={part} company={company} />
                    </div>
                  ))}
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-center text-xs font-semibold text-muted-foreground bg-muted/30 hover:bg-muted/60"
                    onClick={() => goToSearch(query)}
                  >
                    Enter para ver todos os resultados
                  </button>
                </div>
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
