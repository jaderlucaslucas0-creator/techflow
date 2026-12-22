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

// Abre o AnyDesk do aparelho; com número, já chama aquele computador.
const ANYDESK_APP = 'com.anydesk.anydeskandroid', ANYDESK_STORE = 'https://play.google.com/store/apps/details?id=' + ANYDESK_APP;
async function openAnydesk(id = '') {
  const android = window.TechFlowAndroid;
  if (android?.anydesk) return android.anydesk(id); // aplicativo 1.1 em diante
  if (!android && !/Android/.test(navigator.userAgent)) { location.href = 'anydesk:' + id; return; }
  // Navegador do celular ou aplicativo antigo: o número vai copiado, caso o AnyDesk abra sem ele.
  if (id && await copyText(id)) toast('Número copiado. Se precisar, cole no AnyDesk.');
  location.href = android ? (id ? 'anydesk:' + id : ANYDESK_STORE)
    : `intent:${id}#Intent;scheme=anydesk;package=${ANYDESK_APP};S.browser_fallback_url=${encodeURIComponent(ANYDESK_STORE)};end`;
}

// Parte do detalhe do serviço.
function remoteBox(x) {
  const id = anydeskId(x.anydesk);
  if (!id) return x.equipment === REMOTE ? '<button type="button" class="secondary-btn" id="addAnydesk">Cadastrar AnyDesk do cliente</button>' : '';
  return `<div class="pay-box remote-box"><span>Acesso remoto</span><strong>${esc(formatAnydesk(id))}</strong>
    <button type="button" class="primary-btn" id="openAnydesk">Acessar com AnyDesk</button>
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
    if (e.target.id === 'openAnydesk') openAnydesk(anydeskId(x.anydesk));
    if (e.target.id === 'copyAnydesk') toast(await copyText(anydeskId(x.anydesk)) ? 'Número copiado.' : 'Não foi possível copiar. Digite o número no AnyDesk.');
  });

  // Acesso rápido da tela inicial, sem precisar de um serviço.
  const quick = $('#remoteId'), go = $('#remoteOpen');
  const label = () => { go.textContent = quick.value.trim() ? 'Acessar' : 'Abrir AnyDesk'; };
  quick.addEventListener('input', label);
  $('#remoteForm').onsubmit = e => {
    e.preventDefault();
    const id = anydeskId(quick.value);
    if (quick.value.trim() && !id) return toast('Confira o número: o AnyDesk usa 9 ou 10 números.');
    openAnydesk(id);
  };
});
