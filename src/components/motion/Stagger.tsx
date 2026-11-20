import React from "react";
import { cn } from "@/lib/utils";
import { useAnimateOnce } from "@/hooks/use-animate-once";

interface StaggerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Só anima no primeiro carregamento (itens que chegam depois entram sem cascata). */
  once?: boolean;
  /** Anima só a opacidade (para filhos cujo transform é controlado, ex.: @dnd-kit). */
  fadeOnly?: boolean;
}

/** Contêiner cujos filhos diretos entram em cascata (fade + 6px para cima). */
const Stagger = React.forwardRef<HTMLDivElement, StaggerProps>(
  ({ once = false, fadeOnly = false, className, ...props }, ref) => {
    const animating = useAnimateOnce(true);
    const active = !once || animating;
    return (
      <div
        ref={ref}
        className={cn(active && (fadeOnly ? "stagger-fade" : "stagger"), className)}
        {...props}
      />
    );
  },
);
Stagger.displayName = "Stagger";

export default Stagger;
