/** Nome de arquivo seguro a partir do título. */
export const exportFileName = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

export type ExportKind = 'pdf' | 'jpg';

/** Limites seguros de canvas no celular (o iOS para em ~16,7 milhões de pixels). */
const MAX_PIXELS = 15_000_000;
const MAX_SIDE = 16_000;

const fitScale = (width: number, height: number, max: number) =>
  Math.min(max, Math.sqrt(MAX_PIXELS / (width * height)), MAX_SIDE / width, MAX_SIDE / height);

const toJpeg = (canvas: HTMLCanvasElement) => {
  const image = canvas.toDataURL('image/jpeg', 0.92);
  if (!image.startsWith('data:image/jpeg')) throw new Error('A imagem ficou grande demais para este aparelho.');
  return image;
};

const downloadJpg = (image: string, name: string) => {
  const a = document.createElement('a');
  a.href = image;
  a.download = `${name}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

/** Junta as imagens uma embaixo da outra. */
const stack = (pages: HTMLCanvasElement[]) => {
  const width = Math.max(...pages.map(p => p.width));
  const height = pages.reduce((sum, p) => sum + p.height, 0);
  const k = fitScale(width, height, 1);
  const out = document.createElement('canvas');
  out.width = Math.floor(width * k);
  out.height = Math.floor(height * k);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  let y = 0;
  for (const p of pages) {
    ctx.drawImage(p, 0, y, p.width * k, p.height * k);
    y += p.height * k;
  }
  return out;
};

/**
 * Exporta uma ou mais páginas: PDF A4 paisagem (uma folha por página) ou um JPG com todas empilhadas.
 * `renderPage` monta a página no layout fixo de exportação e devolve o elemento a capturar.
 */
export const exportPages = (kind: ExportKind, title: string, count: number, renderPage: (index: number) => Promise<HTMLElement>) =>
  withFontFix(() => render(kind, title, count, renderPage));

async function withFontFix(run: () => Promise<void>) {
  const fix = document.createElement('style');
  fix.textContent = FONT_METRICS_FIX;
  document.head.appendChild(fix);
  try {
    await run();
  } finally {
    fix.remove();
  }
}

/**
 * O html2canvas mede a linha de base do texto com um <img> num div oculto no body. O `img { display: block }`
 * do Tailwind tira a imagem da linha e o texto sai desenhado mais para baixo (letras fora do centro).
 */
const FONT_METRICS_FIX = 'body > div[style*="visibility: hidden"] > img { display: inline !important; }';

async function render(kind: ExportKind, title: string, count: number, renderPage: (index: number) => Promise<HTMLElement>) {
  const { default: html2canvas } = await import('html2canvas');
  const name = exportFileName(title);
  // No JPG as páginas dividem a mesma imagem, então o limite vale para a soma
  const share = kind === 'jpg' ? count : 1;
  const capture = async (i: number) => {
    const el = await renderPage(i);
    return html2canvas(el, { scale: fitScale(el.offsetWidth, el.offsetHeight * share, 2), backgroundColor: '#ffffff', useCORS: true });
  };

  if (kind === 'jpg') {
    const pages: HTMLCanvasElement[] = [];
    for (let i = 0; i < count; i++) pages.push(await capture(i));
    downloadJpg(toJpeg(count === 1 ? pages[0] : stack(pages)), name);
    return;
  }

  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  for (let i = 0; i < count; i++) {
    const canvas = await capture(i);
    if (i > 0) doc.addPage('a4', 'landscape');
    const ratio = Math.min((pageW - margin * 2) / canvas.width, (pageH - margin * 2) / canvas.height);
    const w = canvas.width * ratio;
    doc.addImage(toJpeg(canvas), 'JPEG', (pageW - w) / 2, margin, w, canvas.height * ratio);
    // Libera a memória antes da próxima página
    canvas.width = 0;
  }
  doc.save(`${name}.pdf`);
}

interface Shot {
  image: string;
  /** Altura em mm, com a largura útil da página. */
  h: number;
}

export interface PackedPdfSource {
  /** Nº de blocos (meses). */
  count: number;
  /** Monta o bloco fora da tela. Todos os blocos e cabeçalhos devem ter a mesma largura. */
  renderBlock: (index: number) => Promise<HTMLElement>;
  /** Variante do cabeçalho de uma página com estes blocos (ex.: com ou sem a legenda da 6x1). */
  headerKey: (indices: number[]) => string;
  renderHeader: (key: string) => Promise<HTMLElement>;
}

/**
 * PDF A4 paisagem com vários blocos por página: o cabeçalho uma vez no topo e os blocos empilhados
 * enquanto couberem inteiros. Todos ocupam a largura útil, então o texto tem o mesmo tamanho em todas as páginas.
 */
export const exportPackedPdf = (title: string, source: PackedPdfSource) => withFontFix(() => renderPacked(title, source));

async function renderPacked(title: string, { count, renderBlock, headerKey, renderHeader }: PackedPdfSource) {
  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  const gap = 4;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;

  // Guarda só o JPEG de cada captura e libera o canvas na hora
  const shoot = async (el: HTMLElement): Promise<Shot> => {
    const canvas = await html2canvas(el, { scale: fitScale(el.offsetWidth, el.offsetHeight, 2), backgroundColor: '#ffffff', useCORS: true });
    const shot = { image: toJpeg(canvas), h: (canvas.height * usableW) / canvas.width };
    canvas.width = 0;
    return shot;
  };

  const blocks: Shot[] = [];
  for (let i = 0; i < count; i++) blocks.push(await shoot(await renderBlock(i)));
  const headers = new Map<string, Shot>();
  const header = async (indices: number[]) => {
    const key = headerKey(indices);
    if (!headers.has(key)) headers.set(key, await shoot(await renderHeader(key)));
    return headers.get(key)!;
  };
  const height = (head: Shot, indices: number[]) => head.h + indices.reduce((sum, i) => sum + gap + blocks[i].h, 0);

  let next = 0;
  while (next < count) {
    const page = [next++];
    while (next < count && height(await header([...page, next]), [...page, next]) <= usableH) page.push(next++);
    const head = await header(page);
    // Um bloco sozinho maior que a página é reduzido para caber, centralizado
    const k = Math.min(1, usableH / height(head, page));
    const w = usableW * k;
    const x = (pageW - w) / 2;
    if (page[0] > 0) doc.addPage('a4', 'landscape');
    let y = margin;
    for (const shot of [head, ...page.map(i => blocks[i])]) {
      doc.addImage(shot.image, 'JPEG', x, y, w, shot.h * k);
      y += (shot.h + gap) * k;
    }
  }
  doc.save(`${exportFileName(title)}.pdf`);
}

/** Captura o elemento (já montado no layout fixo de exportação) e baixa como PDF (A4 paisagem) ou JPG. */
export const exportSchedule = (el: HTMLElement, kind: ExportKind, title: string) => exportPages(kind, title, 1, async () => el);
