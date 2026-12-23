// Mensagens prontas do WhatsApp. Os textos e a chave Pix são sincronizados por ajustes.js.
// Cada {palavra} é trocada pelo dado do serviço; a linha some quando o dado está vazio.
const MESSAGES_KEY = 'techflow-mensagens';
const MESSAGES = {
  orcamento: ['Orçamento para aprovar', 'Olá, {cliente}! Segue o orçamento para {aparelho}.\nDefeito: {defeito}\nServiço: {servico}\nValor: {valor}\nPara aprovar, responda SIM.'],
  remoto: ['Pedir o AnyDesk', 'Olá, {cliente}! Para o atendimento remoto:\n1. Baixe o AnyDesk no site oficial: https://anydesk.com\n2. Abra o programa e me envie o número que aparece na tela.\n3. Quando eu chamar, toque em Aceitar.\nPor segurança, só aceite o acesso na hora combinada comigo.'],
  andamento: ['Em andamento', 'Olá, {cliente}! {aparelho} está {andamento}. Avisaremos quando terminar.\nPrevisão: {prazo}'],
  peca: ['Aguardando peça', 'Olá, {cliente}! {aparelho} está aguardando a chegada de uma peça. Avisaremos assim que houver novidade.'],
  pronto: ['Pronto', 'Olá, {cliente}! {aparelho} está {pronto}.\nValor: {falta}\nChave Pix: {pix}'],
  cobranca: ['Cobrança', 'Olá, {cliente}! Passando para lembrar do pagamento de {falta} referente a {aparelho}.\nChave Pix: {pix}'],
  recibo: ['Recibo em texto', 'Olá, {cliente}! Confirmamos o recebimento de {valor} ({pagamento}).\nOrdem nº {ordem}\nServiço: {servico}\n{garantia}\n{loja}'],
  obrigado: ['Agradecimento', 'Olá, {cliente}! Obrigado pela confiança! Qualquer dúvida sobre {aparelho}, é só chamar.'],
  chefe: ['Aviso ao chefe (serviço concluído)', 'O serviço de {nome} está pronto!\nEquipamento: {equipamento}\nO que foi feito: {servico}\nTelefone do cliente: {telefone}\nValor: {valor}\n{pergunta}']
};
function messageSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(MESSAGES_KEY)) || {};
    return { pix: String(saved.pix || ''), bossPhone: String(saved.bossPhone || ''), texts: saved.texts || {} };
  } catch { return { pix: '', bossPhone: '', texts: {} }; }
}
const messageText = key => messageSettings().texts[key] || MESSAGES[key][1];

function messageData(x) {
  const remote = x.equipment === REMOTE, service = remote || x.equipment === 'Serviço prestado', female = x.equipment === 'Impressora';
  const value = Number(x.amount) > 0 ? money.format(x.amount).replace(/\s/g, ' ') : '';
  const pending = x.payment === 'Pendente' && value, shop = shopData();
  return {
    cliente: x.clientName.trim().split(/\s+/)[0], nome: x.clientName, telefone: formatPhone(x.phone), pergunta: value ? '' : 'Qual é o valor?', equipamento: x.equipment + (x.model ? ' ' + x.model : ''),
    aparelho: service ? (remote ? 'o atendimento remoto' : 'o serviço combinado') : `${female ? 'sua' : 'seu'} ${x.equipment.toLowerCase()}${x.model ? ' ' + x.model : ''}`,
    andamento: service ? 'em andamento' : 'em manutenção',
    pronto: service ? 'concluído' : `pront${female ? 'a' : 'o'} para retirada`,
    defeito: x.defect, servico: x.serviceDescription, valor: value, falta: pending || '',
    pix: pending ? messageSettings().pix : '', prazo: !isDone(x) && x.dueDate ? fmtDate(x.dueDate) : '', pagamento: x.payment, ordem: orderNumber(x),
    garantia: warrantyText(x, Number(shop.shopWarranty)), loja: shop.shopName || ''
  };
}
// Só oferece cobrança a quem deve e recibo a quem pagou.
const messageOptions = x => Object.keys(MESSAGES).filter(k => k === 'chefe' ? false : k === 'cobranca' ? x.payment === 'Pendente' && Number(x.amount) > 0 : k === 'recibo' ? isPaid(x) && Number(x.amount) > 0 : true);
const defaultMessage = x => x.equipment === REMOTE && x.status === 'Em andamento' && !anydeskId(x.anydesk) ? 'remoto' : ({ 'Em andamento': 'andamento', 'Aguardando peça': 'peca', 'Concluído': 'pronto' })[x.status]
  || (messageOptions(x).includes('cobranca') ? 'cobranca' : 'obrigado');

function waMessage(x, key = defaultMessage(x)) {
  const data = messageData(x);
  return messageText(key).split('\n').map(line => {
    let empty = false;
    const text = line.replace(/\{(\w+)\}/g, (all, name, at) => {
      if (!Object.hasOwn(data, name)) return all;
      const value = String(data[name] ?? '').trim();
      if (!value) empty = true;
      const before = line.slice(0, at);
      return !before.trim() || /[.!?]\s*$/.test(before) ? value.charAt(0).toUpperCase() + value.slice(1) : value;
    });
    return empty ? null : text.replace(/\b(a|de) o (?=serviço combinado|atendimento remoto)/g, (all, word) => word === 'a' ? 'ao ' : 'do ');
  }).filter(line => line !== null).join('\n');
}
const waUrl = (x, text) => `https://wa.me/${waNumber(x.phone)}?text=${encodeURIComponent(text)}`;

// Parte do detalhe do serviço em que se escolhe e ajusta a mensagem.
function messageBox(x) {
  if (!waNumber(x.phone)) return '<button type="button" class="secondary-btn" id="addPhone">Cadastrar WhatsApp do cliente</button>';
  const chosen = defaultMessage(x);
  return `<div class="pay-box wa-box"><label for="waTemplate">Mensagem para o cliente</label>
    <select id="waTemplate">${messageOptions(x).map(k => `<option value="${k}"${k === chosen ? ' selected' : ''}>${MESSAGES[k][0]}</option>`).join('')}</select>
    <textarea id="waText" rows="5" aria-label="Texto da mensagem">${esc(waMessage(x, chosen))}</textarea>
    <button type="button" class="secondary-btn" id="waRedo" hidden>↻ Refazer mensagem</button>
    <a class="wa-btn" id="waSend" href="${esc(waUrl(x, waMessage(x, chosen)))}" target="_blank" rel="noopener">${WA_ICON}Abrir no WhatsApp</a></div>`;
}

document.addEventListener('DOMContentLoaded', () => {
  $('#modalExtras').addEventListener('input', e => {
    const x = state.services.find(s => s.id === state.currentModal);
    if (!x || !['waTemplate', 'waText'].includes(e.target.id)) return;
    if (e.target.id === 'waTemplate') $('#waText').value = waMessage(x, e.target.value);
    $('#waRedo').hidden = $('#waText').value === waMessage(x, $('#waTemplate').value);
    $('#waSend').href = waUrl(x, $('#waText').value);
  });
  // Descarta o que foi escrito e monta o texto outra vez com os dados atuais do serviço.
  $('#modalExtras').addEventListener('click', e => {
    if (e.target.id !== 'waRedo') return;
    $('#waTemplate').dispatchEvent(new Event('input', { bubbles: true }));
    $('#waText').focus();
  });

  // Ajustes
  const select = $('#msgTemplate'), text = $('#msgText');
  select.innerHTML = Object.entries(MESSAGES).map(([k, [name]]) => `<option value="${k}">${name}</option>`).join('');
  $('#pixKey').value = messageSettings().pix;
  const show = () => { text.value = messageText(select.value); };
  const store = (key, value) => {
    const s = messageSettings();
    if (!value || value === MESSAGES[key][1]) delete s.texts[key]; else s.texts[key] = value;
    return saveSettings({ pix: $('#pixKey').value.trim(), texts: s.texts });
  };
  let current = select.value;
  select.onchange = () => {
    if (text.value.trim() !== messageText(current) && !confirm('O texto que você mudou ainda não foi salvo. Trocar de mensagem mesmo assim?')) { select.value = current; return; }
    current = select.value;
    show();
  };
  $('#msgForm').onsubmit = e => {
    e.preventDefault();
    if (!store(select.value, text.value.trim())) return;
    show();
    toast('Mensagem salva.');
  };
  $('#msgReset').onclick = () => {
    if (messageText(select.value) !== MESSAGES[select.value][1] && !confirm('Voltar esta mensagem ao texto original?')) return;
    if (!store(select.value, '')) return;
    show();
    toast('Texto original restaurado.');
  };
  show();
});
