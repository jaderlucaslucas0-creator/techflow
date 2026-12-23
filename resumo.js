// Resumo do mês para o chefe: monta o texto, mostra para conferir e abre o WhatsApp dele (falta só tocar em enviar).
// O mês segue a data de entrada, como no relatório; quem deve aparece de todos os meses. O lucro não vai na mensagem.
const SUMMARY_DEBTORS = 15;
const plainMoney = value => money.format(value).replace(/\s/g, ' ');
const monthName = key => new Date(`${key}-01T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

function monthSummary(month) {
  const list = state.services.filter(x => x.entryDate.startsWith(month)), done = list.filter(isDone), unpriced = done.filter(noValue).length;
  const debts = {};
  state.services.filter(x => isDue(x) && !noValue(x)).forEach(x => {
    const debt = debts[`${x.clientName.trim().toLowerCase()}|${waNumber(x.phone)}`] ||= { name: x.clientName.trim(), value: 0 };
    debt.value += Number(x.amount);
  });
  const owing = Object.values(debts).sort((a, b) => b.value - a.value), rest = owing.slice(SUMMARY_DEBTORS);
  const sum = items => items.reduce((all, d) => all + d.value, 0);
  return [
    `Resumo de ${monthName(month)}`,
    `Serviços que entraram: ${list.length}`,
    `Concluídos: ${done.length}`,
    list.length > done.length && `Ainda em aberto: ${list.length - done.length}`,
    `Já recebido desses serviços: ${plainMoney(total(list.filter(isPaid)))}`,
    unpriced && `Concluídos sem valor: ${unpriced}`,
    '',
    owing.length ? `Clientes devendo (todos os meses): ${plainMoney(sum(owing))}` : 'Nenhum cliente devendo.',
    ...owing.slice(0, SUMMARY_DEBTORS).map(d => `- ${d.name}: ${plainMoney(d.value)}`),
    rest.length && `- Outros ${rest.length}: ${plainMoney(sum(rest))}`
  ].filter(line => line || line === '').join('\n');
}

let summaryText = ''; // último texto montado, para não apagar o que a pessoa mudou
function renderSummary(force) {
  if ($('#summaryBox').hidden) return;
  const text = $('#summaryText');
  if (force || text.value === summaryText) text.value = summaryText = monthSummary($('#summaryMonth').value);
  $('#summaryRedo').hidden = text.value === monthSummary($('#summaryMonth').value);
  $('#summarySend').hidden = !bossPhone();
  $('#summaryPhone').hidden = !!bossPhone();
  $('#summarySend').href = waUrl({ phone: bossPhone() }, text.value);
}

document.addEventListener('DOMContentLoaded', () => {
  const box = $('#summaryBox'), toggle = $('#summaryToggle'), month = $('#summaryMonth');
  $('#summarySend').insertAdjacentHTML('afterbegin', WA_ICON);
  toggle.onclick = () => {
    box.hidden = !box.hidden;
    toggle.setAttribute('aria-expanded', !box.hidden);
    if (box.hidden) return;
    const now = new Date();
    month.innerHTML = Array.from({ length: 12 }, (_, i) => isoDate(new Date(now.getFullYear(), now.getMonth() - i, 1)).slice(0, 7))
      .map(key => `<option value="${key}">${monthName(key)}</option>`).join('');
    renderSummary(true);
  };
  month.onchange = () => renderSummary(true);
  $('#summaryRedo').onclick = () => { renderSummary(true); $('#summaryText').focus(); };
  $('#summaryText').addEventListener('input', () => renderSummary());
  $('#summaryPhone').onclick = () => { go('settings'); $('#bossPhone').focus(); };
});
