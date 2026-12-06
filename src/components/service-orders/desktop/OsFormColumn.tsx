import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface OsFormColumnProps {
  open: boolean;
  children: React.ReactNode;
}

const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

const useReducedMotion = () => {
  const [reduced, setReduced] = useState(() => window.matchMedia(REDUCED_QUERY).matches);
  useEffect(() => {
    const mql = window.matchMedia(REDUCED_QUERY);
    const onChange = () => setReduced(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return reduced;
};

/**
 * Coluna do formulário que entra no layout e empurra a lista.
 * A largura vai de 0 a 380px; o conteúdo desliza com fade e fica sticky abaixo do cabeçalho do app.
 * Com "reduzir movimento", a largura não anima e só a opacidade muda.
 */
const OsFormColumn: React.FC<OsFormColumnProps> = ({ open, children }) => {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(open);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // Um quadro com largura 0 antes de crescer, para a transição acontecer
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setShown(true));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    setShown(false);
    const el = wrapperRef.current;
    const done = () => setMounted(false);
    const onEnd = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === 'width') done();
    };
    el?.addEventListener('transitionend', onEnd);
    const safety = setTimeout(done, 300);
    return () => {
      el?.removeEventListener('transitionend', onEnd);
      clearTimeout(safety);
    };
  }, [open]);

  if (!mounted) return null;

  // Sem movimento: a coluna fica com a largura toda até desmontar; só o conteúdo faz fade
  const wide = shown || reduced;

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'shrink-0 self-stretch overflow-x-clip transition-[width,margin] duration-[250ms] motion-reduce:transition-none',
        EASE,
        wide ? 'w-[380px] ml-6' : 'w-0 ml-0',
      )}
      data-testid="os-form-column"
      data-state={shown ? 'open' : 'closed'}
    >
      <div
        className={cn(
          'sticky top-[calc(4rem+1rem)] flex w-[380px] max-h-[calc(100dvh-5rem-1rem)] flex-col flat-card',
          'transition-[transform,opacity] duration-[250ms] motion-reduce:transform-none motion-reduce:transition-opacity motion-reduce:duration-150',
          EASE,
          shown ? 'translate-x-0 opacity-100' : 'translate-x-10 opacity-0',
        )}
        data-testid="os-form-panel"
      >
        {children}
      </div>
    </div>
  );
};

export default OsFormColumn;
