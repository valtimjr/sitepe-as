/** Paleta dos horários e cor do texto com contraste automático. */

export const SHIFT_PALETTE = [
  { name: 'Azul', hex: '#2563eb' },
  { name: 'Verde', hex: '#16a34a' },
  { name: 'Vermelho', hex: '#dc2626' },
  { name: 'Laranja', hex: '#ea580c' },
  { name: 'Âmbar', hex: '#f59e0b' },
  { name: 'Amarelo', hex: '#facc15' },
  { name: 'Ciano', hex: '#0891b2' },
  { name: 'Roxo', hex: '#7c3aed' },
  { name: 'Rosa', hex: '#db2777' },
  { name: 'Marrom', hex: '#92400e' },
  { name: 'Cinza', hex: '#6b7280' },
  { name: 'Preto', hex: '#111827' },
] as const satisfies ReadonlyArray<{ name: string; hex: `#${string}` }>;

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** Luminância relativa (WCAG) de `#rrggbb`. */
export const luminance = (hex: string) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return 0;
  const [r, g, b] = m.slice(1).map(x => channel(parseInt(x, 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Preto ou branco, o que tiver mais contraste com o fundo. */
export const textOn = (hex: string): '#000000' | '#ffffff' => {
  const l = luminance(hex);
  return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#000000' : '#ffffff';
};
