import React from 'react';
import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepItem<K extends string> {
  key: K;
  label: string;
  icon: LucideIcon;
}

interface Props<K extends string> {
  steps: readonly StepItem<K>[];
  current: K;
  onChange: (key: K) => void;
}

/** Passos em colunas iguais: cabe em qualquer largura, sem rolagem lateral. */
const StepNav = <K extends string>({ steps, current, onChange }: Props<K>) => {
  const currentIndex = steps.findIndex(s => s.key === current);

  return (
    <nav aria-label="Passos" className="border-b">
      <ol className="grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => {
          const Icon = s.icon;
          const active = i === currentIndex;
          const done = i < currentIndex;
          return (
            <li key={s.key} className="min-w-0">
              <button
                type="button"
                onClick={() => onChange(s.key)}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex w-full min-w-0 flex-col items-center justify-center gap-1 border-b-2 px-1 py-2 text-xs transition-colors sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm',
                  'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
                  active ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
                data-testid={`tpl-step-${s.key}`}
              >
                {/* Ícone do passo em todas as larguras; vira ✓ quando o passo já ficou para trás */}
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center transition-colors',
                    active ? 'bg-primary text-primary-foreground' : done ? 'bg-primary/15 text-primary' : 'bg-muted',
                  )}
                  aria-hidden="true"
                >
                  {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <span className="max-w-full truncate">
                  <span className="hidden md:inline">{i + 1}. </span>
                  {s.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default StepNav;
