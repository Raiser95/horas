const KEY = 'horas-data';
const listeners = new Set();

const empty = () => ({
  settings: { defaultRate: 40.0 },
  clients: [],
  entries: [],
  lastUpdated: new Date(0).toISOString()
});

export function normalize(d) {
  const base = empty();
  if (!d || typeof d !== 'object') return base;
  return {
    settings: { ...base.settings, ...(d.settings || {}) },
    clients: Array.isArray(d.clients) ? d.clients : [],
    entries: Array.isArray(d.entries) ? d.entries : [],
    lastUpdated: d.lastUpdated || base.lastUpdated
  };
}

let data;
try { data = normalize(JSON.parse(localStorage.getItem(KEY))); } catch { data = empty(); }

export const get = () => data;
export const onChange = fn => listeners.add(fn);

/** Salva localmente. silent=true não atualiza lastUpdated nem dispara sync (ex.: após baixar do Gist). */
export function save(silent = false) {
  if (!silent) data.lastUpdated = new Date().toISOString();
  localStorage.setItem(KEY, JSON.stringify(data));
  if (!silent) listeners.forEach(fn => fn(data));
}

export function replace(d) { data = normalize(d); save(true); }
