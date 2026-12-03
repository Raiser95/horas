export const uuid = () =>
  (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
      }));

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const money = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtTime = (h, m) => `${h}h${String(m).padStart(2, '0')}`;
export const fmtDate = iso => iso.split('-').reverse().join('/');
export const today = () => {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
export const calcTotal = (h, m, rate) =>
  Math.round(((Number(h) || 0) + (Number(m) || 0) / 60) * (Number(rate) || 0) * 100) / 100;
export const num = v => Number(String(v).replace(',', '.')) || 0;
