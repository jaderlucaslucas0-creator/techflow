// Relatório financeiro. O período usa a data de entrada: o app não registra o dia do pagamento.
const PERIODS = {
  today: d => [d, d],
  week: d => [new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7), d],
  month: d => [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0)],
  last: d => [new Date(d.getFullYear(), d.getMonth() - 1, 1), new Date(d.getFullYear(), d.getMonth(), 0)],
  year: d => [new Date(d.getFullYear(), 0, 1), new Date(d.getFullYear(), 11, 31)],
  all: () => ['', '']
};
const isoDate = d => d && d.toLocaleDateString('sv-SE');

function reportServices() {
  const client = $('#reportClient').value.trim().toLowerCase(), equipment = $('#reportEquipment').value, status = $('#reportStatus').value;
  const pay = $('#reportPayment').value, start = $('#reportStart').value, end = $('#reportEnd').value;
  return state.services.filter(x => (!client || x.clientName.toLowerCase().includes(client)) && (!equipment || x.equipment === equipment)
    && (!status || x.status === status) && (!pay || (pay === 'due' ? isDue(x) : isPaid(x)))
    && (!start || x.entryDate >= start) && (!end || x.entryDate <= end))
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAt - a.createdAt);
}
// Soma por grupo e desenha uma barra para cada um.
function reportBars(target, list, keyOf, labelOf = k => k, sort = (a, b) => b[1] - a[1]) {
  const groups = {};
  list.forEach(x => { const k = keyOf(x) || 'Não informado'; groups[k] = (groups[k] || 0) + Number(x.amount || 0); });
  const rows = Object.entries(groups).sort(sort), max = Math.max(...rows.map(r => r[1]), 0);
  $(target).innerHTML = rows.map(([k, v]) => `<div class="report-row"><span>${esc(labelOf(k))}</span><strong>${money.format(v)}</strong><div class="bar"><b style="width:${max ? Math.round(v / max * 100) : 0}%"></b></div></div>`).join('')
    || '<p class="data-text">Nenhum valor recebido neste período.</p>';
}

function renderReport() {
  const list = reportServices(), paid = list.filter(isPaid), start = $('#reportStart').value, end = $('#reportEnd').value;
  $('#reportCount').textContent = list.length;
  $('#reportRevenue').textContent = money.format(total(paid));
  $('#reportDue').textContent = money.format(total(list.filter(isDue)));
  $('#reportProfit').textContent = money.format(paid.reduce((sum, x) => sum + profit(x), 0));
  const noCost = paid.filter(x => !hasCost(x)).length;
  $('#reportNoCost').textContent = noCost ? `${noCost} sem custo anotado` : 'Recebido menos as peças';
  $('#reportAverage').textContent = money.format(paid.length ? total(paid) / paid.length : 0);

  reportBars('#reportMonths', paid, x => x.entryDate.slice(0, 7), k => /^\d{4}-\d{2}$/.test(k) ? `${k.slice(5)}/${k.slice(0, 4)}` : k, (a, b) => b[0].localeCompare(a[0]));
  reportBars('#reportMethods', paid, x => x.payment);
  reportBars('#reportTypes', paid, x => x.equipment);

  $('#reportTable').innerHTML = list.map(x => `<tr><td><strong>${esc(x.clientName)}</strong></td><td>${esc(x.equipment)}<div class="sub">${esc(x.model || '')}</div></td><td>${esc(x.serviceDescription)}</td><td><strong>${money.format(x.amount || 0)}</strong>${payNote(x)}</td><td>${fmtDate(x.entryDate)}</td><td>${badge(x.status)}</td></tr>`).join('');
  $('#emptyReport').style.display = list.length ? 'none' : 'block';

  const range = start && end ? (start === end ? fmtDate(start) : `${fmtDate(start)} a ${fmtDate(end)}`) : start ? `a partir de ${fmtDate(start)}` : end ? `até ${fmtDate(end)}` : 'todos';
  const filters = [['Cliente', $('#reportClient').value.trim()], ...[['Equipamento', '#reportEquipment'], ['Status', '#reportStatus'], ['Pagamento', '#reportPayment']].map(([n, s]) => [n, $(s).value && $(s).selectedOptions[0].text])];
  $('#reportTitle').textContent = `${shopData().shopName || 'TechFlow'} · Relatório de serviços`;
  $('#reportPrintDate').textContent = [`Período: ${range}`, ...filters.filter(f => f[1]).map(f => f.join(': ')), `Emitido em ${new Date().toLocaleDateString('pt-BR')}`].join(' · ');
  const now = new Date();
  $$('#reportPeriods button').forEach(b => {
    const [from, to] = PERIODS[b.dataset.period](now).map(isoDate);
    b.setAttribute('aria-pressed', from === start && to === end);
  });
  renderSummary();
}

function reportCsv(list) {
  // O apóstrofo impede que a planilha trate um texto digitado como fórmula.
  const cell = v => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;
  const situation = x => isPaid(x) ? 'Recebido' : isDue(x) ? 'A receber' : 'Em aberto';
  const rows = list.map(x => [orderNumber(x), fmtDate(x.entryDate), x.clientName, formatPhone(x.phone), x.equipment, x.model, x.serviceDescription, x.parts, x.status, x.payment, situation(x)].map(cell).concat([x.amount || 0, hasCost(x) ? x.cost : '', hasCost(x) ? profit(x) : ''].map(n => n === '' ? '' : Number(n).toFixed(2).replace('.', ','))));
  return '\ufeff' + [['Ordem', 'Entrada', 'Cliente', 'Telefone', 'Equipamento', 'Modelo', 'Serviço', 'Peças', 'Status', 'Pagamento', 'Situação', 'Valor', 'Custo das peças', 'Lucro'].map(cell), ...rows].map(r => r.join(';')).join('\r\n');
}

document.addEventListener('DOMContentLoaded', () => {
  $('#reportPeriods').onclick = e => {
    const period = e.target.dataset.period;
    if (!period) return;
    [$('#reportStart').value, $('#reportEnd').value] = PERIODS[period](new Date()).map(isoDate);
    renderReport();
  };
  $('#reportPayment').addEventListener('input', renderReport);
  $('#shopForm').addEventListener('submit', () => setTimeout(renderReport));
  const sheet = $('#reportSheet');
  sheet.hidden = !!window.TechFlowAndroid; // o aplicativo Android só sabe salvar o backup
  sheet.onclick = () => {
    const list = reportServices();
    if (!list.length) return toast('Não há serviços neste relatório.');
    const url = URL.createObjectURL(new Blob([reportCsv(list)], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `techflow-relatorio-${localToday()}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
});
