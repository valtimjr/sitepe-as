import { useEffect, useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface NavIndicatorProps<K extends string> {
  /** Botão de destino (null = sem botão ativo: o destaque some com fade). */
  targetKey: K | null;
  getButton: (key: K) => HTMLElement | null;
  orientation: 'vertical' | 'horizontal';
  /** Duração do deslize em ms. */
  duration: number;
  /** Destaque escondido por fora (painel aberto): só atualiza a posição, sem animar. */
  hidden?: boolean;
  testId?: string;
}

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IN_OUT = 'cubic-bezier(0.4, 0, 0.2, 1)';
const FADE_MS = 150;
/** Quanto a barrinha estica, no máximo (1 + 0,6 = 1,6×). */
const STRETCH = 0.6;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const measure = (btn: HTMLElement, vertical: boolean) => ({
  pos: vertical ? btn.offsetTop : btn.offsetLeft,
  size: vertical ? btn.offsetHeight : btn.offsetWidth,
});

const translate = (pos: number, vertical: boolean) => (vertical ? `translateY(${pos}px)` : `translateX(${pos}px)`);

/** Posição que está na tela agora (inclusive no meio de uma animação). */
const currentPos = (el: HTMLElement, vertical: boolean) => {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none') return 0;
  const m = new DOMMatrixReadOnly(t);
  return vertical ? m.m42 : m.m41;
};

/** Posiciona e dimensiona sem animação. */
const place = (el: HTMLElement, btn: HTMLElement, vertical: boolean) => {
  const { pos, size } = measure(btn, vertical);
  if (vertical) el.style.height = `${size}px`;
  else el.style.width = `${size}px`;
  el.style.transform = translate(pos, vertical);
  return { pos, size };
};

/** Fundo azul-claro + barrinha azul do botão ativo, compartilhados entre todos os botões. */
function NavIndicator<K extends string>({ targetKey, getButton, orientation, duration, hidden, testId }: NavIndicatorProps<K>) {
  const vertical = orientation === 'vertical';
  const wrapperRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  /** undefined = ainda não posicionado (primeira renderização). */
  const shownRef = useRef<K | null | undefined>(undefined);
  const moveRef = useRef<Animation | null>(null);
  const stretchRef = useRef<Animation | null>(null);
  const fadeRef = useRef<Animation | null>(null);
  const getButtonRef = useRef(getButton);
  getButtonRef.current = getButton;

  useLayoutEffect(() => {
    const el = wrapperRef.current;
    const bar = barRef.current;
    if (!el || !bar) return;
    const prevKey = shownRef.current;
    if (prevKey === targetKey) return;
    const first = prevKey === undefined;

    const fadeTo = (opacity: number, from?: number) => {
      const start = from ?? Number(getComputedStyle(el).opacity);
      fadeRef.current?.cancel();
      el.style.opacity = String(opacity);
      fadeRef.current = el.animate([{ opacity: start }, { opacity }], { duration: FADE_MS, easing: 'ease-out' });
    };

    if (targetKey === null) {
      shownRef.current = null;
      if (first) el.style.opacity = '0';
      else fadeTo(0);
      return;
    }

    const btn = getButton(targetKey);
    if (!btn) return;
    shownRef.current = targetKey;

    // Interrupção: a nova animação parte de onde o destaque está na tela
    const fromPos = currentPos(el, vertical);
    moveRef.current?.cancel();
    stretchRef.current?.cancel();
    const { pos, size } = place(el, btn, vertical);

    if (first) {
      el.style.opacity = '1';
      return;
    }
    // Reaparece no lugar certo, sem deslizar do nada
    if (prevKey === null) {
      fadeTo(1);
      return;
    }
    if (hidden) return;
    if (prefersReducedMotion()) {
      fadeTo(1, 0);
      return;
    }

    const d = pos - fromPos;
    if (Math.abs(d) < 0.5) return;
    moveRef.current = el.animate([{ transform: translate(fromPos, vertical) }, { transform: translate(pos, vertical) }], {
      duration,
      easing: EASE_OUT,
    });
    // A barrinha estica como um rastro: presa na borda dianteira, cresce para trás
    const axis = vertical ? 'scaleY' : 'scaleX';
    const peak = 1 + Math.min(Math.abs(d) / size, 1) * STRETCH;
    bar.style.transformOrigin = vertical ? (d > 0 ? 'bottom' : 'top') : d > 0 ? 'right' : 'left';
    stretchRef.current = bar.animate(
      [{ transform: `${axis}(1)` }, { transform: `${axis}(${peak})`, offset: 0.35 }, { transform: `${axis}(1)` }],
      { duration, easing: EASE_IN_OUT },
    );
  }, [targetKey, getButton, vertical, duration, hidden]);

  // Tela girou ou mudou de tamanho: reposiciona e redimensiona sem animação
  useEffect(() => {
    const el = wrapperRef.current;
    // A lista (o pai direto é um <li> com display: contents). Também cobre a barra que estava
    // escondida por CSS (display: none) e passa a aparecer quando a janela muda de tamanho.
    const parent = el?.closest('ul');
    if (!el || !parent) return;
    let lastW = parent.offsetWidth;
    let lastH = parent.offsetHeight;
    const ro = new ResizeObserver(() => {
      if (parent.offsetWidth === lastW && parent.offsetHeight === lastH) return;
      lastW = parent.offsetWidth;
      lastH = parent.offsetHeight;
      const key = shownRef.current;
      const btn = key ? getButtonRef.current(key) : null;
      if (!btn) return;
      moveRef.current?.cancel();
      stretchRef.current?.cancel();
      place(el, btn, vertical);
    });
    ro.observe(parent);
    return () => ro.disconnect();
  }, [vertical]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      data-testid={testId}
      className={cn('nav-indicator pointer-events-none absolute -z-10', vertical ? 'inset-x-1 top-0' : 'left-0 top-0 h-16')}
    >
      <div className="nav-indicator-surface relative h-full w-full bg-primary/10">
        <span
          ref={barRef}
          className={cn('nav-indicator-bar absolute bg-primary', vertical ? 'inset-y-0 left-0 w-1' : 'inset-x-0 top-0 h-0.5')}
        />
      </div>
    </div>
  );
}

export default NavIndicator;
