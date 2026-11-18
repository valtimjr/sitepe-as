import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useCompany } from '@/context/CompanyContext';
import { getMenuStructure } from '@/services/customListService';
import { MenuItem } from '@/types/supabase';
import MobileListBrowser, { isVisibleMenuItem } from '@/components/mobile/MobileListBrowser';

interface CatalogRailContentProps {
  onClose: () => void;
}

/** Catálogo no painel da barra lateral: categorias em camadas e atalho para a página completa. */
const CatalogRailContent: React.FC<CatalogRailContentProps> = ({ onClose }) => {
  const { company } = useCompany();
  const [menuItems, setMenuItems] = useState<MenuItem[] | null>(null);
  const [path, setPath] = useState<MenuItem[]>([]);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');

  useEffect(() => {
    getMenuStructure(company)
      .then(setMenuItems)
      .catch(() => setMenuItems([]));
  }, [company]);

  const visibleMenu = (menuItems ?? []).filter(isVisibleMenuItem);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-2">
        {menuItems === null ? (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando categorias…
          </div>
        ) : visibleMenu.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Nenhuma lista no catálogo ainda.</p>
        ) : (
          <MobileListBrowser
            items={visibleMenu}
            company={company}
            path={path}
            direction={direction}
            onPathChange={(next, dir) => {
              setDirection(dir);
              setPath(next);
            }}
            onNavigate={onClose}
            stagger
          />
        )}
      </div>
      <Link
        to={`/${company}/custom-menu-view`}
        onClick={onClose}
        className="rail-cascade flex shrink-0 items-center justify-between border-t px-4 py-3.5 text-sm font-semibold text-primary hover:bg-primary/5 transition-colors"
        style={{ '--i': 0 } as React.CSSProperties}
        data-testid="rail-open-full-catalog"
      >
        Abrir catálogo completo
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
};

export default CatalogRailContent;
