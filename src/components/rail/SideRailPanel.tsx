import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FolderTree, MoreHorizontal, X, type LucideIcon } from 'lucide-react';
import { useSession } from '@/components/SessionContextProvider';
import type { RailPanel } from '@/context/MobileNavContext';
import CatalogRailContent from '@/components/rail/CatalogRailContent';
import MoreMenuContent from '@/components/rail/MoreMenuContent';

export type RailPhase = 'closed' | 'opening' | 'open' | 'closing';

interface SideRailPanelProps {
  /** Painel pedido (null = fechar com a animação reversa). */
  panel: RailPanel;
  onClose: () => void;
  onLogin: () => void;
  onPhaseChange: (phase: RailPhase) => void;
  /** Botão da barra de onde o painel nasce (origem do FLIP e destino do foco ao fechar). */
  getAnchor: (panel: Exclude<RailPanel, null>) => HTMLElement | null;
}

const PANELS: Record<Exclude<RailPanel, null>, { title: string; icon: LucideIcon }> = {
  catalog: { title: 'Catálogo', icon: FolderTree },
  more: { title: 'Mais opções', icon: MoreHorizontal },
};

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';
const PANEL_ID = 'side-rail-panel';
const TITLE_ID = 'side-rail-panel-title';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Anima `el` saindo da posição/tamanho de `source` (FLIP); `reverse` faz o caminho de volta. */
const flip = (el: HTMLElement, source: Element, mode: 'uniform' | 'stretch', reverse: boolean) => {
  el.getAnimations().forEach(a => a.cancel());
  const last = el.getBoundingClientRect();
  const first = source.getBoundingClientRect();
  if (!last.width || !last.height || !first.width || !first.height) return;

  const sy = first.height / last.height;
  const sx = mode === 'stretch' ? first.width / last.width : sy;
  const dx = mode === 'stretch' ? first.left - last.left : first.left + first.width / 2 - (last.left + (last.width * sx) / 2);
  const dy = first.top - last.top;
  const from = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;

  const startOpacity = mode === 'stretch' ? 1 : 0;
  const frames: Keyframe[] = reverse
    ? [
        { transform: 'none', opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.7 },
        { transform: from, opacity: startOpacity, offset: 1 },
      ]
    : [
        { transform: from, opacity: startOpacity, offset: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: 'none', opacity: 1, offset: 1 },
      ];
  el.style.transformOrigin = 'top left';
  el.animate(frames, {
    duration: 300,
    delay: reverse ? 0 : 80,
    easing: reverse ? EASE_IN : EASE_OUT,
    fill: reverse ? 'forwards' : 'backwards',
  });
};

/** Painel não modal que se expande a partir da barra lateral do computador. */
const SideRailPanel: React.FC<SideRailPanelProps> = ({ panel, onClose, onLogin, onPhaseChange, getAnchor }) => {
  const { session, profile } = useSession();
  const [shown, setShown] = useState<RailPanel>(null);
  const [phase, setPhase] = useState<RailPhase>('closed');
  const [cascadeBase, setCascadeBase] = useState('300ms');
  const phaseRef = useRef(phase);
  const shownRef = useRef(shown);
  const prevRef = useRef<{ phase: RailPhase; shown: RailPanel }>({ phase: 'closed', shown: null });
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  phaseRef.current = phase;
  shownRef.current = shown;

  // Pedido de abrir/trocar/fechar → fase da animação
  useLayoutEffect(() => {
    const current = phaseRef.current;
    const isOpen = current === 'opening' || current === 'open';
    if (panel) {
      const isSwitch = isOpen && shownRef.current !== null && shownRef.current !== panel;
      setCascadeBase(isSwitch ? '120ms' : '300ms');
      setShown(panel);
      if (!isOpen) setPhase('opening');
    } else if (current !== 'closed') {
      setPhase('closing');
    }
  }, [panel]);

  useLayoutEffect(() => {
    onPhaseChange(phase);
  }, [phase, onPhaseChange]);

  useEffect(() => {
    const reduced = prefersReducedMotion();
    if (phase === 'opening') {
      const t = window.setTimeout(() => setPhase('open'), reduced ? 150 : 520);
      return () => window.clearTimeout(t);
    }
    if (phase === 'closing') {
      const t = window.setTimeout(() => {
        setPhase('closed');
        setShown(null);
      }, reduced ? 150 : 400);
      return () => window.clearTimeout(t);
    }
  }, [phase]);

  // FLIP: o botão da barra vira o título (e volta a ser o botão ao fechar)
  useLayoutEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { phase, shown };
    if (!shown || phase === 'closed') return;

    const anchor = getAnchor(shown);
    const opened = phase === 'opening' && prev.phase !== 'opening';
    const switched = (phase === 'opening' || phase === 'open') && prev.shown !== null && prev.shown !== shown;
    const closing = phase === 'closing' && prev.phase !== 'closing';

    if (closing) {
      const active = document.activeElement;
      if (anchor && (!active || active === document.body || rootRef.current?.contains(active))) {
        anchor.focus({ preventScroll: true });
      }
    }

    if (!anchor || prefersReducedMotion() || !(opened || switched || closing)) return;
    const label = anchor.querySelector('[data-rail-label]');
    const icon = anchor.querySelector('[data-rail-icon]');
    if (titleRef.current && label) flip(titleRef.current, label, 'uniform', closing);
    if (iconRef.current && icon) flip(iconRef.current, icon, 'uniform', closing);
    if (bandRef.current) flip(bandRef.current, anchor, 'stretch', closing);
  }, [phase, shown, getAnchor]);

  // Foco no primeiro item quando a abertura termina (se o usuário não foi para outro lugar)
  useEffect(() => {
    if (phase !== 'open') return;
    const active = document.activeElement;
    const nav = rootRef.current?.closest('nav');
    if (active && active !== document.body && !nav?.contains(active)) return;
    if (rootRef.current?.contains(active)) return;
    const first = contentRef.current?.querySelector<HTMLElement>('a[href], button:not([disabled])');
    (first ?? closeButtonRef.current)?.focus({ preventScroll: true });
  }, [phase, shown]);

  // Esc fecha (exceto quando outro diálogo da página está aberto)
  useEffect(() => {
    if (phase !== 'opening' && phase !== 'open') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"][data-state="open"]:not([data-rail-panel]), [role="alertdialog"][data-state="open"]')) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phase, onClose]);

  if (!shown || phase === 'closed') return null;

  const { title, icon: Icon } = PANELS[shown];
  const subtitle =
    shown === 'more' ? (session ? `Conectado como ${profile?.first_name || 'Usuário'}` : 'Você está navegando como visitante') : null;

  return (
    <div
      ref={rootRef}
      id={PANEL_ID}
      role="dialog"
      aria-modal="false"
      aria-labelledby={TITLE_ID}
      data-rail-panel=""
      data-state={phase}
      data-panel={shown}
      data-testid="side-rail-panel"
      className="absolute inset-y-0 left-0 z-40 flex w-[360px] flex-col"
      style={{ pointerEvents: phase === 'closing' ? 'none' : undefined }}
    >
      <div className="rail-panel-bg absolute inset-0 border-r bg-background shadow-xl" aria-hidden="true" />

      <div className="relative shrink-0 px-4 pb-3 pt-4">
        <div ref={bandRef} className="absolute inset-0 border-b bg-background" aria-hidden="true" />
        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-expanded="true"
            aria-controls={PANEL_ID}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            data-testid="side-rail-panel-title-button"
          >
            <span ref={iconRef} className="flex h-6 w-6 shrink-0 items-center justify-center text-primary">
              <Icon className="h-5 w-5 stroke-[2.25]" />
            </span>
            <span
              id={TITLE_ID}
              className="min-w-0 truncate font-heading text-lg font-bold leading-tight text-primary"
              data-testid="side-rail-panel-title"
            >
              <span ref={titleRef} className="inline-block">
                {title}
              </span>
            </span>
          </button>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="rail-cascade flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground"
            style={{ '--i': 0 } as React.CSSProperties}
            data-testid="side-rail-panel-close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {subtitle && (
          <p
            className="rail-cascade relative mt-1 truncate pl-[2.125rem] text-sm text-muted-foreground"
            style={{ '--i': 0 } as React.CSSProperties}
          >
            {subtitle}
          </p>
        )}
      </div>

      <div
        key={shown}
        ref={contentRef}
        className="relative min-h-0 flex-1 animate-in fade-in duration-200"
        style={{ '--cascade-base': cascadeBase } as React.CSSProperties}
      >
        {shown === 'catalog' ? (
          <CatalogRailContent onClose={onClose} />
        ) : (
          <div className="h-full overflow-y-auto overflow-x-hidden overscroll-contain pb-4">
            <MoreMenuContent stagger onClose={onClose} onLogin={onLogin} />
          </div>
        )}
      </div>
    </div>
  );
};

export default SideRailPanel;
