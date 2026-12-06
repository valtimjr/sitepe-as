import { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Entrada suave de tela (fade + 8px para cima). Só reanima quando o caminho muda;
 * mudanças em ?query ou #hash não disparam a animação.
 */
const PageTransition = ({ children, className }: { children: ReactNode; className?: string }) => {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className={cn("page-enter", className)} data-testid="page-transition">
      {children}
    </div>
  );
};

export default PageTransition;
