// WhatsApp do cliente e situação do pagamento. Carregado antes de app.js, que usa estas funções ao desenhar as telas.
const isDone = x => ['Concluído', 'Entregue'].includes(x.status);
const isDue = x => isDone(x) && x.payment === 'Pendente';
const isPaid = x => isDone(x) && x.payment !== 'Pendente';
const total = list => list.reduce((sum, x) => sum + Number(x.amount || 0), 0);

// Devolve o número no formato do WhatsApp (só dígitos, com o código do país) ou '' se for inválido.
function waNumber(phone) {
  const text = String(phone ?? '').trim();
  let digits = text.replace(/\D/g, '');
  if (text.startsWith('+')) return /^[1-9]\d{7,14}$/.test(digits) ? digits : '';
  digits = digits.replace(/^0+/, '');
  if (/^55[1-9]{2}\d{8,9}$/.test(digits)) return digits;
  return /^[1-9]{2}\d{8,9}$/.test(digits) ? '55' + digits : '';
}
function formatPhone(phone) {
  const m = waNumber(phone).match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : String(phone ?? '').trim();
}

function waMessage(x) {
  const service = x.equipment === 'Serviço prestado', female = x.equipment === 'Impressora';
  const item = service ? 'O serviço combinado' : `${female ? 'Sua' : 'Seu'} ${x.equipment.toLowerCase()}${x.model ? ' ' + x.model : ''}`;
  const itemInside = item[0].toLowerCase() + item.slice(1);
  const value = Number(x.amount) > 0 ? money.format(x.amount).replace(/\s/g, ' ') : '';
  const due = x.payment === 'Pendente' && value;
  const text = {
    'Em andamento': `${item} está em ${service ? 'andamento' : 'manutenção'}. Avisaremos assim que ficar pront${female ? 'a' : 'o'}.`,
    'Aguardando peça': `${item} está aguardando a chegada de uma peça. Avisaremos assim que ficar pront${female ? 'a' : 'o'}.`,
    'Concluído': `${item} ${service ? 'está concluído' : `está pront${female ? 'a' : 'o'} para retirada`}.${due ? ` Valor: ${value}.` : ''}`,
    'Entregue': due ? `Passando para lembrar do pagamento de ${value} referente a ${itemInside}.` : `Obrigado pela confiança! Qualquer dúvida sobre ${itemInside}, é só chamar.`
  }[x.status] || '';
  return `Olá, ${x.clientName.split(' ')[0]}! ${text}`;
}
const WA_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8.500 19z"/><path d="M8.500 11h7M8.500 14h4.500" stroke-linecap="round"/></svg>';
function waLink(x, className, label = '') {
  const number = waNumber(x.phone);
  return number ? `<a class="${className}" href="https://wa.me/${number}?text=${encodeURIComponent(waMessage(x))}" target="_blank" rel="noopener" title="Chamar no WhatsApp" aria-label="Chamar ${esc(x.clientName)} no WhatsApp">${WA_ICON}${label}</a>` : '';
}
const payNote = x => isDue(x) ? '<div class="sub pay-due">A receber</div>' : '';

// Botões do detalhe do serviço.
function modalExtras(x) {
  const methods = $$('#payment option').map(o => o.value).filter(v => v !== 'Pendente');
  return (waLink(x, 'wa-btn', 'Chamar no WhatsApp') || '<button type="button" class="secondary-btn" id="addPhone">Cadastrar WhatsApp do cliente</button>')
    + (x.payment === 'Pendente' ? `<div class="pay-box"><label for="payMethod">Pagamento pendente. O cliente pagou com:</label><div><select id="payMethod">${methods.map(m => `<option>${esc(m)}</option>`).join('')}</select><button type="button" class="primary-btn" id="markPaid">Marcar como pago</button></div></div>` : '')
    + `<button type="button" class="secondary-btn" id="receiptBtn">${isPaid(x) ? 'Gerar recibo em PDF' : 'Gerar ordem de serviço em PDF'}</button>`;
}

document.addEventListener('DOMContentLoaded', () => {
  const phone = $('#phone');
  const check = () => phone.setCustomValidity(!phone.value.trim() || waNumber(phone.value) ? '' : 'Digite o DDD e o número, por exemplo: (11) 91234-5678');
  phone.addEventListener('input', check);
  phone.addEventListener('blur', () => { if (waNumber(phone.value)) phone.value = formatPhone(phone.value); });
  $('#serviceForm').addEventListener('reset', () => phone.setCustomValidity(''));
  $('#dueCard').onclick = () => {
    ['#searchService', '#filterEquipment', '#filterStatus', '#filterStart', '#filterEnd'].forEach(s => { $(s).value = ''; });
    $('#filterPayment').value = 'due';
    renderServices();
    go('services');
  };
  $('#filterPayment').addEventListener('input', renderServices);
  $('#modalExtras').addEventListener('click', e => {
    const x = state.services.find(s => s.id === state.currentModal);
    if (!x) return;
    if (e.target.id === 'addPhone') { edit(x.id); phone.focus(); }
    if (e.target.id === 'markPaid' && cloud.save({ ...x, payment: $('#payMethod').value, updatedAt: Date.now() })) {
      $('#serviceModal').classList.remove('open');
      toast('Pagamento registrado.');
    }
  });
});
