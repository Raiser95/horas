import * as store from './store.js';
import * as gist from './gist.js';
import { exportPDF } from './pdf.js';
import { sortAsc, periodInfo, whatsappText, copyText, sumMinutes, fmtMins } from './report.js';
import { uuid, esc, money, fmtTime, fmtDate, today, calcTotal, num } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const state = { tab: 'registrar', editEntry: null, editClient: null, mode: 'month', month: today().slice(0, 7), from: today().slice(0, 8) + '01', to: today(), client: '' };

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
const dayStr = off => {
  const d = new Date(); d.setDate(d.getDate() - off); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const maskTime = s => {
  const dg = String(s).replace(/\D/g, '').slice(-4);
  return dg ? dg.padStart(4, '0').replace(/^(\d{2})(\d{2})$/, '$1:$2') : '';
};
const parseTime = s => {
  const m = /^(\d{2}):(\d{2})$/.exec(s); if (!m) return null;
  const h = +m[1], mi = +m[2];
  return mi > 59 || h > 24 ? null : { h, mi };
};
const timeStr = mins => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

function recentClients() {
  const d = D(), names = [];
  [...d.entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).forEach(e => {
    if (e.client && !names.includes(e.client)) names.push(e.client);
  });
  d.clients.forEach(c => { if (!names.includes(c.name)) names.push(c.name); });
  return names.slice(0, 6);
}

function applyClient(f, name) {
  const d = D();
  const c = d.clients.find(x => x.name === name);
  const last = [...d.entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).find(e => e.client === name);
  f.client.value = name;
  const city = last?.city || c?.defaultCity;
  if (city) f.city.value = city;
  const rate = c ? c.hourlyRate : last?.hourlyRate;
  if (rate != null) f.hourlyRate.value = rate;
  updateForm();
}

function viewRegistrar() {
  const d = D(), e = state.editEntry ? d.entries.find(x => x.id === state.editEntry) : null;
  const v = e || { date: today(), hours: 0, minutes: 0, client: '', city: '', description: '', hourlyRate: d.settings.defaultRate };
  const time = e ? timeStr(e.hours * 60 + e.minutes) : '';
  const recents = e ? [] : recentClients();
  return `
  <form class="card" id="entryForm" autocomplete="off">
    <div class="timebox">
      <input class="time" type="text" inputmode="numeric" name="time" value="${time}" placeholder="00:00" maxlength="5" aria-label="Tempo HH:MM" autofocus>
      <div class="live" id="liveTotal">—</div>
    </div>
    <div class="chips center">
      <button type="button" class="chip" data-act="adj" data-v="-30">-30m</button>
      <button type="button" class="chip" data-act="adj" data-v="15">+15m</button>
      <button type="button" class="chip" data-act="adj" data-v="30">+30m</button>
      <button type="button" class="chip" data-act="adj" data-v="60">+1h</button>
      <button type="button" class="chip alt" data-act="preset" data-v="240">4h</button>
      <button type="button" class="chip alt" data-act="preset" data-v="480">8h</button>
    </div>
    <div class="rate">
      <span id="rateView"><b id="rateLabel"></b> <button type="button" class="link" data-act="editRate">Alterar</button></span>
      <input id="rateInput" type="text" inputmode="decimal" name="hourlyRate" value="${v.hourlyRate}" hidden>
    </div>

    <label>Data</label>
    <div class="datebar">
      <input type="date" name="date" value="${v.date}" required>
      <button type="button" class="chip" data-act="day" data-v="0" id="dToday">Hoje</button>
      <button type="button" class="chip" data-act="day" data-v="1" id="dYest">Ontem</button>
    </div>

    <label>Cliente</label>
    <input name="client" list="clientList" value="${esc(v.client)}" placeholder="Nome do cliente" required>
    <datalist id="clientList">${d.clients.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist>
    ${recents.length ? `<div class="chips">${recents.map(n => `<button type="button" class="chip" data-act="recent" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}

    <label>Cidade</label><input name="city" value="${esc(v.city)}" placeholder="Cidade">

    <label>O que foi feito</label>
    <textarea name="description" rows="2" placeholder="Descrição do serviço">${esc(v.description)}</textarea>

    <button class="btn save" id="saveBtn" type="submit"><i data-lucide="check"></i><span>Salvar Registro</span></button>
    ${e ? '<button class="btn sec" type="button" data-act="cancelEntry">Cancelar</button>' : ''}
  </form>`;
}

function updateForm() {
  const f = $('#entryForm'); if (!f) return;
  const t = parseTime(f.time.value), rate = num(f.hourlyRate.value);
  f.time.classList.toggle('invalid', !!f.time.value && !t);
  const total = t ? calcTotal(t.h, t.mi, rate) : 0;
  $('#liveTotal').textContent = t ? money(total) : '—';
  $('#rateLabel').textContent = money(rate) + '/h';
  $('#saveBtn span').textContent = t && (t.h || t.mi)
    ? `${state.editEntry ? 'Atualizar' : 'Salvar'} • ${fmtTime(t.h, t.mi)} (${money(total)})` : 'Salvar Registro';
  $('#dToday').classList.toggle('on', f.date.value === dayStr(0));
  $('#dYest').classList.toggle('on', f.date.value === dayStr(1));
  const ta = f.description; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 220) + 'px';
}

function filtered() {
  const inRange = e => state.mode === 'custom'
    ? (!state.from || e.date >= state.from) && (!state.to || e.date <= state.to)
    : (!state.month || e.date.startsWith(state.month));
  return sortAsc(D().entries.filter(e => inRange(e) && (!state.client || e.client === state.client)));
}

function reportMeta() {
  const p = periodInfo(state);
  return { name: (D().settings.userName || '').trim(), periodLabel: p.label, suffix: p.suffix, period: p.label, client: state.client };
}


function viewHistorico() {
  const d = D(), list = filtered();
  const mins = sumMinutes(list);
  const total = list.reduce((s, e) => s + e.totalValue, 0);
  const names = [...new Set([...d.clients.map(c => c.name), ...d.entries.map(e => e.client)])].sort();
  return `
  <div class="card">
    <div class="row">
      <div><label>Período</label><select id="fMode">
        <option value="month" ${state.mode === 'month' ? 'selected' : ''}>Mensal</option>
        <option value="custom" ${state.mode === 'custom' ? 'selected' : ''}>Personalizado</option></select></div>
      <div><label>Cliente</label><select id="fClient"><option value="">Todos</option>
        ${names.map(n => `<option ${n === state.client ? 'selected' : ''} value="${esc(n)}">${esc(n)}</option>`).join('')}</select></div>
    </div>
    ${state.mode === 'custom'
      ? `<div class="row"><div><label>De</label><input type="date" id="fFrom" value="${state.from}"></div>
         <div><label>Até</label><input type="date" id="fTo" value="${state.to}"></div></div>`
      : `<label>Mês</label><input type="month" id="fMonth" value="${state.month}">`}
    <label>Seu Nome</label>
    <input id="userName" value="${esc(d.settings.userName || '')}" placeholder="Aparece no PDF e no WhatsApp" autocomplete="name">
    <div class="summary" style="margin-top:14px">
      <div><small>Tempo</small><b>${fmtMins(mins)}</b></div>
      <div><small>Total</small><b>${money(total)}</b></div>
    </div>
    <button class="btn" data-act="wa" ${list.length ? '' : 'disabled'}><i data-lucide="copy"></i>Copiar para WhatsApp</button>
    <div class="row">
      <button class="btn sec" data-act="waOpen" ${list.length ? '' : 'disabled'}><i data-lucide="message-circle"></i>Abrir no WhatsApp</button>
      <button class="btn sec" data-act="pdf" ${list.length ? '' : 'disabled'}><i data-lucide="file-down"></i>Gerar PDF</button>
    </div>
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
  if (state.tab === 'registrar') updateForm();
}

function go(tab) { state.tab = tab; render(); window.scrollTo(0, 0); }

/* ---------- eventos ---------- */

document.querySelector('.tabbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b) { state.editEntry = state.editClient = null; go(b.dataset.tab); }
});

view.addEventListener('input', e => {
  if (e.target.id === 'userName') { D().settings.userName = e.target.value.trim(); store.save(); return; }
  const f = e.target.form;
  if (f?.id === 'entryForm') {
    if (e.target.name === 'time') e.target.value = maskTime(e.target.value);
    if (e.target.name === 'client') {
      const c = D().clients.find(c => c.name === e.target.value);
      if (c) { f.hourlyRate.value = c.hourlyRate; if (c.defaultCity && !f.city.value) f.city.value = c.defaultCity; }
    }
    updateForm();
  }
});

view.addEventListener('focusout', e => {
  if (e.target.name === 'time' && e.target.value) {
    const [h, m] = e.target.value.split(':').map(Number);
    if (m > 59) { e.target.value = `${String(h).padStart(2, '0')}:59`; updateForm(); }
  }
  if (e.target.id === 'rateInput') { $('#rateInput').hidden = true; $('#rateView').hidden = false; updateForm(); }
});

view.addEventListener('change', e => {
  if (e.target.id === 'fMonth') { state.month = e.target.value; render(); }
  if (e.target.id === 'fMode') { state.mode = e.target.value; render(); }
  if (e.target.id === 'fFrom') { state.from = e.target.value; render(); }
  if (e.target.id === 'fTo') { state.to = e.target.value; render(); }
  if (e.target.id === 'fClient') { state.client = e.target.value; render(); }
  if (e.target.id === 'importFile') importFile(e.target.files[0]);
});

view.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, d = D();
  if (f.id === 'entryForm') {
    const t = parseTime(f.time.value);
    if (!t) return toast('Tempo inválido (minutos 00–59)');
    const { h: hours, mi: minutes } = t;
    if (!hours && !minutes) return toast('Informe o tempo trabalhado');
    const rate = num(f.hourlyRate.value);
    const data = { date: f.date.value, hours, minutes, client: f.client.value.trim(), city: f.city.value.trim(),
      description: f.description.value.trim(), hourlyRate: rate, totalValue: calcTotal(hours, minutes, rate) };
    const wasEdit = !!state.editEntry;
    if (state.editEntry) { Object.assign(d.entries.find(x => x.id === state.editEntry), data); state.editEntry = null; }
    else d.entries.push({ id: uuid(), ...data, createdAt: new Date().toISOString() });
    store.save(); toast('Registro salvo!');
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
    case 'adj': case 'preset': {
      const f = $('#entryForm'), t = parseTime(f.time.value), cur = t ? t.h * 60 + t.mi : 0, v = +b.dataset.v;
      const next = b.dataset.act === 'preset' ? v : cur + v;
      f.time.value = timeStr(Math.min(24 * 60, Math.max(0, next))); updateForm(); break;
    }
    case 'day': { const f = $('#entryForm'); f.date.value = dayStr(+b.dataset.v); updateForm(); break; }
    case 'recent': applyClient($('#entryForm'), b.dataset.name); break;
    case 'editRate': {
      const i = $('#rateInput'); i.hidden = false; $('#rateView').hidden = true; i.focus(); i.select(); break;
    }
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
        await exportPDF(filtered(), reportMeta());
      } catch (err) { toast(err.message); } break;
    case 'wa': toast(await copyText(whatsappText(filtered(), reportMeta())) ? 'Copiado!' : 'Não foi possível copiar'); break;
    case 'waOpen': window.open('https://wa.me/?text=' + encodeURIComponent(whatsappText(filtered(), reportMeta())), '_blank'); break;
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
