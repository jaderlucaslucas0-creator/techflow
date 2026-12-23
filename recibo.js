// Recibo / ordem de serviço em PDF, pela impressão do navegador ou do Android.
// Os dados da loja são sincronizados por ajustes.js.
const SHOP_KEY = 'techflow-loja';
const SHOP_FIELDS = ['shopName', 'shopDocument', 'shopPhone', 'shopAddress', 'shopWarranty'];
function shopData() {
  try { return { shopWarranty: '90', ...JSON.parse(localStorage.getItem(SHOP_KEY) || '{}') }; }
  catch { return { shopWarranty: '90' }; }
}

// Número fixo, tirado do momento do cadastro: é igual em todos os aparelhos e funciona sem internet (só repetiria com dois cadastros no mesmo segundo).
function orderNumber(x) {
  if (!(x.createdAt > 1e12)) return x.id.slice(0, 8).toUpperCase(); // registros antigos sem data de cadastro
  const d = new Date(x.createdAt), two = n => String(n).padStart(2, '0');
  return [d.getFullYear() % 100, d.getMonth() + 1, d.getDate()].map(two).join('') + '-' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join('');
}
function warrantyText(x, days) {
  if (!isDone(x) || !(days > 0)) return '';
  if (!x.deliveryDate) return `Garantia de ${days} dias sobre o serviço realizado, contados da data de entrega.`;
  const end = new Date(x.deliveryDate + 'T12:00:00');
  end.setDate(end.getDate() + days);
  return `Garantia de ${days} dias sobre o serviço realizado, até ${end.toLocaleDateString('pt-BR')}.`;
}

function receiptHtml(x, shop) {
  const paid = isPaid(x), row = (label, value) => value ? `<tr><th>${label}</th><td>${esc(value)}</td></tr>` : '';
  const warranty = warrantyText(x, Number(shop.shopWarranty));
  return `<header><div><h1>${esc(shop.shopName)}</h1>${[shop.shopDocument, shop.shopPhone, shop.shopAddress].filter(Boolean).map(t => `<p>${esc(t)}</p>`).join('')}</div>
    <div class="receipt-number"><h2>${paid ? 'Recibo' : 'Ordem de serviço'}</h2><p>Nº ${esc(orderNumber(x))}</p><p>Emitido em ${new Date().toLocaleDateString('pt-BR')}</p></div></header>
    <table>${row('Cliente', x.clientName)}${row('Telefone', formatPhone(x.phone))}${row('Equipamento', x.equipment + (x.model ? ' · ' + x.model : ''))}${row('Defeito informado', x.defect)}${row('Serviço', x.serviceDescription)}${row('Peças utilizadas', x.parts)}${row('Status', x.status)}${row('Data de entrada', x.entryDate && fmtDate(x.entryDate))}${row('Previsão de entrega', !isDone(x) && x.dueDate && fmtDate(x.dueDate))}${row('Data de entrega', x.deliveryDate && fmtDate(x.deliveryDate))}</table>
    <div class="receipt-total"><span>${paid ? `Valor recebido · ${esc(x.payment)}` : isDue(x) ? 'Valor a pagar' : 'Valor do serviço'}</span><strong>${money.format(x.amount || 0)}</strong></div>
    ${warranty ? `<p class="receipt-warranty">${warranty}</p>` : ''}
    <div class="receipt-sign">${paid ? esc(shop.shopName) : 'Assinatura do cliente'}</div>`;
}

function printReceipt(x) {
  const shop = shopData();
  $('#serviceModal').classList.remove('open');
  if (!shop.shopName) {
    go('settings');
    $('#shopName').focus();
    return toast('Preencha o nome da loja e salve. Depois gere o recibo de novo.');
  }
  printPaper(receiptHtml(x, shop), `${isPaid(x) ? 'Recibo' : 'Ordem de serviço'} ${orderNumber(x)} - ${x.clientName}`);
}
// Imprime só o conteúdo recebido; o nome vira a sugestão para o PDF.
function printPaper(html, name) {
  $('#receipt').innerHTML = html;
  document.body.classList.add('receipt-print');
  // No Android a página é lida depois desta chamada, por isso a marca fica até a próxima impressão (só vale no papel).
  if (window.TechFlowAndroid) return TechFlowAndroid.imprimir();
  const title = document.title;
  document.title = name;
  window.addEventListener('afterprint', () => {
    document.title = title;
    document.body.classList.remove('receipt-print');
  }, { once: true });
  window.print();
}

document.addEventListener('DOMContentLoaded', () => {
  const shop = shopData();
  SHOP_FIELDS.forEach(id => { $('#' + id).value = shop[id] || ''; });
  $('#shopForm').onsubmit = e => {
    e.preventDefault();
    if (saveSettings(Object.fromEntries(SHOP_FIELDS.map(id => [id, $('#' + id).value.trim()])))) toast('Dados da loja salvos.');
  };
  $('#modalExtras').addEventListener('click', e => {
    const x = state.services.find(s => s.id === state.currentModal);
    if (x && e.target.id === 'receiptBtn') printReceipt(x);
  });
  // O relatório usa a mesma impressão: tira a marca do recibo antes.
  $('#printReport').addEventListener('click', () => document.body.classList.remove('receipt-print'), true);
});
