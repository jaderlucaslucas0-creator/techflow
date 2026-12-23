// Aviso ao chefe: quando um serviço é concluído, abre o WhatsApp dele com a mensagem pronta (falta só tocar em enviar).
// O número é guardado e sincronizado por ajustes.js; vazio desliga o aviso.
const bossPhone = () => waNumber(messageSettings().bossPhone);

function tellBoss(x) {
  if (!bossPhone()) return;
  const url = waUrl({ phone: bossPhone() }, waMessage(x, 'chefe'));
  if (window.TechFlowAndroid) { location.href = url; return; } // o aplicativo entrega o endereço ao WhatsApp
  const page = window.open(url, '_blank');
  if (page) page.opener = null;
  else toast('O navegador bloqueou o WhatsApp. Abra o serviço e toque em "Avisar o chefe".');
}
const bossButton = x => isDone(x) && bossPhone() ? '<button type="button" class="secondary-btn" id="tellBoss">Avisar o chefe</button>' : '';

// Valor que o chefe respondeu, sem precisar abrir a edição completa.
const valueBox = x => noValue(x) ? `<form class="pay-box" id="valueForm"><label for="quickValue">Falta o valor deste serviço</label><div><input id="quickValue" type="number" inputmode="decimal" min="0.01" step="0.01" required placeholder="0,00"><button type="submit" class="primary-btn">Salvar valor</button></div></form>` : '';

document.addEventListener('DOMContentLoaded', () => {
  const field = $('#bossPhone');
  const check = () => field.setCustomValidity(!field.value.trim() || waNumber(field.value) ? '' : 'Digite o DDD e o número, por exemplo: (11) 91234-5678');
  field.value = formatPhone(messageSettings().bossPhone);
  field.addEventListener('input', check);
  $('#bossForm').onsubmit = e => {
    e.preventDefault();
    const phone = waNumber(field.value) ? formatPhone(field.value) : '';
    if (!saveSettings({ bossPhone: phone })) return;
    field.value = phone;
    toast(phone ? 'Número do chefe salvo.' : 'Aviso ao chefe desligado.');
  };
  $('#modalExtras').addEventListener('submit', e => {
    e.preventDefault();
    const x = state.services.find(s => s.id === state.currentModal);
    if (!x) return;
    const priced = { ...x, amount: Number($('#quickValue').value), updatedAt: Date.now() };
    if (!cloud.save(priced)) return;
    toast('Valor salvo.');
    showSaved(priced); // reabre com o valor na mensagem do cliente
  });
  $('#modalExtras').addEventListener('click', e => {
    const x = state.services.find(s => s.id === state.currentModal);
    if (x && e.target.id === 'tellBoss') tellBoss(x);
  });
});
