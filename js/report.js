import { money, fmtTime, fmtDate } from './util.js';

/** Ordem cronológica crescente; empate por createdAt crescente. */
export const sortAsc = list =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''));

export const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const sumMinutes = list => list.reduce((s, e) => s + e.hours * 60 + e.minutes, 0);
export const fmtMins = m => fmtTime(Math.floor(m / 60), m % 60);

/** Descreve o período: label legível + sufixo do arquivo. */
export function periodInfo({ mode, month, from, to }) {
  const dmy = iso => iso.split('-').reverse().join('-');
  if (mode === 'custom' && from && to) {
    return { label: `${fmtDate(from)} a ${fmtDate(to)}`, suffix: `${dmy(from)}-a-${dmy(to)}` };
  }
  if (mode === 'month' && month) {
    const [y, m] = month.split('-');
    return { label: `${m}/${y}`, suffix: `${m}-${y}` };
  }
  return { label: 'Todos os registros', suffix: 'todos' };
}

export function whatsappText(entries, { name, periodLabel }) {
  const list = sortAsc(entries);
  const years = new Set(list.map(e => e.date.slice(0, 4)));
  const dt = e => { const [y, m, d] = e.date.split('-'); return years.size > 1 ? `${d}/${m}/${y}` : `${d}/${m}`; };
  const lines = list.map(e => {
    const desc = (e.description || '').replace(/\s+/g, ' ').trim();
    return `• ${dt(e)} — ${fmtTime(e.hours, e.minutes)} | ${e.client}${e.city ? ` (${e.city})` : ''}${desc ? ` - ${desc}` : ''} | ${money(e.totalValue)}`;
  });
  const total = list.reduce((s, e) => s + e.totalValue, 0);
  return [
    `*RELATÓRIO DE HORAS${name ? ' - ' + name : ''}*`,
    `Período: ${periodLabel}`,
    '',
    ...lines,
    '',
    `*Total de horas:* ${fmtMins(sumMinutes(list))}`,
    `*Valor total:* ${money(total)}`
  ].join('\n');
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fallback */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { }
  ta.remove(); return ok;
}
