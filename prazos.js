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
  $('#dueTitle').textContent = late ? `${late} atrasado${late > 1 ? 's' : ''}` : today ? `${today} para hoje` : 'Tudo em dia';
  $('#dueList').innerHTML = near.map(x => `<button type="button" class="due-item" data-open="${esc(x.id)}"><span><strong>${esc(x.clientName)}</strong><small>${esc(x.equipment)} · ${esc(x.status)}</small></span><b class="${isLate(x) ? 'late' : x.dueDate === localToday() ? 'pay-due' : ''}">${dueText(x)}</b></button>`).join('')
    || `<p class="data-text">Nada vencendo até daqui a ${DUE_AHEAD} dias.</p>`;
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
