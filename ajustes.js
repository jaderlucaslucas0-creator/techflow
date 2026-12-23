// Dados da loja, chave Pix e mensagens prontas iguais em todos os aparelhos (oficinas/{código}/ajustes/loja).
// O localStorage continua sendo lido por recibo.js e mensagens.js; aqui ele é mantido igual à nuvem.
const SETTINGS_CODE = 'techflow-ajustes-codigo', SETTINGS_OLD = 'techflow-ajustes-antes';

// Só os campos conhecidos e preenchidos.
function cleanSettings(s) {
  const out = {};
  [...SHOP_FIELDS, 'pix', 'bossPhone'].forEach(k => { if (typeof s?.[k] === 'string' && s[k].trim()) out[k] = s[k].trim().slice(0, 200); });
  const texts = Object.entries(s?.texts || {}).filter(([k, t]) => Object.hasOwn(MESSAGES, k) && typeof t === 'string' && t.trim());
  if (texts.length) out.texts = Object.fromEntries(texts.map(([k, t]) => [k, t.slice(0, 1000)]));
  return out;
}
function localSettings() {
  let shop = {};
  try { shop = JSON.parse(localStorage.getItem(SHOP_KEY)) || {}; } catch { /* sem dados da loja */ }
  return cleanSettings({ ...shop, ...messageSettings() });
}
const missingSettings = (from, into) => {
  const out = Object.fromEntries(Object.entries(from).filter(([k]) => k !== 'texts' && !into[k]));
  if (Object.keys(from.texts || {}).some(k => !into.texts?.[k])) out.texts = { ...from.texts, ...into.texts };
  return out;
};

// Guarda no aparelho e atualiza os formulários, sem apagar o que está sendo digitado.
function applySettings(s) {
  const text = $('#msgText'), before = shopData();
  const shopIdle = SHOP_FIELDS.every(id => $('#' + id).value === (before[id] || ''));
  const bossIdle = $('#bossPhone').value === formatPhone(messageSettings().bossPhone);
  const pixIdle = $('#pixKey').value === messageSettings().pix, textIdle = text.value.trim() === messageText($('#msgTemplate').value);
  if (SHOP_FIELDS.some(k => s[k])) localStorage.setItem(SHOP_KEY, JSON.stringify(Object.fromEntries(SHOP_FIELDS.filter(k => s[k]).map(k => [k, s[k]]))));
  else localStorage.removeItem(SHOP_KEY);
  localStorage.setItem(MESSAGES_KEY, JSON.stringify({ pix: s.pix || '', bossPhone: s.bossPhone || '', texts: s.texts || {} }));
  const now = shopData();
  if (shopIdle) SHOP_FIELDS.forEach(id => { $('#' + id).value = now[id] || ''; });
  if (bossIdle) $('#bossPhone').value = formatPhone(s.bossPhone);
  if (pixIdle) $('#pixKey').value = s.pix || '';
  if (textIdle) text.value = messageText($('#msgTemplate').value);
  renderServices();
  renderReport();
}
// Muda só os campos recebidos, aqui e na nuvem.
function saveSettings(part) {
  if (!cloud.saveSettings(part)) return false;
  applySettings(cleanSettings({ ...localSettings(), ...part }));
  return true;
}

window.addEventListener('techflow-ajustes', e => {
  const { data, server } = e.detail, known = localStorage.getItem(SETTINGS_CODE) === cloud.code;
  if (known) {
    if (data && JSON.stringify(sorted(cleanSettings(data))) !== JSON.stringify(sorted(localSettings()))) applySettings(cleanSettings(data));
    return;
  }
  // Primeira vez com este código: vale o que está na nuvem, e o aparelho completa o que falta lá.
  if (!server) return;
  const mine = localSettings(), remote = cleanSettings(data), extra = missingSettings(mine, remote);
  if (data && Object.keys(mine).length) localStorage.setItem(SETTINGS_OLD, JSON.stringify(mine)); // por segurança
  // Marca e aplica antes de gravar: a gravação dispara este mesmo aviso de novo.
  localStorage.setItem(SETTINGS_CODE, cloud.code);
  applySettings({ ...remote, ...extra });
  if (Object.keys(extra).length) cloud.saveSettings(extra);
});
const sorted = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, typeof o[k] === 'object' ? sorted(o[k]) : o[k]]));
