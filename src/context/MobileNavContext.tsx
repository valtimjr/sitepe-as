import React, { createContext, useContext, useMemo, useRef, useState } from 'react';

/** Painel que se expande a partir da barra lateral do computador. */
export type RailPanel = 'catalog' | 'more' | null;

interface MobileNavContextValue {
  isMoreOpen: boolean;
  setMoreOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  railPanel: RailPanel;
  setRailPanel: (panel: RailPanel) => void;
  /** Handler opcional do "Mais" para o botão voltar; retorna true se tratou o evento. */
  moreBackHandlerRef: React.MutableRefObject<(() => boolean) | null>;
}

const MobileNavContext = createContext<MobileNavContextValue | null>(null);

/** Estado compartilhado do menu "Mais", da busca em tela cheia e do painel da barra lateral. */
export const MobileNavProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isMoreOpen, setMoreOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [railPanel, setRailPanel] = useState<RailPanel>(null);
  const moreBackHandlerRef = useRef<(() => boolean) | null>(null);
  const value = useMemo(
    () => ({ isMoreOpen, setMoreOpen, isSearchOpen, setSearchOpen, railPanel, setRailPanel, moreBackHandlerRef }),
    [isMoreOpen, isSearchOpen, railPanel],
  );
  return <MobileNavContext.Provider value={value}>{children}</MobileNavContext.Provider>;
};

export const useMobileNav = () => {
  const ctx = useContext(MobileNavContext);
  if (!ctx) throw new Error('useMobileNav deve ser usado dentro de MobileNavProvider');
  return ctx;
};
