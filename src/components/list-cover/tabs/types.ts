export type ImageTabVariant = 'cover' | 'icon';

export type PickedImageOrigin = 'default' | 'pexels' | 'link' | 'upload-local' | 'upload-b2';

/** Imagem escolhida numa aba (Galeria/Upload/Link/Pexels). Cada consumidor monta sua capa ou ícone. */
export interface PickedImage {
  origin: PickedImageOrigin;
  value: string;
  credit?: { name: string; url: string };
}

/** Classe de proporção das miniaturas. */
export const thumbAspect = (variant: ImageTabVariant) => (variant === 'icon' ? 'aspect-square' : 'aspect-video');
