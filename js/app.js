import * as store from './store.js';
import * as gist from './gist.js';
import { exportPDF } from './pdf.js';
import { uuid, esc, money, fmtTime, fmtDate, today, calcTotal, num } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const state = { tab: 'registrar', editEntry: null, editClient: null, month: today().slice(0, 7), client: '' };

/* ---------- helpers ---------- */
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2500);
}
const icons = () => window.lucide?.createIcons();
const D = () => store.get();
const setSync = txt => { $('#syncStatus').textContent = txt; };

/* ---------- sync ---------- */
let syncTimer;
store.onChange(() => {
  if (!gist.isConfigured()) return;
  setSync('● pendente');
  clearTimeout(syncTimer);
  syncTimer = setTimeout(pushNow, 2000);
});
async function pushNow(manual) {
  if (!navigator.onLine) return setSync('○ offline');
  try { setSync('↻ sincronizando…'); await gist.push(D()); setSync('✓ sincronizado'); if (manual) toast('Enviado ao Gist'); }
  catch (e) { setSync('⚠ erro sync'); toast(e.message); }
}
async function pullNow(force) {
  try {
    setSync('↻ baixando…');
    const remote = await gist.pull();
    if (!remote) { setSync('✓ Gist vazio'); return pushNow(); }
    if (force || (remote.lastUpdated || '') > D().lastUpdated) {
      store.replace(remote); render(); toast('Dados atualizados do Gist');
    } else if ((remote.lastUpdated || '') < D().lastUpdated) { return pushNow(); }
    setSync('✓ sincronizado');
  } catch (e) { setSync('⚠ erro sync'); toast(e.message); }
}

/* ---------- views ---------- */
function viewRegistrar() {
  const d = D(), e = state.editEntry ? d.entries.find(x => x.id === state.editEntry) : null;
  const v = e || { date: today(), hours: '', minutes: '', client: '', city: '', description: '', hourlyRate: d.settings.defaultRate };
  return `
  <form class="card" id="entryForm" autocomplete="off">
    <h2>${e ? 'Editar registro' : 'Novo registro'}</h2>
    <label>Data</label><input type="date" name="date" value="${v.date}" required>
    <label>Cliente</label>
    <input name="client" list="clientList" value="${esc(v.client)}" placeholder="Nome do cliente" required>
    <datalist id="clientList">${d.clients.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist>
    <div class="row">
      <div><label>Horas</label><input type="number" inputmode="numeric" name="hours" min="0" max="24" value="${v.hours}" placeholder="0"></div>
      <div><label>Minutos</label><input type="number" inputmode="numeric" name="minutes" min="0" max="59" value="${v.minutes}" placeholder="0"></div>
    </div>
    <div class="row">
      <div><label>Cidade</label><input name="city" value="${esc(v.city)}"></div>
      <div><label>Valor/hora (R$)</label><input type="text" inputmode="decimal" name="hourlyRate" value="${v.hourlyRate}"></div>
    </div>
    <label>Descrição do serviço</label><textarea name="description">${esc(v.description)}</textarea>
    <div class="total" id="liveTotal">${money(e ? e.totalValue : 0)}</div>
    <button class="btn" type="submit"><i data-lucide="check"></i>${e ? 'Salvar alterações' : 'Registrar'}</button>
    ${e ? '<button class="btn sec" type="button" data-act="cancelEntry">Cancelar</button>' : ''}
  </form>`;
}

function filtered() {
  return D().entries
    .filter(e => (!state.month || e.date.startsWith(state.month)) && (!state.client || e.client === state.client))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

function viewHistorico() {
  const d = D(), list = filtered();
  const mins = list.reduce((s, e) => s + e.hours * 60 + e.minutes, 0);
  const total = list.reduce((s, e) => s + e.totalValue, 0);
  const names = [...new Set([...d.clients.map(c => c.name), ...d.entries.map(e => e.client)])].sort();
  return `
  <div class="card">
    <div class="row">
      <div><label>Mês</label><input type="month" id="fMonth" value="${state.month}"></div>
      <div><label>Cliente</label><select id="fClient"><option value="">Todos</option>
        ${names.map(n => `<option ${n === state.client ? 'selected' : ''} value="${esc(n)}">${esc(n)}</option>`).join('')}</select></div>
    </div>
    <div class="summary" style="margin-top:14px">
      <div><small>Tempo</small><b>${fmtTime(Math.floor(mins / 60), mins % 60)}</b></div>
      <div><small>Total</small><b>${money(total)}</b></div>
    </div>
    <button class="btn" data-act="pdf" ${list.length ? '' : 'disabled'}><i data-lucide="file-down"></i>Gerar PDF</button>
  </div>
  <div class="card">
    ${list.length ? list.map(e => `
      <div class="item">
        <div style="min-width:0"><div class="t">${esc(e.client)}</div>
          <div class="s">${fmtDate(e.date)}${e.city ? ' · ' + esc(e.city) : ''}</div>
          ${e.description ? `<div class="s">${esc(e.description)}</div>` : ''}</div>
        <div class="v"><b>${money(e.totalValue)}</b><div class="s">${fmtTime(e.hours, e.minutes)}</div>
          <div class="actions">
            <button class="icon" data-act="editEntry" data-id="${e.id}" aria-label="Editar"><i data-lucide="pencil"></i></button>
            <button class="icon" data-act="delEntry" data-id="${e.id}" aria-label="Excluir"><i data-lucide="trash-2"></i></button>
          </div></div>
      </div>`).join('') : '<div class="empty">Nenhum registro no período.</div>'}
  </div>`;
}

function viewClientes() {
  const d = D(), c = state.editClient ? d.clients.find(x => x.id === state.editClient) : null;
  const v = c || { name: '', hourlyRate: d.settings.defaultRate, defaultCity: '' };
  return `
  <form class="card" id="clientForm" autocomplete="off">
    <h2>${c ? 'Editar cliente' : 'Novo cliente'}</h2>
    <label>Nome</label><input name="name" value="${esc(v.name)}" required>
    <div class="row">
      <div><label>Valor/hora (R$)</label><input name="hourlyRate" inputmode="decimal" value="${v.hourlyRate}"></div>
      <div><label>Cidade padrão</label><input name="defaultCity" value="${esc(v.defaultCity || '')}"></div>
    </div>
    <button class="btn" type="submit"><i data-lucide="save"></i>${c ? 'Salvar' : 'Adicionar'}</button>
    ${c ? '<button class="btn sec" type="button" data-act="cancelClient">Cancelar</button>' : ''}
  </form>
  <div class="card">
    ${d.clients.length ? d.clients.map(c => `
      <div class="item"><div><div class="t">${esc(c.name)}</div><div class="s">${money(c.hourlyRate)}/h${c.defaultCity ? ' · ' + esc(c.defaultCity) : ''}</div></div>
        <div class="actions">
          <button class="icon" data-act="editClient" data-id="${c.id}"><i data-lucide="pencil"></i></button>
          <button class="icon" data-act="delClient" data-id="${c.id}"><i data-lucide="trash-2"></i></button>
        </div></div>`).join('') : '<div class="empty">Nenhum cliente cadastrado.</div>'}
  </div>`;
}

function viewAjustes() {
  const cfg = gist.getConfig();
  return `
  <form class="card" id="settingsForm">
    <h2>Geral</h2>
    <label>Valor/hora padrão (R$)</label><input name="defaultRate" inputmode="decimal" value="${D().settings.defaultRate}">
    <button class="btn" type="submit"><i data-lucide="save"></i>Salvar</button>
  </form>
  <form class="card" id="gistForm" autocomplete="off">
    <h2>Sincronização (GitHub Gist)</h2>
    <label>Token (permissão "gist")</label><input type="password" name="token" value="${esc(cfg.token || '')}" placeholder="ghp_…">
    <label>Gist ID (vazio = criar automaticamente)</label><input name="gistId" value="${esc(cfg.gistId || '')}">
    <div class="hint">Arquivo: horas-data.json. O token fica apenas neste dispositivo.</div>
    <button class="btn" type="submit"><i data-lucide="link"></i>Salvar e sincronizar</button>
    <div class="row"><button class="btn sec" type="button" data-act="push"><i data-lucide="upload"></i>Enviar</button>
    <button class="btn sec" type="button" data-act="pull"><i data-lucide="download"></i>Baixar</button></div>
  </form>
  <div class="card">
    <h2>Backup</h2>
    <div class="row"><button class="btn sec" data-act="exportJson"><i data-lucide="file-json"></i>Exportar</button>
    <button class="btn sec" data-act="importJson"><i data-lucide="file-up"></i>Importar</button></div>
    <input type="file" id="importFile" accept="application/json" hidden>
  </div>`;
}

const views = { registrar: viewRegistrar, historico: viewHistorico, clientes: viewClientes, ajustes: viewAjustes };

function render() {
  view.innerHTML = views[state.tab]();
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  icons();
  if (state.tab === 'registrar') updateTotal();
}

function go(tab) { state.tab = tab; render(); window.scrollTo(0, 0); }

/* ---------- eventos ---------- */
function updateTotal() {
  const f = $('#entryForm'); if (!f) return;
  $('#liveTotal').textContent = money(calcTotal(f.hours.value, f.minutes.value, num(f.hourlyRate.value)));
}

document.querySelector('.tabbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b) { state.editEntry = state.editClient = null; go(b.dataset.tab); }
});

view.addEventListener('input', e => {
  const f = e.target.form;
  if (f?.id === 'entryForm') {
    if (e.target.name === 'client') {
      const c = D().clients.find(c => c.name === e.target.value);
      if (c) { f.hourlyRate.value = c.hourlyRate; if (c.defaultCity && !f.city.value) f.city.value = c.defaultCity; }
    }
    updateTotal();
  }
});

view.addEventListener('change', e => {
  if (e.target.id === 'fMonth') { state.month = e.target.value; render(); }
  if (e.target.id === 'fClient') { state.client = e.target.value; render(); }
  if (e.target.id === 'importFile') importFile(e.target.files[0]);
});

view.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, d = D();
  if (f.id === 'entryForm') {
    const hours = Math.max(0, parseInt(f.hours.value) || 0);
    let minutes = Math.min(59, Math.max(0, parseInt(f.minutes.value) || 0));
    if (!hours && !minutes) return toast('Informe o tempo trabalhado');
    const rate = num(f.hourlyRate.value);
    const data = { date: f.date.value, hours, minutes, client: f.client.value.trim(), city: f.city.value.trim(),
      description: f.description.value.trim(), hourlyRate: rate, totalValue: calcTotal(hours, minutes, rate) };
    const wasEdit = !!state.editEntry;
    if (state.editEntry) { Object.assign(d.entries.find(x => x.id === state.editEntry), data); state.editEntry = null; }
    else d.entries.push({ id: uuid(), ...data, createdAt: new Date().toISOString() });
    store.save(); toast('Registro salvo');
    state.month = data.date.slice(0, 7);
    wasEdit ? go('historico') : render();
  }
  if (f.id === 'clientForm') {
    const c = { name: f.name.value.trim(), hourlyRate: num(f.hourlyRate.value), defaultCity: f.defaultCity.value.trim() };
    if (state.editClient) Object.assign(d.clients.find(x => x.id === state.editClient), c);
    else d.clients.push({ id: uuid(), ...c });
    state.editClient = null; store.save(); toast('Cliente salvo'); render();
  }
  if (f.id === 'settingsForm') { d.settings.defaultRate = num(f.defaultRate.value); store.save(); toast('Salvo'); }
  if (f.id === 'gistForm') {
    gist.setConfig({ token: f.token.value.trim(), gistId: f.gistId.value.trim() });
    pullNow().then(() => render());
  }
});

view.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const d = D(), id = b.dataset.id;
  switch (b.dataset.act) {
    case 'editEntry': state.editEntry = id; go('registrar'); break;
    case 'cancelEntry': state.editEntry = null; render(); break;
    case 'delEntry':
      if (confirm('Excluir este registro?')) { d.entries = d.entries.filter(x => x.id !== id); store.save(); render(); } break;
    case 'editClient': state.editClient = id; render(); window.scrollTo(0, 0); break;
    case 'cancelClient': state.editClient = null; render(); break;
    case 'delClient':
      if (confirm('Excluir cliente? (registros existentes são mantidos)')) { d.clients = d.clients.filter(x => x.id !== id); store.save(); render(); } break;
    case 'pdf':
      try {
        await exportPDF(filtered(), { client: state.client, period: state.month ? state.month.split('-').reverse().join('/') : '' });
      } catch (err) { toast(err.message); } break;
    case 'push': pushNow(true); break;
    case 'pull': if (confirm('Substituir dados locais pelos do Gist?')) pullNow(true); break;
    case 'exportJson': {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
      a.download = 'horas-data.json'; a.click(); break;
    }
    case 'importJson': $('#importFile').click(); break;
  }
});

async function importFile(file) {
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    if (!Array.isArray(j.entries)) throw 0;
    store.replace(j); store.save(); render(); toast('Importado');
  } catch { toast('Arquivo inválido'); }
}

/* ---------- init ---------- */
window.addEventListener('online', () => gist.isConfigured() && pullNow());
window.addEventListener('load', icons);
render();
if (gist.isConfigured() && gist.getConfig().gistId) pullNow();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
