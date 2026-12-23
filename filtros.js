// Filtros da lista de serviços. No celular ficam recolhidos atrás de um botão, para a lista aparecer logo.
const FILTERS = ['#filterEquipment', '#filterStatus', '#filterPayment', '#filterStart', '#filterEnd'];
function renderFilters() {
  const active = FILTERS.filter(s => $(s).value).length;
  $('#filterToggle').textContent = active ? `Filtros (${active})` : 'Filtros';
  $('#filterClear').hidden = !active;
}
// Abre a lista só com um tipo de pagamento ('due', 'novalue'…).
function showServices(payment) {
  ['#searchService', ...FILTERS].forEach(s => { $(s).value = ''; });
  $('#filterPayment').value = payment;
  renderServices();
  go('services');
}

document.addEventListener('DOMContentLoaded', () => {
  const box = $('#moreFilters'), toggle = $('#filterToggle');
  toggle.onclick = () => toggle.setAttribute('aria-expanded', box.classList.toggle('open'));
  $('#filterClear').onclick = () => {
    FILTERS.forEach(s => { $(s).value = ''; });
    renderServices();
  };
  $('#filterPayment').addEventListener('input', renderServices);
  document.addEventListener('click', e => {
    const payment = e.target.closest('[data-filter]')?.dataset.filter;
    if (payment) showServices(payment);
  });
});
