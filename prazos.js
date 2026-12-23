// Prazo prometido ao cliente. Só vale para serviços ainda não concluídos.
const DUE_AHEAD = 3; // dias seguintes que aparecem na tela inicial
const inDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const isLate = x => !isDone(x) && !!x.dueDate && x.dueDate < localToday();
function dueText(x) {
  if (isDone(x) || !x.dueDate) return '';
  const days = Math.round((new Date(x.dueDate + 'T12:00:00') - new Date(localToday() + 'T12:00:00')) / 86400000);
  if (days < 0) return `Atrasado há ${-days} dia${days < -1 ? 's' : ''}`;
  return days === 0 ? 'Vence hoje' : days === 1 ? 'Vence amanhã' : `Vence em ${days} dias`;
}
const dueNote = x => dueText(x) && x.dueDate <= localToday() ? `<div class="sub ${isLate(x) ? 'late' : 'pay-due'}">${dueText(x)}</div>` : '';

function renderDeadlines() {
  const open = state.services.filter(x => !isDone(x)), limit = inDays(DUE_AHEAD);
  const near = open.filter(x => x.dueDate && x.dueDate <= limit).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const late = near.filter(isLate).length, today = near.filter(x => x.dueDate === localToday()).length, none = open.filter(x => !x.dueDate).length;
  // Concluídos sem valor dos últimos 30 dias (um serviço de graça antigo não fica cobrando para sempre).
  const unpriced = state.services.filter(x => noValue(x) && x.entryDate >= inDays(-30)), owing = state.services.filter(x => isDue(x) && !noValue(x));
  $('#dueTitle').textContent = late ? `${late} atrasado${late > 1 ? 's' : ''}` : today ? `${today} para hoje` : unpriced.length ? `${unpriced.length} sem valor` : 'Tudo em dia';
  const row = (x, note, color) => `<button type="button" class="due-item" data-open="${esc(x.id)}"><span><strong>${esc(x.clientName)}</strong><small>${esc(x.equipment)} · ${esc(x.status)}</small></span><b class="${color}">${note}</b></button>`;
  const link = (filter, title, info, value) => `<button type="button" class="due-item" data-filter="${filter}"><span><strong>${title}</strong><small>${info}</small></span><b>${value}</b></button>`;
  $('#dueList').innerHTML = near.map(x => row(x, dueText(x), isLate(x) ? 'late' : x.dueDate === localToday() ? 'pay-due' : '')).join('');
  $('#todoList').innerHTML = unpriced.slice(0, 3).map(x => row(x, 'Falta o valor', 'pay-due')).join('')
    + (unpriced.length > 3 ? link('novalue', 'Outros sem valor', `Mais ${unpriced.length - 3} serviço(s)`, 'Ver →') : '')
    + (owing.length ? link('due', 'Clientes devendo', `${owing.length} serviço(s)`, `${money.format(total(owing))} →`) : '')
    || (near.length ? '' : '<p class="data-text">Nada pendente por aqui.</p>');
  $('#dueNone').textContent = none ? `${none} serviço(s) em aberto sem prazo marcado.` : '';
}

document.addEventListener('DOMContentLoaded', () => {
  document.addEventListener('click', e => {
    const id = e.target.closest('[data-open]')?.dataset.open;
    if (id) openModal(id);
  });
  // O dia pode ter virado com o app em segundo plano.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderDeadlines(); renderServices(); } });
});
