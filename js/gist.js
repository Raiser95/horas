const CFG = 'horas-gist';
const FILE = 'horas-data.json';
const API = 'https://api.github.com/gists';

export const getConfig = () => { try { return JSON.parse(localStorage.getItem(CFG)) || {}; } catch { return {}; } };
export const setConfig = c => localStorage.setItem(CFG, JSON.stringify(c));
export const isConfigured = () => !!getConfig().token;

const headers = t => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${t}`,
  'Content-Type': 'application/json'
});

async function check(res) {
  if (!res.ok) {
    const msg = res.status === 401 ? 'Token inválido' : res.status === 404 ? 'Gist não encontrado' : `Erro GitHub (${res.status})`;
    throw new Error(msg);
  }
  return res.json();
}

/** Baixa os dados do Gist. Retorna objeto ou null se vazio. */
export async function pull() {
  const { token, gistId } = getConfig();
  if (!token || !gistId) throw new Error('Configure token e Gist ID');
  const g = await check(await fetch(`${API}/${gistId}`, { headers: headers(token), cache: 'no-store' }));
  const f = g.files?.[FILE];
  if (!f) return null;
  const text = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
  return JSON.parse(text);
}

/** Envia os dados; cria o Gist (privado) se ainda não houver ID. */
export async function push(data) {
  const cfg = getConfig();
  if (!cfg.token) throw new Error('Configure o token');
  const body = { files: { [FILE]: { content: JSON.stringify(data, null, 2) } } };
  if (cfg.gistId) {
    await check(await fetch(`${API}/${cfg.gistId}`, { method: 'PATCH', headers: headers(cfg.token), body: JSON.stringify(body) }));
  } else {
    const g = await check(await fetch(API, {
      method: 'POST', headers: headers(cfg.token),
      body: JSON.stringify({ description: 'HORAS - dados', public: false, ...body })
    }));
    setConfig({ ...cfg, gistId: g.id });
  }
}
