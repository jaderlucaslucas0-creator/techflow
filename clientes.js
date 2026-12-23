// Clientes, montados a partir dos serviços: não há cadastro separado para manter.
// Mesmo nome com telefones diferentes fica separado, para não misturar duas pessoas.
const CLIENTS_SHOWN = 100;
const nameKey = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

function clientList() {
  const phones = new Map(), clients = new Map();
  state.services.forEach(x => {
    const name = nameKey(x.clientName), phone = waNumber(x.phone);
    if (!phones.has(name)) phones.set(name, new Set());
    if (phone) phones.get(name).add(phone);
  });
  // state.services vem do mais novo para o mais antigo: vale o dado mais recente.
  state.services.forEach(x => {
    const name = nameKey(x.clientName), known = phones.get(name);
    const key = `${name}|${waNumber(x.phone) || (known.size === 1 ? [...known][0] : '')}`;
    if (!clients.has(key)) clients.set(key, { key, name: x.clientName, phone: '', anydesk: '', services: [] });
    const c = clients.get(key);
    c.phone ||= formatPhone(x.phone);
    c.anydesk ||= anydeskId(x.anydesk);
    c.services.push(x);
  });
  return [...clients.values()];
}
function searchClients(text) {
  const q = nameKey(text), digits = text.replace(/\D/g, '');
  return clientList().filter(c => nameKey(c.name).includes(q) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits)));
}

function renderClients() {
  const open = new Set($$('#clientList details[open]').map(d => d.dataset.key));
  const found = searchClients($('#searchClient').value).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  $('#clientCount').textContent = found.length > CLIENTS_SHOWN ? `Mostrando ${CLIENTS_SHOWN} de ${found.length}. Pesquise para achar os outros.` : `${found.length} cliente(s)`;
  $('#clientList').innerHTML = found.slice(0, CLIENTS_SHOWN).map(c => {
    const due = total(c.services.filter(isDue)), paid = total(c.services.filter(isPaid));
    return `<details data-key="${esc(c.key)}"${open.has(c.key) ? ' open' : ''}><summary><span><strong>${esc(c.name)}</strong><small>${esc(c.phone || 'Sem telefone')} · ${c.services.length} serviço(s)</small></span>${due ? `<b class="pay-due">Deve ${money.format(due)}</b>` : ''}</summary>
      <p class="data-text">Já pagou ${money.format(paid)}${c.anydesk ? ` · AnyDesk ${esc(formatAnydesk(c.anydesk))}` : ''}</p>
      ${c.services.map(x => `<button type="button" class="due-item" data-open="${esc(x.id)}"><span><strong>${esc(x.serviceDescription)}</strong><small>${fmtDate(x.entryDate)} · ${esc(x.equipment)}${x.model ? ' ' + esc(x.model) : ''} · ${esc(x.status)}</small></span><b>${money.format(x.amount || 0)}</b></button>`).join('')}
      <div class="data-actions"><button type="button" class="primary-btn" data-client="${esc(c.key)}">Novo serviço</button>${c.phone ? `<a class="wa-btn" href="https://wa.me/${waNumber(c.phone)}" target="_blank" rel="noopener">${WA_ICON}WhatsApp</a>` : ''}</div></details>`;
  }).join('') || '<div class="empty-state"><h3>Nenhum cliente encontrado</h3><p>Os clientes aparecem aqui quando você registra um serviço.</p></div>';
}

document.addEventListener('DOMContentLoaded', () => {
  const name = $('#clientName'), box = $('#clientSuggest');
  const hide = () => { box.hidden = true; box.innerHTML = ''; };
  const fill = key => {
    const c = clientList().find(c => c.key === key);
    if (!c) return;
    name.value = c.name;
    $('#phone').value = c.phone;
    $('#anydesk').value = formatAnydesk(c.anydesk);
    ['#phone', '#anydesk'].forEach(s => $(s).dispatchEvent(new Event('input', { bubbles: true })));
    hide();
  };
  // Sugestões enquanto digita o nome de um serviço novo.
  name.addEventListener('input', () => {
    const found = $('#serviceId').value || name.value.trim().length < 2 ? [] : searchClients(name.value).slice(0, 5);
    box.hidden = !found.length;
    box.innerHTML = found.map(c => `<button type="button" data-client="${esc(c.key)}"><strong>${esc(c.name)}</strong><small>${esc(c.phone || 'Sem telefone')} · ${c.services.length} serviço(s)</small></button>`).join('');
  });
  box.onclick = e => { const b = e.target.closest('[data-client]'); if (b) fill(b.dataset.client); };
  document.addEventListener('click', e => { if (!e.target.closest('#clientSuggest, #clientName')) hide(); });
  name.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  $('#serviceForm').addEventListener('reset', hide);

  $('#searchClient').addEventListener('input', renderClients);
  $('#clientList').addEventListener('click', e => {
    const key = e.target.dataset.client;
    if (key === undefined) return;
    resetForm();
    fill(key);
    go('new-service');
  });
});
