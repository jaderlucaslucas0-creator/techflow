// Acesso remoto com AnyDesk. O app guarda só o endereço do computador do cliente, nunca a senha.
const REMOTE = 'Atendimento remoto';

// Número de 9 ou 10 dígitos ou apelido (nome@ad). Devolve '' se for inválido.
function anydeskId(value) {
  const text = String(value ?? '').trim(), digits = text.replace(/[\s.-]/g, '');
  if (/^\d{9,10}$/.test(digits)) return digits;
  return /^[\w.-]{1,40}@[\w-]{1,20}$/.test(text) ? text : '';
}
const formatAnydesk = value => anydeskId(value).replace(/^(\d{1,3})(\d{3})(\d{3})$/, '$1 $2 $3').replace(/^(\d)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4');

async function copyText(text) {
  if (window.TechFlowAndroid) { TechFlowAndroid.copiar(text); return true; }
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// Parte do detalhe do serviço.
function remoteBox(x) {
  const id = anydeskId(x.anydesk);
  if (!id) return x.equipment === REMOTE ? '<button type="button" class="secondary-btn" id="addAnydesk">Cadastrar AnyDesk do cliente</button>' : '';
  return `<div class="pay-box remote-box"><span>Acesso remoto</span><strong>${esc(formatAnydesk(id))}</strong>
    <a class="primary-btn" id="openAnydesk" href="anydesk:${esc(id)}">Acessar com AnyDesk</a>
    <button type="button" class="secondary-btn" id="copyAnydesk">Copiar número</button>
    <p>O cliente precisa aceitar na tela dele. Se o AnyDesk não abrir, copie o número e cole no programa.</p></div>`;
}

document.addEventListener('DOMContentLoaded', () => {
  const field = $('#anydesk');
  field.addEventListener('input', () => field.setCustomValidity(!field.value.trim() || anydeskId(field.value) ? '' : 'Digite os 9 ou 10 números que aparecem no AnyDesk do cliente.'));
  field.addEventListener('blur', () => { if (anydeskId(field.value)) field.value = formatAnydesk(field.value); });
  $('#serviceForm').addEventListener('reset', () => field.setCustomValidity(''));
  $('#modalExtras').addEventListener('click', async e => {
    const x = state.services.find(s => s.id === state.currentModal);
    if (!x) return;
    if (e.target.id === 'addAnydesk') { edit(x.id); field.focus(); }
    if (e.target.id === 'copyAnydesk') toast(await copyText(anydeskId(x.anydesk)) ? 'Número copiado.' : 'Não foi possível copiar. Digite o número no AnyDesk.');
  });
});
