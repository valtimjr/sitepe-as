import * as React from 'react';
import { cn } from '@/lib/utils';

const DURATION_MS = 250;
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'; // ease-out-expo (tailwind.config.ts)
const MIN_DELTA_PX = 2;

interface AnimatedHeightProps {
  children: React.ReactNode;
  /** Classes da div interna (a que envolve o conteúdo). */
  className?: string;
}

/**
 * Anima a altura quando o conteúdo cresce ou encolhe. A div de dentro é medida;
 * a de fora vai da altura antiga para a nova e depois volta para `auto`.
 * Ignora a primeira medição, a rotação da tela e "menos movimento".
 */
const AnimatedHeight: React.FC<AnimatedHeightProps> = ({ children, className }) => {
  const outerRef = React.useRef<HTMLDivElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner || typeof ResizeObserver === 'undefined') return;

    // Só o eixo vertical com `clip`: mantém margens negativas (-mx-6) e o `sticky` do rodapé.
    const supportsClip = typeof CSS !== 'undefined' && CSS.supports?.('overflow', 'clip');
    const setClip = (on: boolean) => {
      if (supportsClip) outer.style.overflowY = on ? 'clip' : '';
      else outer.style.overflow = on ? 'hidden' : '';
    };
    let prevHeight: number | null = null;
    let prevWidth: number | null = null;
    let fallback: number | undefined;

    const finish = () => {
      window.clearTimeout(fallback);
      outer.style.height = '';
      setClip(false);
      outer.style.transition = '';
      delete outer.dataset.animating;
    };

    const onEnd = (e: TransitionEvent) => {
      if (e.target === outer && e.propertyName === 'height') finish();
    };

    const observer = new ResizeObserver(() => {
      const height = inner.offsetHeight;
      // Largura da janela (rotação), não do conteúdo: a barra de rolagem some/aparece ao trocar o conteúdo.
      const width = window.innerWidth;
      const lastHeight = prevHeight;
      const lastWidth = prevWidth;
      prevHeight = height;
      prevWidth = width;

      const animating = outer.dataset.animating === 'true';
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (lastHeight === null || width !== lastWidth || reduce) {
        if (animating) finish();
        return;
      }
      if (Math.abs(height - lastHeight) < MIN_DELTA_PX) return;

      // No meio de uma animação, parte da altura visível atual.
      const from = animating ? outer.offsetHeight : lastHeight;
      if (Math.abs(height - from) < 1) {
        finish();
        return;
      }

      outer.style.transition = 'none';
      outer.style.height = `${from}px`;
      setClip(true);
      outer.dataset.animating = 'true';
      void outer.offsetHeight; // aplica a altura inicial antes da transição
      outer.style.transition = `height ${DURATION_MS}ms ${EASING}`;
      outer.style.height = `${height}px`;

      window.clearTimeout(fallback);
      fallback = window.setTimeout(finish, DURATION_MS + 100);
    });

    observer.observe(inner);
    outer.addEventListener('transitionend', onEnd);
    return () => {
      observer.disconnect();
      outer.removeEventListener('transitionend', onEnd);
      finish();
    };
  }, []);

  return (
    <div ref={outerRef} data-animated-height="">
      <div ref={innerRef} className={cn('flow-root', className)}>
        {children}
      </div>
    </div>
  );
};

export default AnimatedHeight;
