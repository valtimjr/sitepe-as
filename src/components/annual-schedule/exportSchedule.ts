/** Nome de arquivo seguro a partir do título. */
export const exportFileName = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/** Captura o elemento (já montado no layout fixo de exportação) e baixa como PDF (A4 paisagem) ou JPG. */
export async function exportSchedule(el: HTMLElement, kind: 'pdf' | 'jpg', title: string) {
  const { default: html2canvas } = await import('html2canvas');
  const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
  const image = canvas.toDataURL('image/jpeg', 0.92);
  const name = exportFileName(title);

  if (kind === 'jpg') {
    const a = document.createElement('a');
    a.href = image;
    a.download = `${name}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  const ratio = Math.min((pageW - margin * 2) / canvas.width, (pageH - margin * 2) / canvas.height);
  const w = canvas.width * ratio;
  const h = canvas.height * ratio;
  doc.addImage(image, 'JPEG', (pageW - w) / 2, margin, w, h);
  doc.save(`${name}.pdf`);
}
