import React, { useEffect, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { ListCover } from '@/types/listCover';
import { AUTOMOTIVE_PRESETS, COLOR_PRESETS, GRADIENT_PRESETS, pexelsThumb } from '@/lib/coverPresets';
import { isGradient } from '@/lib/gradient';
import { fetchDefaultCovers, fetchDefaultIcons, type DefaultCoverCategory } from '@/services/coverService';
import ColorPickerDialog from '@/components/list-icon/ColorPickerDialog';
import { thumbAspect, type ImageTabVariant, type PickedImage } from './types';

interface GalleryTabProps {
  variant?: ImageTabVariant;
  current?: ListCover | null;
  /** Valor (URL) atualmente escolhido, para marcar a miniatura. */
  currentValue?: string;
  /** Capas de cor/gradiente (só variante 'cover'). */
  onSelect?: (cover: ListCover) => void;
  onPick: (image: PickedImage) => void;
  /** Avisa quando o seletor de cor (diálogo por cima) abre ou fecha. */
  onNestedDialogChange?: (open: boolean) => void;
}

// Cache da sessão: evita buscar as imagens padrão toda vez que o seletor abre
const defaultsCache: Record<ImageTabVariant, DefaultCoverCategory[] | null> = { cover: null, icon: null };

const PRESET_VALUES = new Set([...COLOR_PRESETS, ...GRADIENT_PRESETS].map((p) => p.cover.value));

const Section: React.FC<{ title: string; dense?: boolean; children: React.ReactNode }> = ({ title, dense, children }) => (
  <section className="space-y-1.5">
    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
    <div className={cn('grid gap-1.5', dense ? 'grid-cols-4 sm:grid-cols-5' : 'grid-cols-3 sm:grid-cols-4')}>{children}</div>
  </section>
);

const Thumb: React.FC<{
  label: string;
  selected: boolean;
  onClick: () => void;
  style?: React.CSSProperties;
  img?: string;
  testId?: string;
  className?: string;
  aspect?: string;
  children?: React.ReactNode;
}> = ({ label, selected, onClick, style, img, testId, className, aspect = 'aspect-video', children }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    aria-pressed={selected}
    data-testid={testId}
    className={cn(
      'relative w-full overflow-hidden rounded-none border border-border bg-muted transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      aspect,
      selected && 'ring-2 ring-primary ring-offset-1 ring-offset-background',
      className,
    )}
    style={style}
  >
    {img && <img src={img} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />}
    {children}
    {selected && (
      <span className="absolute right-1 top-1 bg-primary p-0.5 text-primary-foreground">
        <Check className="h-3 w-3" />
      </span>
    )}
  </button>
);

const GalleryTab: React.FC<GalleryTabProps> = ({
  variant = 'cover',
  current,
  currentValue,
  onSelect,
  onPick,
  onNestedDialogChange,
}) => {
  const isIcon = variant === 'icon';
  const aspect = thumbAspect(variant);
  const [categories, setCategories] = useState<DefaultCoverCategory[] | null>(defaultsCache[variant]);
  const [picker, setPicker] = useState<'solid' | 'gradient' | null>(null);

  useEffect(() => {
    if (defaultsCache[variant]) return;
    let cancelled = false;
    (variant === 'icon' ? fetchDefaultIcons() : fetchDefaultCovers())
      .then((cats) => {
        defaultsCache[variant] = cats;
        if (!cancelled) setCategories(cats);
      })
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [variant]);

  const isSelected = (value: string) => (currentValue ?? current?.value) === value;

  const customColor = current?.kind === 'color' && !PRESET_VALUES.has(current.value) ? current.value : undefined;
  const customGradient = current?.kind === 'gradient' && !PRESET_VALUES.has(current.value) ? current.value : undefined;

  const openPicker = (tab: 'solid' | 'gradient' | null) => {
    setPicker(tab);
    onNestedDialogChange?.(tab !== null);
  };

  const applyCustom = (value: string) => {
    if (!value || value === 'transparent') return;
    onSelect?.({ kind: isGradient(value) ? 'gradient' : 'color', source: 'gallery', value });
  };

  const customThumb = (tab: 'solid' | 'gradient', value: string | undefined, testId: string) => (
    <Thumb
      label="Personalizar"
      selected={!!value}
      onClick={() => openPicker(tab)}
      style={value ? { background: value } : undefined}
      testId={testId}
      className={cn(!value && 'border-dashed border-muted-foreground/50 bg-background')}
    >
      {!value && (
        <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[10px] text-muted-foreground">
          <Palette className="h-4 w-4" />
          Personalizar
        </span>
      )}
    </Thumb>
  );

  return (
    <div className="space-y-4" data-testid={isIcon ? 'icon-image-gallery' : 'cover-gallery'}>
      {!isIcon && (
        <>
          <Section title="Cores">
            {COLOR_PRESETS.map((p) => (
              <Thumb
                key={p.cover.value}
                label={p.label}
                selected={isSelected(p.cover.value)}
                onClick={() => onSelect?.(p.cover)}
                style={{ background: p.cover.value }}
                testId="cover-preset-color"
              />
            ))}
            {customThumb('solid', customColor, 'cover-custom-color')}
          </Section>
          <Section title="Gradientes">
            {GRADIENT_PRESETS.map((p) => (
              <Thumb
                key={p.cover.value}
                label={p.label}
                selected={isSelected(p.cover.value)}
                onClick={() => onSelect?.(p.cover)}
                style={{ background: p.cover.value }}
                testId="cover-preset-gradient"
              />
            ))}
            {customThumb('gradient', customGradient, 'cover-custom-gradient')}
          </Section>
        </>
      )}

      {categories === null ? (
        <section className="space-y-1.5">
          <Skeleton className="h-3 w-24 rounded-none" />
          <div className={cn('grid gap-1.5', isIcon ? 'grid-cols-4 sm:grid-cols-5' : 'grid-cols-3 sm:grid-cols-4')}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className={cn(aspect, 'w-full rounded-none')} />
            ))}
          </div>
        </section>
      ) : categories.length > 0 ? (
        categories.map((cat) => (
          <Section key={cat.name} title={cat.name} dense={isIcon}>
            {cat.images.map((img) => (
              <Thumb
                key={img.url}
                label={img.name}
                img={img.url}
                aspect={aspect}
                selected={isSelected(img.url)}
                onClick={() => onPick({ origin: 'default', value: img.url })}
                testId={isIcon ? 'icon-image-default' : 'cover-preset-default'}
              />
            ))}
          </Section>
        ))
      ) : isIcon ? (
        <p className="py-6 text-center text-sm text-muted-foreground" data-testid="icon-image-gallery-empty">
          Nenhuma imagem padrão disponível.
        </p>
      ) : (
        <Section title="Coleção automotiva">
          {AUTOMOTIVE_PRESETS.map((p) => (
            <Thumb
              key={p.cover.value}
              label={p.label}
              img={pexelsThumb(p.cover.value)}
              selected={isSelected(p.cover.value)}
              onClick={() => onSelect?.(p.cover)}
              testId="cover-preset-automotive"
            />
          ))}
        </Section>
      )}

      {!isIcon && <ColorPickerDialog
        open={picker !== null}
        onOpenChange={(open) => !open && openPicker(null)}
        value={picker === 'gradient' ? customGradient : picker === 'solid' ? customColor : undefined}
        onChange={applyCustom}
        title="Cor da capa"
        allowTransparent={false}
        initialTab={picker ?? 'solid'}
      />}
    </div>
  );
};

export default GalleryTab;
