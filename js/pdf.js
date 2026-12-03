import { money, fmtTime, fmtDate } from './util.js';
import { sortAsc, slug } from './report.js';

export async function exportPDF(entries, { name, client, period, suffix }) {
  entries = sortAsc(entries);
  const jsPDF = window.jspdf?.jsPDF;
  if (!jsPDF) throw new Error('jsPDF indisponível (conecte-se à internet uma vez)');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  doc.setFontSize(20); doc.setFont('helvetica', 'bold');
  doc.text('HORAS', 40, 50);
  doc.setFontSize(11); doc.setFont('helvetica', 'normal'); doc.setTextColor(90);
  doc.text(name ? `Relatório de horas - ${name}` : 'Relatório de horas', 40, 68);
  doc.text(`Cliente: ${client || 'Todos'}   |   Período: ${period || 'Todos'}`, 40, 84);
  doc.setTextColor(0);

  const mins = entries.reduce((s, e) => s + e.hours * 60 + e.minutes, 0);
  const total = entries.reduce((s, e) => s + e.totalValue, 0);

  doc.autoTable({
    startY: 100,
    head: [['Data', 'Cliente', 'Cidade', 'Descrição', 'Tempo', 'R$/h', 'Total']],
    body: entries.map(e => [fmtDate(e.date), e.client, e.city || '', e.description || '',
      fmtTime(e.hours, e.minutes), money(e.hourlyRate), money(e.totalValue)]),
    foot: [['', '', '', 'TOTAL', fmtTime(Math.floor(mins / 60), mins % 60), '', money(total)]],
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [5, 150, 105] },
    footStyles: { fillColor: [230, 240, 236], textColor: 20, fontStyle: 'bold' },
    columnStyles: { 3: { cellWidth: 170 }, 6: { halign: 'right' }, 5: { halign: 'right' } },
    margin: { left: 40, right: 40 }
  });

  const fname = ['horas', slug(name), suffix].filter(Boolean).join('-') + '.pdf';
  const blob = doc.output('blob');
  const file = new File([blob], fname, { type: 'application/pdf' });
  // iOS/PWA: Share Sheet é o caminho mais confiável
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: fname }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
