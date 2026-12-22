// PIN opcional para abrir o app neste aparelho. Carregado no <head> para esconder a tela antes de desenhar qualquer dado.
// É uma trava de tela: não criptografa os dados guardados no aparelho.
const PIN_KEY = 'techflow-pin', PIN_TRIES = 'techflow-pin-tentativas', PIN_SEEN = 'techflow-pin-visto';
const PIN_GRACE = 60000; // tempo fora do app sem pedir o PIN de novo
const pin = {
  get active() { return localStorage.getItem(PIN_KEY) !== null; },
  get locked() { return document.documentElement.classList.contains('locked'); },
  async hash(text, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 200000, salt: new TextEncoder().encode(salt) }, key, 256);
    return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
  },
  async save(text) {
    const salt = newUid();
    localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: await this.hash(text, salt) }));
    localStorage.removeItem(PIN_TRIES);
  },
  clear() { [PIN_KEY, PIN_TRIES].forEach(k => localStorage.removeItem(k)); },
  // Confere o PIN ou o código de sincronização. A partir do 5º erro seguido, exige uma espera cada vez maior.
  async check(test) {
    let tries = { fails: 0, until: 0 };
    try { tries = { ...tries, ...JSON.parse(localStorage.getItem(PIN_TRIES)) }; } catch { /* recomeça a contagem */ }
    const wait = Math.ceil((tries.until - Date.now()) / 1000);
    if (wait > 0) return `Muitas tentativas. Espere ${wait} segundos.`;
    if (await test()) { localStorage.removeItem(PIN_TRIES); return ''; }
    tries.fails++;
    if (tries.fails >= 5) tries.until = Date.now() + Math.min(30000 * 2 ** (tries.fails - 5), 3600000);
    localStorage.setItem(PIN_TRIES, JSON.stringify(tries));
    return null;
  },
  checkPin(text) {
    return this.check(async () => {
      try {
        const saved = JSON.parse(localStorage.getItem(PIN_KEY));
        return await this.hash(text, saved.salt) === saved.hash;
      } catch { return false; }
    });
  }
};

if (pin.active) {
  // Um recarregamento (atualização do app) logo depois do uso não pede o PIN de novo.
  const away = Date.now() - Number(sessionStorage.getItem(PIN_SEEN) || 0);
  if (away < 0 || away > PIN_GRACE) document.documentElement.classList.add('locked');
}

document.addEventListener('DOMContentLoaded', () => {
  const input = $('#pinInput'), error = $('#pinError');
  const seen = () => { if (pin.active && !pin.locked) sessionStorage.setItem(PIN_SEEN, Date.now()); };
  function lock() {
    sessionStorage.removeItem(PIN_SEEN);
    document.documentElement.classList.add('locked');
    document.activeElement?.blur();
    showForgot(false);
  }
  function unlock() {
    document.documentElement.classList.remove('locked');
    input.value = $('#pinCode').value = error.textContent = '';
    seen();
    window.dispatchEvent(new Event('techflow-destravado'));
  }
  function showForgot(on) {
    $('#pinForm').hidden = on;
    $('#pinForgotForm').hidden = !on;
    input.value = $('#pinCode').value = error.textContent = '';
    if (pin.locked) (on ? $('#pinCode') : input).focus();
  }
  $('#pinForgot').onclick = () => showForgot(true);
  $('#pinBack').onclick = () => showForgot(false);

  $('#pinForm').onsubmit = async e => {
    e.preventDefault();
    const result = await pin.checkPin(input.value);
    if (result === '') return unlock();
    input.value = '';
    error.textContent = result || 'PIN incorreto.';
  };
  $('#pinForgotForm').onsubmit = async e => {
    e.preventDefault();
    const code = parseCode($('#pinCode').value);
    const result = await pin.check(() => !!code && code === localStorage.getItem(CODE_KEY));
    if (result !== '') { error.textContent = result || 'Este não é o código usado neste aparelho.'; return; }
    pin.clear();
    unlock();
    refresh();
    toast('PIN removido. Crie outro em Ajustes.');
  };

  // Ajustes
  function refresh() {
    const on = pin.active;
    $('#pinStatus').textContent = on ? 'PIN ativado neste aparelho.' : 'PIN desativado neste aparelho.';
    $('#pinCurrentRow').hidden = $('#pinOff').hidden = $('#pinLock').hidden = !on;
    $('#pinCurrent').required = on;
    $('#pinSave').textContent = on ? 'Trocar PIN' : 'Ativar PIN';
    $('#pinSettings').reset();
  }
  async function confirmCurrent() {
    if (!pin.active) return true;
    const result = await pin.checkPin($('#pinCurrent').value);
    if (result !== '') toast(result || 'O PIN atual está incorreto.');
    return result === '';
  }
  $('#pinSettings').onsubmit = async e => {
    e.preventDefault();
    const text = $('#pinNew').value;
    if (text !== $('#pinRepeat').value) return toast('Os dois PINs novos não são iguais.');
    if (!await confirmCurrent()) return;
    await pin.save(text);
    seen();
    refresh();
    toast('PIN salvo. Ele será pedido ao abrir o app.');
  };
  $('#pinOff').onclick = async () => {
    if (!$('#pinCurrent').value) { $('#pinCurrent').focus(); return toast('Digite o PIN atual para desativar.'); }
    if (!await confirmCurrent()) return;
    pin.clear();
    refresh();
    toast('PIN desativado.');
  };
  $('#pinLock').onclick = lock;

  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); seen(); return; }
    if (pin.active && !pin.locked && left && Date.now() - left > PIN_GRACE) lock();
  });
  window.addEventListener('pagehide', seen);
  refresh();
  if (pin.locked) input.focus();
});
