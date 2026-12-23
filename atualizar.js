// Atualizações do app. Ao publicar uma versão nova, mude o número em três lugares:
// APP_VERSION aqui, "versao" em versao.json e CACHE em sw.js.
// "apk" em versao.json só aumenta quando o aplicativo Android precisa ser baixado de novo.
const APP_VERSION = '1.15';
const APK_URL = 'https://github.com/jaderlucaslucas0-creator/techflow/releases/latest/download/TechFlow.apk';

document.addEventListener('DOMContentLoaded', () => {
  const status = $('#updateStatus'), button = $('#updateBtn'), news = $('#updateNews');
  const installedApk = window.TechFlowAndroid ? Number(window.TechFlowAndroid.versao?.() || 1) : null;
  let available = null;
  $('#appVersion').textContent = APP_VERSION;

  async function check(manual) {
    if (manual) { button.disabled = true; status.textContent = 'Procurando atualização…'; }
    try {
      const r = await fetch('versao.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const info = await r.json();
      available = info.versao !== APP_VERSION ? info : null;
      const newApk = installedApk !== null && info.apk > installedApk;
      status.textContent = available ? `Versão ${info.versao} disponível` : 'Você já está na versão mais recente.';
      button.textContent = available ? 'Atualizar agora' : 'Procurar atualização';
      $('#newsTitle').textContent = available ? 'O que vai mudar' : 'Novidades desta versão';
      news.replaceChildren(...info.novidades.map(t => Object.assign(document.createElement('li'), { textContent: t })));
      $('#newsBox').hidden = false;
      $('#apkUpdate').hidden = !newApk;
      $('[data-view="settings"]').classList.toggle('has-update', !!available || newApk);
    } catch (err) {
      console.warn(err);
      if (manual) status.textContent = 'Não foi possível procurar. Verifique a internet e tente de novo.';
    }
    button.disabled = false;
  }

  // Espera o service worker novo guardar todos os arquivos e só então recarrega.
  async function update(auto = false) {
    if (!auto && (($('#clientName').value || $('#serviceDescription').value) && !confirm('Há um serviço sendo preenchido que ainda não foi salvo. Atualizar mesmo assim?'))) return;
    button.disabled = true;
    status.textContent = 'Atualizando…';
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) {
        await reg.update();
        const worker = reg.installing || reg.waiting;
        if (worker) await new Promise((ok, no) => {
          const look = () => worker.state === 'activated' ? ok() : worker.state === 'redundant' && no(new Error('Instalação falhou'));
          worker.addEventListener('statechange', look);
          setTimeout(() => no(new Error('Tempo esgotado')), 60000);
          look();
        });
      }
      if (auto && busy()) { // começou a usar o app durante o download: troca depois
        sessionStorage.removeItem('techflow-tried');
        status.textContent = `Versão ${available.versao} disponível`;
        button.disabled = false;
        return;
      }
      sessionStorage.setItem('techflow-updating', available.versao);
      if (auto) sessionStorage.setItem('techflow-view', $('.view.active').id);
      location.reload();
    } catch (err) {
      console.error(err);
      status.textContent = 'Não foi possível atualizar. Verifique a internet e tente de novo.';
      button.disabled = false;
    }
  }

  button.onclick = () => available ? update() : check(true); // o botão continua servindo para atualizar na hora
  $('#apkUpdate').onclick = () => { location.href = APK_URL; };

  const target = sessionStorage.getItem('techflow-updating');
  sessionStorage.removeItem('techflow-updating');
  const view = sessionStorage.getItem('techflow-view');
  sessionStorage.removeItem('techflow-view');
  if (target) {
    go(view || 'settings');
    if (target === APP_VERSION || !view) toast(target === APP_VERSION ? `Atualizado para a versão ${APP_VERSION}.` : 'A versão nova ainda está chegando. Tente de novo em alguns minutos.');
  }

  // Atualização automática: cada aparelho procura a versão nova ao abrir, ao voltar para o app e a cada 2 minutos.
  // Só troca com o app parado, para não perder o que está sendo digitado nem interromper impressão ou restauração.
  const IDLE = 60000, RETRY = 10 * 60000;
  let touched = performance.now(), dirty = false, waitUntil = 0;
  ['pointerdown', 'keydown', 'input'].forEach(t => document.addEventListener(t, () => { touched = performance.now(); }, true));
  document.addEventListener('input', e => { if (e.target.closest('#serviceForm, #shopForm, #joinForm, #pinSettings, #msgForm, #bossForm, #punchForm')) dirty = true; });
  ['#serviceForm', '#pinSettings', '#punchForm'].forEach(f => $(f).addEventListener('reset', () => { dirty = false; }));
  ['#shopForm', '#joinForm', '#msgForm', '#bossForm'].forEach(f => $(f).addEventListener('submit', () => { dirty = false; }));
  document.addEventListener('click', e => {
    if (e.target.closest('.photo-pick, #importData, #exportData, #printReport, #receiptBtn, #reportSheet, #punchPrint')) waitUntil = performance.now() + 2 * IDLE;
  }, true);
  const busy = () => dirty || $('#pinInput').value || $('#pinCode').value || $('#serviceId').value || $('#serviceModal').classList.contains('open') || performance.now() < waitUntil;
  async function autoUpdate(returned) {
    if (document.hidden || button.disabled) return;
    await check(false);
    if (!available || busy() || (!returned && performance.now() - touched < IDLE)) return;
    // Se a versão nova ainda não chegou ao servidor, espera antes de tentar outra vez (evita recarregar sem parar).
    const tried = JSON.parse(sessionStorage.getItem('techflow-tried') || '{}');
    if (tried.version === available.versao && Date.now() - tried.at < RETRY) return;
    sessionStorage.setItem('techflow-tried', JSON.stringify({ version: available.versao, at: Date.now() }));
    update(true);
  }
  autoUpdate(true);
  document.addEventListener('visibilitychange', () => autoUpdate(true));
  window.addEventListener('online', () => autoUpdate(false));
  setInterval(() => autoUpdate(false), 2 * IDLE);
});
