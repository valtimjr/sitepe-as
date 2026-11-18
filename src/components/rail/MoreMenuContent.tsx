import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronRight,
  Clock,
  Database,
  Download,
  FileChartLine,
  LogIn,
  LogOut,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { useSession } from '@/components/SessionContextProvider';
import { useCompany } from '@/context/CompanyContext';
import { useMobileNav } from '@/context/MobileNavContext';
import { getMenuStructure } from '@/services/customListService';
import { supabase } from '@/integrations/supabase/client';
import { MenuItem } from '@/types/supabase';
import { showError, showSuccess } from '@/utils/toast';
import { tap } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import MobileListBrowser, { isVisibleMenuItem } from '@/components/mobile/MobileListBrowser';

interface MoreMenuContentProps {
  onClose: () => void;
  onLogin: () => void;
  /** Celular: as listas do menu também aparecem no "Mais". */
  showLists?: boolean;
  /** Painel da barra lateral: linhas descem em cascata. */
  stagger?: boolean;
}

const rowClass =
  'flex items-center gap-3 w-full px-4 py-3.5 text-sm font-medium text-left hover:bg-muted/60 active:bg-muted/80 transition-colors';

type CascadeProps = { className?: string; style?: React.CSSProperties };

const MoreLink: React.FC<
  { to: string; icon: LucideIcon; label: string; external?: boolean; onNavigate: () => void } & CascadeProps
> = ({ to, icon: Icon, label, external, onNavigate, className, style }) => {
  const content = (
    <>
      <span className="flex h-9 w-9 items-center justify-center rounded-none bg-primary/10 text-primary shrink-0">
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex-1 truncate">{label}</span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" />
    </>
  );

  if (external) {
    return (
      <a href={to} target="_blank" rel="noopener noreferrer" className={cn(rowClass, className)} style={style} onClick={onNavigate}>
        {content}
      </a>
    );
  }
  return (
    <Link to={to} className={cn(rowClass, className)} style={style} onClick={onNavigate}>
      {content}
    </Link>
  );
};

/** Ferramentas, listas (opcional) e conta do menu "Mais". */
const MoreMenuContent: React.FC<MoreMenuContentProps> = ({ onClose, onLogin, showLists = false, stagger = false }) => {
  const { session, profile, checkPageAccess } = useSession();
  const { company } = useCompany();
  const { moreBackHandlerRef } = useMobileNav();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [path, setPath] = useState<MenuItem[]>([]);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const { canInstall, promptInstall } = useInstallPrompt();

  useEffect(() => {
    if (!showLists) return;
    getMenuStructure(company).then(setMenuItems).catch(() => {});
  }, [showLists, company]);

  useEffect(() => {
    if (path.length === 0) {
      moreBackHandlerRef.current = null;
      return;
    }
    moreBackHandlerRef.current = () => {
      setDirection('back');
      setPath(prev => prev.slice(0, -1));
      return true;
    };
    return () => {
      moreBackHandlerRef.current = null;
    };
  }, [path.length, moreBackHandlerRef]);

  const handlePathChange = (next: MenuItem[], dir: 'forward' | 'back') => {
    setDirection(dir);
    setPath(next);
  };

  const handleInstall = async () => {
    tap();
    onClose();
    await promptInstall();
  };

  const handleLogout = async () => {
    onClose();
    const { error } = await supabase.auth.signOut();
    if (error) showError(`Erro ao desconectar: ${error.message}`);
    else {
      showSuccess('Você foi desconectado com sucesso!');
      const protectedPrefixes = ['/admin', '/time-tracking', '/menu-manager', '/settings', '/manage-tags'];
      if (protectedPrefixes.some(prefix => location.pathname.includes(prefix))) navigate(`/${company}`);
    }
  };

  const isAdmin = profile?.role === 'admin' || profile?.role === 'moderator';

  const toolLinks = [
    ...(checkPageAccess('/time-tracking') ? [{ to: `/${company}/time-tracking`, label: 'Apontamento de Horas', icon: Clock }] : []),
    ...(isAdmin ? [{ to: `/${company}/admin-report`, label: 'Relatório Geral', icon: FileChartLine }] : []),
    ...(checkPageAccess('/admin') ? [{ to: `/${company}/admin`, label: 'Gerenciador de Banco de Dados', icon: Database }] : []),
  ];

  const visibleMenu = showLists ? menuItems.filter(isVisibleMenuItem) : [];
  const isInCategory = path.length > 0;

  // Posição de cada linha na cascata
  let order = 0;
  const cascade = (): CascadeProps =>
    stagger ? { className: 'rail-cascade', style: { '--i': order++ } as React.CSSProperties } : {};

  const tools = (
    <div className="divide-y divide-border/60">
      {toolLinks.map(link => (
        <MoreLink key={link.to} {...link} onNavigate={onClose} {...cascade()} />
      ))}
      <MoreLink
        to="https://escala.eletricarpm.com.br"
        icon={CalendarDays}
        label="Escala Anual"
        external
        onNavigate={onClose}
        {...cascade()}
      />
    </div>
  );

  const installRow = canInstall ? cascade() : null;
  const settingsRow = session ? cascade() : null;
  const accountRow = cascade();

  const account = (
    <div className="mt-2 border-t divide-y divide-border/60">
      {installRow && (
        <button
          type="button"
          className={cn(rowClass, installRow.className)}
          style={installRow.style}
          onClick={handleInstall}
          data-testid="install-app-button"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-none bg-emerald-500/10 text-emerald-600 shrink-0">
            <Download className="h-4 w-4" />
          </span>
          <span className="flex-1">
            Instalar app
            <span className="block text-xs font-normal text-muted-foreground">Adicionar o AutoBoard à tela inicial</span>
          </span>
        </button>
      )}
      {settingsRow && (
        <MoreLink to={`/${company}/settings`} icon={Settings} label="Configurações" onNavigate={onClose} {...settingsRow} />
      )}
      {session ? (
        <button
          type="button"
          className={cn(rowClass, 'text-destructive', accountRow.className)}
          style={accountRow.style}
          onClick={handleLogout}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-none bg-destructive/10 shrink-0">
            <LogOut className="h-4 w-4" />
          </span>
          Sair
        </button>
      ) : (
        <button
          type="button"
          className={cn(rowClass, accountRow.className)}
          style={accountRow.style}
          onClick={() => {
            tap();
            onClose();
            onLogin();
          }}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-none bg-primary text-primary-foreground shrink-0">
            <LogIn className="h-4 w-4" />
          </span>
          Entrar na conta
        </button>
      )}
    </div>
  );

  return (
    <div style={stagger ? ({ '--n': order } as React.CSSProperties) : undefined}>
      {!isInCategory && tools}

      {visibleMenu.length > 0 && (
        <div className={isInCategory ? '' : 'mt-2 border-t'}>
          <MobileListBrowser
            items={visibleMenu}
            company={company}
            path={path}
            direction={direction}
            onPathChange={handlePathChange}
            onNavigate={onClose}
          />
        </div>
      )}

      {!isInCategory && account}
    </div>
  );
};

export default MoreMenuContent;
