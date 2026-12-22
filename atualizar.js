// Atualizações do app. Ao publicar uma versão nova, mude o número em três lugares:
// APP_VERSION aqui, "versao" em versao.json e CACHE em sw.js.
// "apk" em versao.json só aumenta quando o aplicativo Android precisa ser baixado de novo.
const APP_VERSION = '1.1';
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
  async function update() {
    if (($('#clientName').value || $('#serviceDescription').value) && !confirm('Há um serviço sendo preenchido que ainda não foi salvo. Atualizar mesmo assim?')) return;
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
      sessionStorage.setItem('techflow-updating', available.versao);
      location.reload();
    } catch (err) {
      console.error(err);
      status.textContent = 'Não foi possível atualizar. Verifique a internet e tente de novo.';
      button.disabled = false;
    }
  }

  button.onclick = () => available ? update() : check(true);
  $('#apkUpdate').onclick = () => { location.href = APK_URL; };

  const target = sessionStorage.getItem('techflow-updating');
  sessionStorage.removeItem('techflow-updating');
  if (target) {
    go('settings');
    toast(target === APP_VERSION ? `Atualizado para a versão ${APP_VERSION}.` : 'A versão nova ainda está chegando. Tente de novo em alguns minutos.');
  }
  check(false);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !button.disabled) check(false); });
});
